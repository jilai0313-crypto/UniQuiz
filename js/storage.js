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

// ==================== 多端数据合并算法（细粒度时间戳合并） ====================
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

function mergeDailyStats(localD, remoteD) {
  const merged = { ...(localD || {}) };
  Object.entries(remoteD || {}).forEach(([day, rv]) => {
    const lv = merged[day];
    if (!lv || (rv.count || 0) > (lv.count || 0)) merged[day] = rv;
  });
  return merged;
}

function mergeSessionsMap(localMap, remoteMap) {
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
  return merged;
}
