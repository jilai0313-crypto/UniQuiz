// ==================== IndexedDB 主存储引擎（防 5MB 爆仓脑裂）与 V5 增量云同步 ====================

const IDB_NAME = 'UniQuizDB_v1';
const IDB_STORE = 'kv';
const LS_MIRROR_MAX_CHARS = 220000; // 超过 220KB 的大题库仅存 IndexedDB，并清除 localStorage 旧残影防脑裂

const memoryKV = {};
let idbHandle = null;
let storagePersistent = true;

function checkStorageHealth() {
  try {
    const k = '__uniquiz_test__';
    localStorage.setItem(k, '1');
    const ok = localStorage.getItem(k) === '1';
    localStorage.removeItem(k);
    storagePersistent = ok;
  } catch (e) {
    storagePersistent = false;
  }
  return storagePersistent;
}

function openIDB() {
  return new Promise(resolve => {
    if (idbHandle) return resolve(idbHandle);
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => {
        idbHandle = req.result;
        resolve(idbHandle);
      };
      req.onerror = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
}

function idbSet(key, val) {
  return openIDB().then(db => {
    if (!db) return;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  });
}

function idbGetAll() {
  return new Promise(resolve => {
    openIDB().then(db => {
      if (!db) return resolve({});
      try {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const res = {};
        const req = store.openCursor();
        req.onsuccess = e => {
          const cursor = e.target.result;
          if (cursor) {
            res[cursor.key] = cursor.value;
            cursor.continue();
          } else {
            resolve(res);
          }
        };
        req.onerror = () => resolve({});
      } catch (e) {
        resolve({});
      }
    });
  });
}

function extractSavedTimestamp(rawStr) {
  if (!rawStr || typeof rawStr !== 'string') return 0;
  const m = rawStr.match(/"_savedAt"\s*:\s*(\d+)/);
  return m ? Number(m[1]) : 0;
}

// 启动时对比 IndexedDB 与 localStorage 时间戳，彻底消除双存储脑裂
async function initStorageEngine() {
  checkStorageHealth();
  const idbData = await idbGetAll();
  const lsData = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('uniquiz_')) {
        lsData[k] = localStorage.getItem(k);
      }
    }
  } catch (e) {}

  const allKeys = new Set([...Object.keys(idbData), ...Object.keys(lsData)]);
  for (const k of allKeys) {
    const idbVal = idbData[k];
    const lsVal = lsData[k];
    if (idbVal !== undefined && lsVal !== undefined) {
      const idbTs = extractSavedTimestamp(idbVal);
      const lsTs = extractSavedTimestamp(lsVal);
      if (idbTs > lsTs) {
        memoryKV[k] = idbVal;
      } else if (lsTs > idbTs) {
        memoryKV[k] = lsVal;
        idbSet(k, lsVal);
      } else {
        // 旧版无 _savedAt 字段时，若 IndexedDB 数据更完整（曾因 localStorage 5MB 超限写失败），优先取 IndexedDB
        memoryKV[k] = idbVal.length >= lsVal.length ? idbVal : lsVal;
      }
    } else if (idbVal !== undefined) {
      memoryKV[k] = idbVal;
    } else if (lsVal !== undefined) {
      memoryKV[k] = lsVal;
      idbSet(k, lsVal);
    }
  }
}

function kvSet(key, val) {
  let payload = val;
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    payload = { ...val, _savedAt: Date.now() };
  }
  const str = typeof payload === 'string' ? payload : JSON.stringify(payload);
  memoryKV[key] = str;
  idbSet(key, str);

  try {
    if (str.length <= LS_MIRROR_MAX_CHARS) {
      localStorage.setItem(key, str);
    } else {
      // 大体积状态不再塞入 localStorage，主动移除旧快照防止下次启动误读回档
      localStorage.removeItem(key);
    }
  } catch (e) {
    // 捕获 QuotaExceededError 时立即清除 localStorage 里的陈旧残影，确保唯读 IndexedDB 新数据
    try { localStorage.removeItem(key); } catch (err) {}
  }
}

function kvGet(key) {
  if (memoryKV[key] !== undefined) return memoryKV[key];
  try {
    const v = localStorage.getItem(key);
    if (v !== null) {
      memoryKV[key] = v;
      return v;
    }
  } catch (e) {}
  return null;
}

function kvRemove(key) {
  delete memoryKV[key];
  try { localStorage.removeItem(key); } catch (e) {}
  openIDB().then(db => {
    if (!db) return;
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
    } catch (e) {}
  });
}

// ==================== 多端数据合并算法（细粒度时间戳合并 + 墓碑机制 + 会话 LRU 治理） ====================
const MAX_SAVED_SESSIONS = 15;
const NOTE_TOMBSTONE_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 天后自动清理已清空的空笔记墓碑

function mergeRecordsMap(localMap, remoteMap) {
  const merged = { ...(localMap || {}) };
  Object.entries(remoteMap || {}).forEach(([qid, r]) => {
    const l = merged[qid];
    if (!l) {
      merged[qid] = r;
    } else {
      const lTime = l.updatedAt || 0;
      const rTime = r.updatedAt || 0;
      if (rTime > lTime || (rTime === lTime && (r.attempts || 0) > (l.attempts || 0))) {
        merged[qid] = { ...l, ...r };
      }
    }
  });
  return merged;
}

// 个人笔记细粒度时间戳合并（支持删除墓碑 text: ''，彻底修复清空笔记后云端旧笔记“诈尸”与覆盖新改笔记 Bug）
function mergeNoteMetaMap(localMeta, remoteMeta, legacyLocalNotes = {}, legacyRemoteNotes = {}) {
  const now = Date.now();
  const norm = (metaObj, legacyObj, fallbackTs) => {
    const out = {};
    Object.entries(legacyObj || {}).forEach(([qid, txt]) => {
      if (typeof txt === 'string' && txt) {
        out[qid] = { text: txt, updatedAt: fallbackTs };
      }
    });
    Object.entries(metaObj || {}).forEach(([qid, item]) => {
      if (item && typeof item === 'object') {
        out[qid] = { text: String(item.text ?? ''), updatedAt: Number(item.updatedAt) || fallbackTs };
      } else if (typeof item === 'string') {
        out[qid] = { text: item, updatedAt: fallbackTs };
      }
    });
    return out;
  };

  // 若远端仅有旧版 notes 无时间戳，赋予基线时间戳 1；本地未标记时间戳的旧笔记赋予 2 以保护本地未同步变更
  const lMap = norm(localMeta, legacyLocalNotes, 2);
  const rMap = norm(remoteMeta, legacyRemoteNotes, 1);
  const allIds = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);
  const mergedMeta = {};
  const activeNotes = {};

  allIds.forEach(qid => {
    const l = lMap[qid];
    const r = rMap[qid];
    const winner = !l ? r : !r ? l : (r.updatedAt > l.updatedAt ? r : l);
    if (!winner) return;
    // 保留非空笔记，或 60 天内的删除墓碑（确保多设备同步清空状态）
    if (winner.text || (now - (winner.updatedAt || 0) < NOTE_TOMBSTONE_TTL_MS)) {
      mergedMeta[qid] = winner;
    }
    if (winner.text) {
      activeNotes[qid] = winner.text;
    }
  });

  return { noteMeta: mergedMeta, notes: activeNotes };
}

function mergeDailyStats(localD, remoteD) {
  const merged = { ...(localD || {}) };
  Object.entries(remoteD || {}).forEach(([day, rv]) => {
    const lv = merged[day];
    if (!lv || (rv.count || 0) > (lv.count || 0)) merged[day] = rv;
  });
  return merged;
}

// 限制缓存会话总数（LRU 淘汰一次性单题重做与久远会话），确保进度包体积远小于 55KB keepalive 阈值
function pruneSavedSessions(sessionsMap, protectedKeys = [], maxKeep = MAX_SAVED_SESSIONS) {
  if (!sessionsMap || typeof sessionsMap !== 'object') return {};
  const entries = Object.entries(sessionsMap).filter(([, s]) => s && Array.isArray(s.queue) && s.queue.length > 0);
  if (entries.length <= maxKeep) return Object.fromEntries(entries);

  const protectedSet = new Set((protectedKeys || []).filter(Boolean));
  const mustKeep = [];
  const candidates = [];

  entries.forEach(([k, s]) => {
    const isOngoingExam = Boolean(s.isExam && !s.examFinished);
    if (protectedSet.has(k) || isOngoingExam) {
      mustKeep.push([k, s]);
    } else {
      candidates.push([k, s]);
    }
  });

  // 一次性单题重做（single:*）优先级最低，其余按 updatedAt 降序保留最近活跃会话
  candidates.sort((a, b) => {
    const aSingle = a[0].startsWith('single:') ? 1 : 0;
    const bSingle = b[0].startsWith('single:') ? 1 : 0;
    if (aSingle !== bSingle) return aSingle - bSingle;
    return (b[1].updatedAt || 0) - (a[1].updatedAt || 0);
  });

  const quota = Math.max(0, maxKeep - mustKeep.length);
  return Object.fromEntries([...mustKeep, ...candidates.slice(0, quota)]);
}

function mergeSessionsMap(localMap, remoteMap, protectedKeys = []) {
  const merged = { ...(localMap || {}) };
  Object.entries(remoteMap || {}).forEach(([k, rs]) => {
    const ls = merged[k];
    if (!ls) {
      merged[k] = rs;
    } else {
      const lReset = ls.resetAt || 0;
      const rReset = rs.resetAt || 0;
      if (rReset > lReset && rReset >= (ls.updatedAt || 0)) {
        merged[k] = rs;
      } else if (lReset > rReset && lReset >= (rs.updatedAt || 0)) {
        merged[k] = ls;
      } else {
        const newer = (rs.updatedAt || 0) >= (ls.updatedAt || 0) ? rs : ls;
        const older = newer === rs ? ls : rs;
        const mergedAns = { ...(older.answers || {}), ...(newer.answers || {}) };
        const bestIdx = Math.max(ls.index || 0, rs.index || 0);
        merged[k] = {
          ...newer,
          index: Math.min(bestIdx, Math.max(0, (newer.queue || []).length - 1)),
          answers: mergedAns,
          updatedAt: Math.max(ls.updatedAt || 0, rs.updatedAt || 0)
        };
      }
    }
  });
  return pruneSavedSessions(merged, protectedKeys);
}
