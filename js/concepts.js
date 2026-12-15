// ==================== UniQuiz Pro V7.0 概念速查与零基础知识引擎 ====================
// 特性：有限高频必考地图 + 无限原地递归追问 + 课本原话挖空背诵 + 云端热更新（免重复部署）

const CONCEPT_BANKS_KEY = 'uniquiz_v7_concept_banks_2026';
const USER_CONCEPTS_KEY = 'uniquiz_v7_user_concepts_2026';
const PRESET_CONCEPT_FILES = [
  './data/concepts/c_python.json',
  './data/concepts/c_cn.json',
  './data/concepts/c_marx.json',
  './data/concepts/c_ds.json'
];

const conceptState = {
  loaded: false,
  cloudTableMissing: false,
  banks: {},        // courseId -> { courseId, courseName, version, updatedAt, concepts: [] }
  userCards: [],    // AI 查词沉淀的个人生词卡片
  mastery: {},      // conceptId -> { level: 'unfamiliar'|'familiar'|'mastered', note: '', updatedAt }
  updatedAt: 0,
  ui: {
    courseId: null,     // null = 书架首页；'__vocab__' = 我的生词本；其余 = 具体科目ID
    selectedChapter: null, // null = 书内目录；string = 沉浸阅读该章节（'__all__' 表示全书连续精读）
    readerIndex: 0,     // 沉浸阅读当前卡片下标
    readerOnlyUnmastered: false,
    search: '',
    mode: 'eli5',       // 'eli5' | 'formal'
    clozeMode: false,
    drawerOpen: false,
    drawerHeightVh: 52, // 半屏默认，可自由上下拖拽 (32~90dvh)
    drawerTab: 'ai',    // 'ai'（默认优先）| 'web'（同页内嵌网页搜索）
    webEngine: (typeof localStorage !== 'undefined' && localStorage.getItem('uniquiz_web_engine_v2')) || 'baike', // 'baike' | 'quark' | 'bingdict' | 'youdao' | 'wiki'
    drawerStack: []     // [{ term, conceptId, courseId, context, card, loading, error }]
  }
};

function getConceptBanksStorageKey() {
  if (typeof state !== 'undefined' && state.auth && state.auth.email) {
    return CONCEPT_BANKS_KEY + '__u_' + state.auth.email.toLowerCase();
  }
  return CONCEPT_BANKS_KEY;
}

function getUserConceptsStorageKey() {
  if (typeof state !== 'undefined' && state.auth && state.auth.email) {
    return USER_CONCEPTS_KEY + '__u_' + state.auth.email.toLowerCase();
  }
  return USER_CONCEPTS_KEY;
}

function normalizeConceptItem(raw, fallbackCourseId = 'c_general', isUserSaved = false) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title || raw.name || '').trim();
  if (!title) return null;
  const cid = String(raw.courseId || raw.course_id || fallbackCourseId || 'c_general').trim();
  const safeId = String(raw.id || `${cid}_${title.replace(/\s+/g, '_').slice(0, 24)}_${Math.random().toString(36).slice(2, 6)}`).trim();
  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases.map(x => String(x || '').trim()).filter(Boolean)
    : [];
  const examples = Array.isArray(raw.examples)
    ? raw.examples.map(x => String(x || '').trim()).filter(Boolean)
    : (raw.example ? [String(raw.example).trim()] : []);
  const comparisons = Array.isArray(raw.comparisons)
    ? raw.comparisons.filter(x => x && (x.left || x.right)).map(x => ({
        left: String(x.left || '').trim(),
        right: String(x.right || '').trim()
      }))
    : [];
  const prereqs = Array.isArray(raw.prereqs)
    ? raw.prereqs.map(x => String(x || '').trim()).filter(Boolean)
    : (Array.isArray(raw.prereq_terms) ? raw.prereq_terms.map(x => String(x || '').trim()).filter(Boolean) : []);

  return {
    id: safeId,
    courseId: cid,
    chapter: String(raw.chapter || (isUserSaved ? 'AI 查词沉淀' : '核心基础概念')).trim(),
    title,
    aliases,
    priority: raw.priority === 'foundation' ? 'foundation' : 'high',
    formal_def: String(raw.formal_def || raw.formalDef || raw.definition || '').trim(),
    eli5: String(raw.eli5 || raw.plain || '').trim(),
    examples,
    comparisons,
    prereqs,
    exam_tips: String(raw.exam_tips || raw.examTips || '').trim(),
    isUserSaved: Boolean(raw.isUserSaved || isUserSaved),
    updatedAt: Number(raw.updatedAt) || Date.now()
  };
}

function saveConceptsLocal() {
  try {
    kvSet(getConceptBanksStorageKey(), {
      banks: conceptState.banks,
      updatedAt: Date.now()
    });
    kvSet(getUserConceptsStorageKey(), {
      userCards: conceptState.userCards,
      mastery: conceptState.mastery,
      updatedAt: conceptState.updatedAt || Date.now()
    });
  } catch (e) {}
}

async function loadPresetConceptBanksIfNeeded() {
  const existingBankIds = Object.keys(conceptState.banks || {});
  const tasks = PRESET_CONCEPT_FILES.map(async (url) => {
    try {
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.courseId || !Array.isArray(data.concepts)) return;
      const cid = data.courseId;
      const cur = conceptState.banks[cid];
      if (!cur || !Array.isArray(cur.concepts) || cur.concepts.length === 0) {
        conceptState.banks[cid] = {
          courseId: cid,
          courseName: data.courseName || cid,
          version: Number(data.version) || 1,
          updatedAt: Date.now(),
          concepts: data.concepts.map(c => normalizeConceptItem(c, cid, false)).filter(Boolean)
        };
      }
    } catch (e) {}
  });
  await Promise.allSettled(tasks);
  if (Object.keys(conceptState.banks).length !== existingBankIds.length) {
    saveConceptsLocal();
  }
}

async function initConceptsEngine() {
  try {
    const rawBanks = kvGet(getConceptBanksStorageKey());
    if (rawBanks) {
      const parsed = JSON.parse(rawBanks);
      if (parsed && parsed.banks && typeof parsed.banks === 'object') {
        conceptState.banks = parsed.banks;
      }
    }
    const rawUser = kvGet(getUserConceptsStorageKey());
    if (rawUser) {
      const parsed = JSON.parse(rawUser);
      if (parsed && typeof parsed === 'object') {
        conceptState.userCards = Array.isArray(parsed.userCards) ? parsed.userCards : [];
        conceptState.mastery = (parsed.mastery && typeof parsed.mastery === 'object') ? parsed.mastery : {};
        conceptState.updatedAt = Number(parsed.updatedAt) || 0;
      }
    }
  } catch (e) {}

  await loadPresetConceptBanksIfNeeded();
  conceptState.loaded = true;
  initConceptSelectionLookup();
  initConceptMultiPlatformNav();
}

// ==================== 多端交互：安卓系统返回键逐级回退 + 平板/桌面键盘翻卡 ====================
function pushConceptHistoryLayer(layerName) {
  try {
    if (window.location && window.location.protocol === 'file:') return;
    if (window.history && typeof window.history.pushState === 'function') {
      window.history.pushState({ uqConceptLayer: layerName, ts: Date.now() }, '');
    }
  } catch (_) {}
}

function initConceptMultiPlatformNav() {
  if (window.__uqMultiPlatformNavInited) return;
  window.__uqMultiPlatformNavInited = true;

  // 1. 安卓侧滑返回 / 物理返回键：先关查词抽屉 -> 再退目录 -> 再退书架，不直接退出 App
  window.addEventListener('popstate', () => {
    if (conceptState.ui.drawerOpen) {
      closeConceptDrawer(true);
      return;
    }
    if (typeof state !== 'undefined' && state.activeView === 'concepts') {
      if (conceptState.ui.selectedChapter) {
        conceptState.ui.selectedChapter = null;
        if (typeof render === 'function') render();
        return;
      }
      if (conceptState.ui.courseId) {
        conceptState.ui.courseId = null;
        if (typeof render === 'function') render();
        return;
      }
    }
  });

  // 2. 电脑 / iPad 外接键盘：在概念沉浸精读页支持 ←/→ 翻卡、Space/C 挖空、1/2/3 标掌握度、Esc 返回
  document.addEventListener('keydown', (e) => {
    if (typeof state === 'undefined' || state.activeView !== 'concepts') return;
    if (conceptState.ui.drawerOpen) return;
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && !modalRoot.classList.contains('hidden')) return;
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const ui = conceptState.ui;
    if (ui.selectedChapter) {
      const q = getBookReaderQueue();
      if (e.key === 'ArrowLeft') {
        if (ui.readerIndex > 0) {
          e.preventDefault();
          ui.readerIndex--;
          render();
          if (typeof setAppScrollTop === 'function') setAppScrollTop(0, false); else window.scrollTo({ top: 0, behavior: 'instant' });
        }
      } else if (e.key === 'ArrowRight') {
        if (ui.readerIndex < q.length - 1) {
          e.preventDefault();
          ui.readerIndex++;
          render();
          if (typeof setAppScrollTop === 'function') setAppScrollTop(0, false); else window.scrollTo({ top: 0, behavior: 'instant' });
        }
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        ui.clozeMode = !ui.clozeMode;
        render();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        const cur = q[ui.readerIndex];
        if (cur) {
          e.preventDefault();
          const map = { '1': 'unfamiliar', '2': 'familiar', '3': 'mastered' };
          setConceptMastery(cur.id, map[e.key]);
          render();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        ui.selectedChapter = null;
        render();
      }
    } else if (ui.courseId && e.key === 'Escape') {
      e.preventDefault();
      ui.courseId = null;
      render();
    }
  });
}

// ==================== 云端同步（Supabase concept_banks + user_concepts） ====================
async function pullConceptsFromCloud() {
  if (typeof state === 'undefined' || state.auth.mode !== 'cloud' || !hasCloudConfig() || !state.auth.accessToken || !state.auth.userId) return;
  try {
    const [banksRes, userRes] = await Promise.all([
      fetch(`${state.cloudConfig.url}/rest/v1/concept_banks?select=course_id,course_name,concepts,version,updated_at`, { headers: authHeaders() }),
      fetch(`${state.cloudConfig.url}/rest/v1/user_concepts?user_id=eq.${encodeURIComponent(state.auth.userId)}&select=payload,updated_at`, { headers: authHeaders() })
    ]);

    if (banksRes.status === 404 || userRes.status === 404 || banksRes.status === 400 || userRes.status === 400) {
      conceptState.cloudTableMissing = true;
      return;
    }
    conceptState.cloudTableMissing = false;

    if (banksRes.ok) {
      const rows = await banksRes.json();
      if (Array.isArray(rows)) {
        rows.forEach(row => {
          if (!row || !row.course_id || !Array.isArray(row.concepts)) return;
          const localBank = conceptState.banks[row.course_id];
          const remoteVer = Number(row.version) || 1;
          const localVer = localBank ? (Number(localBank.version) || 0) : 0;
          if (!localBank || remoteVer >= localVer) {
            conceptState.banks[row.course_id] = {
              courseId: row.course_id,
              courseName: row.course_name || (localBank && localBank.courseName) || row.course_id,
              version: remoteVer,
              updatedAt: row.updated_at ? Date.parse(row.updated_at) : Date.now(),
              concepts: row.concepts.map(c => normalizeConceptItem(c, row.course_id, false)).filter(Boolean)
            };
          }
        });
      }
    }

    if (userRes.ok) {
      const rows = await userRes.json();
      const payload = (Array.isArray(rows) && rows.length && rows[0].payload) ? rows[0].payload : null;
      if (payload && typeof payload === 'object') {
        // 合并个人生词本（按 id/title 去重，取更新时间戳）
        const cardMap = new Map();
        (conceptState.userCards || []).forEach(c => cardMap.set(c.id, c));
        (Array.isArray(payload.userCards) ? payload.userCards : []).forEach(rc => {
          const norm = normalizeConceptItem(rc, rc.courseId || 'c_general', true);
          if (!norm) return;
          const lc = cardMap.get(norm.id);
          if (!lc || (norm.updatedAt || 0) > (lc.updatedAt || 0)) {
            cardMap.set(norm.id, norm);
          }
        });
        conceptState.userCards = [...cardMap.values()];

        // 合并掌握度
        const rMastery = payload.mastery || {};
        Object.entries(rMastery).forEach(([cid, rm]) => {
          const lm = conceptState.mastery[cid];
          if (!lm || (rm.updatedAt || 0) > (lm.updatedAt || 0)) {
            conceptState.mastery[cid] = rm;
          }
        });
      }
    }

    saveConceptsLocal();
    if (state.activeView === 'concepts' && typeof render === 'function') render();
  } catch (e) {
    console.warn('[Concepts] Cloud pull skipped:', e);
  }
}

async function pushUserConceptsToCloud(silent = true) {
  conceptState.updatedAt = Date.now();
  saveConceptsLocal();
  if (typeof state === 'undefined' || state.auth.mode !== 'cloud' || !hasCloudConfig() || !state.auth.accessToken || !state.auth.userId || conceptState.cloudTableMissing) return;
  try {
    const res = await fetch(`${state.cloudConfig.url}/rest/v1/user_concepts?on_conflict=user_id`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates' }),
      body: JSON.stringify({
        user_id: state.auth.userId,
        email: state.auth.email,
        payload: {
          userCards: conceptState.userCards,
          mastery: conceptState.mastery
        },
        updated_at: new Date().toISOString()
      })
    });
    if (res.status === 404 || res.status === 400) {
      conceptState.cloudTableMissing = true;
    } else if (!silent && res.ok && typeof showToast === 'function') {
      showToast('个人概念生词本已同步云端', 'success');
    }
  } catch (e) {}
}

async function pushConceptBankToCloud(courseId) {
  const bank = conceptState.banks[courseId];
  if (!bank) return { ok: false, reason: '本地无此概念库' };
  saveConceptsLocal();
  if (typeof state === 'undefined' || state.auth.mode !== 'cloud' || !hasCloudConfig() || !state.auth.accessToken || !state.auth.userId) {
    return { ok: false, reason: '未登录云端账号（已保存本机离线可用）' };
  }
  try {
    const res = await fetch(`${state.cloudConfig.url}/rest/v1/concept_banks?on_conflict=course_id`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates' }),
      body: JSON.stringify({
        course_id: bank.courseId,
        owner_id: state.auth.userId,
        owner_email: state.auth.email,
        course_name: bank.courseName || bank.courseId,
        concepts: bank.concepts || [],
        visibility: 'public',
        version: Number(bank.version) || 1,
        updated_at: new Date().toISOString()
      })
    });
    if (res.status === 404 || res.status === 400) {
      conceptState.cloudTableMissing = true;
      return { ok: false, reason: 'Supabase 尚未执行 V7 建表 SQL（已保存本机，建表后自动同步）' };
    }
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      return { ok: false, reason: `HTTP ${res.status} ${txt.slice(0, 80)}` };
    }
    conceptState.cloudTableMissing = false;
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e.message || '网络异常' };
  }
}

// ==================== 查询与索引辅助函数（支持云端课程名智能匹配预置概念库） ====================
function normalizeCourseKeyName(name) {
  return String(name || '').toLowerCase().replace(/[\s（）()·\-_—【】\[\]]+/g, '');
}

function matchPresetBankIdForCourseName(courseName) {
  const norm = normalizeCourseKeyName(courseName);
  if (!norm) return null;
  if (norm.includes('python')) return 'c_python';
  if (norm.includes('计算机网络') || norm.includes('计网') || norm.includes('王道计网')) return 'c_cn';
  if (norm.includes('马克思') || norm.includes('马原')) return 'c_marx';
  if (norm.includes('数据结构')) return 'c_ds';
  return null;
}

function resolveEquivalentCourseIds(courseId) {
  if (!courseId || courseId === 'all') return null;
  const ids = new Set([courseId]);
  const courseObj = (typeof state !== 'undefined' && Array.isArray(state.courses))
    ? state.courses.find(c => c.id === courseId)
    : null;
  if (courseObj && courseObj.name) {
    const presetId = matchPresetBankIdForCourseName(courseObj.name);
    if (presetId) ids.add(presetId);
    const targetNorm = normalizeCourseKeyName(courseObj.name);
    Object.values(conceptState.banks || {}).forEach(b => {
      if (normalizeCourseKeyName(b.courseName) === targetNorm) ids.add(b.courseId);
    });
  }
  return ids;
}

function getAllConceptCourses() {
  const map = new Map();
  const coveredBankIds = new Set();
  if (typeof state !== 'undefined' && Array.isArray(state.courses)) {
    state.courses.forEach(c => {
      map.set(c.id, { id: c.id, name: c.name });
      const eq = resolveEquivalentCourseIds(c.id);
      if (eq) eq.forEach(eid => coveredBankIds.add(eid));
    });
  }
  Object.values(conceptState.banks || {}).forEach(b => {
    if (!map.has(b.courseId) && !coveredBankIds.has(b.courseId)) {
      map.set(b.courseId, { id: b.courseId, name: b.courseName || b.courseId });
    }
  });
  return [...map.values()];
}

function getConceptCourseName(courseId) {
  if (typeof state !== 'undefined' && Array.isArray(state.courses)) {
    const c = state.courses.find(x => x.id === courseId);
    if (c && c.name) return c.name;
  }
  const b = conceptState.banks && conceptState.banks[courseId];
  if (b && b.courseName) return b.courseName;
  if (courseId === 'c_general') return '通用基础生词';
  return courseId || '未分类';
}

function getAllConceptsList(courseId = 'all') {
  const list = [];
  const seen = new Set();
  const allowedIds = resolveEquivalentCourseIds(courseId);
  Object.values(conceptState.banks || {}).forEach(bank => {
    if (allowedIds && !allowedIds.has(bank.courseId)) return;
    (bank.concepts || []).forEach(c => {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        list.push(c);
      }
    });
  });
  (conceptState.userCards || []).forEach(c => {
    if (allowedIds && !allowedIds.has(c.courseId)) return;
    if (!seen.has(c.id)) {
      seen.add(c.id);
      list.push(c);
    }
  });
  return list;
}

function findConceptByIdOrTerm(idOrTerm, preferCourseId = null) {
  const raw = String(idOrTerm || '').trim();
  if (!raw) return null;
  const low = raw.toLowerCase();
  const all = getAllConceptsList('all');

  // 1. 精确 ID 匹配
  const byId = all.find(c => c.id === raw);
  if (byId) return byId;

  // 2. 精确标题或别名匹配（优先当前课程）
  const exactMatches = all.filter(c => {
    if (c.title.toLowerCase() === low) return true;
    return (c.aliases || []).some(a => a.toLowerCase() === low);
  });
  if (exactMatches.length) {
    if (preferCourseId) {
      const same = exactMatches.find(c => c.courseId === preferCourseId);
      if (same) return same;
    }
    return exactMatches[0];
  }

  // 3. 包含匹配（仅用于较长词，避免误匹配）
  if (low.length >= 2) {
    const fuzzy = all.filter(c =>
      c.title.toLowerCase().includes(low) ||
      (c.aliases || []).some(a => a.toLowerCase().includes(low))
    );
    if (fuzzy.length) {
      if (preferCourseId) {
        const same = fuzzy.find(c => c.courseId === preferCourseId);
        if (same) return same;
      }
      return fuzzy[0];
    }
  }
  return null;
}

function getConceptMastery(conceptId) {
  return (conceptState.mastery && conceptState.mastery[conceptId]) || { level: 'unfamiliar', note: '', updatedAt: 0 };
}

function setConceptMastery(conceptId, level) {
  if (!conceptId) return;
  const cur = getConceptMastery(conceptId);
  conceptState.mastery[conceptId] = {
    ...cur,
    level,
    updatedAt: Date.now()
  };
  pushUserConceptsToCloud(true);
}

// 渲染带 {{关键词}} 挖空语法的富文本
function renderConceptRichText(text, clozeEnabled = false) {
  if (!text) return '';
  if (!clozeEnabled) {
    const clean = String(text).replace(/\{\{([^}]+)\}\}/g, '**$1**');
    return renderRichText(clean);
  }
  const placeholders = [];
  const replaced = String(text).replace(/\{\{([^}]+)\}\}/g, (_, kw) => {
    const idx = placeholders.length;
    placeholders.push(`<button type="button" class="uq-cloze" data-cloze-reveal="1" title="点击显示/隐藏关键词">${escapeHtml(kw)}</button>`);
    return `@@UQ_CLZ_${idx}@@`;
  });
  let html = renderRichText(replaced);
  html = html.replace(/@@UQ_CLZ_(\d+)@@/g, (_, i) => placeholders[Number(i)]);
  return html;
}

// ==================== 刷题页自动术语高亮引擎（安全不破坏公式与代码） ====================
function annotateConceptsInElement(rootEl, courseId = null) {
  if (!rootEl) return;
  const pool = [];
  if (courseId) {
    pool.push(...getAllConceptsList(courseId));
  }
  // 补充个人生词本里的词
  (conceptState.userCards || []).forEach(c => {
    if (!pool.some(x => x.id === c.id)) pool.push(c);
  });
  if (!pool.length) return;

  // 构建 术语 -> conceptId 映射（按长度降序，避免短词截断长词）
  const termMap = new Map();
  pool.forEach(c => {
    const candidates = [c.title, ...(c.aliases || [])];
    candidates.forEach(t => {
      const clean = String(t || '').trim();
      // 过滤太短或纯符号词，英文至少3字符，中文至少2字符
      if (clean.length < 2) return;
      if (/^[a-zA-Z0-9_()\[\]{}.]+$/.test(clean) && clean.length < 3) return;
      const key = clean.toLowerCase();
      if (!termMap.has(key)) termMap.set(key, { term: clean, id: c.id });
    });
  });

  const sortedTerms = [...termMap.values()]
    .sort((a, b) => b.term.length - a.term.length)
    .slice(0, 120);
  if (!sortedTerms.length) return;

  const escReg = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`(${sortedTerms.map(x => escReg(x.term)).join('|')})`, 'gi');

  const targets = rootEl.querySelectorAll('.rich-content');
  targets.forEach(container => {
    if (container.dataset.uqTermsAnnotated === '1') return;
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || node.nodeValue.trim().length < 2) return NodeFilter.FILTER_REJECT;
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (p.closest('.katex, pre, code, a, button, input, textarea, .uq-term-link, .uq-cloze, script, style')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const textNodes = [];
    let cur;
    while ((cur = walker.nextNode())) textNodes.push(cur);

    const highlightedInContainer = new Set(); // 同一段里每个概念高亮前2次，避免满屏虚线视觉疲劳
    textNodes.forEach(tn => {
      const val = tn.nodeValue;
      pattern.lastIndex = 0;
      if (!pattern.test(val)) return;
      pattern.lastIndex = 0;

      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let match;
      let changed = false;

      while ((match = pattern.exec(val)) !== null) {
        const matchedStr = match[0];
        const info = termMap.get(matchedStr.toLowerCase());
        if (!info) continue;
        const count = highlightedInContainer.get ? 0 : 0;
        const seenKey = info.id;
        if (highlightedInContainer.has(seenKey)) continue;

        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(val.slice(lastIdx, match.index)));
        }
        const span = document.createElement('span');
        span.className = 'uq-term-link';
        span.dataset.conceptId = info.id;
        span.dataset.conceptTerm = matchedStr;
        span.title = `点击查看「${matchedStr}」零基础概念讲解`;
        span.textContent = matchedStr;
        frag.appendChild(span);
        highlightedInContainer.add(seenKey);
        lastIdx = match.index + matchedStr.length;
        changed = true;
      }

      if (changed) {
        if (lastIdx < val.length) {
          frag.appendChild(document.createTextNode(val.slice(lastIdx)));
        }
        tn.parentNode.replaceChild(frag, tn);
      }
    });
    container.dataset.uqTermsAnnotated = '1';
  });
}

// 全局事件委托：点击虚线术语词或挖空按钮
document.addEventListener('click', (e) => {
  const clozeBtn = e.target.closest('[data-cloze-reveal]');
  if (clozeBtn) {
    e.preventDefault();
    e.stopPropagation();
    clozeBtn.classList.toggle('revealed');
    return;
  }

  const termEl = e.target.closest('.uq-term-link');
  if (termEl) {
    e.preventDefault();
    e.stopPropagation();
    const cid = termEl.dataset.conceptId || null;
    const term = termEl.dataset.conceptTerm || termEl.textContent.trim();
    const curCourseId = getActivePracticeCourseId();
    const ctxText = termEl.closest('.rich-content')?.textContent?.slice(0, 220) || '';
    openConceptDrawer({ term, conceptId: cid, courseId: curCourseId, context: ctxText });
  }
});

function getActivePracticeCourseId() {
  if (typeof state !== 'undefined' && state.activeView === 'practice' && state.session && state.session.queue) {
    const qid = state.session.queue[state.session.index];
    const q = state.questions.find(x => x.id === qid);
    if (q && q.courseId) return q.courseId;
  }
  if (conceptState.ui.courseId && conceptState.ui.courseId !== 'all') {
    return conceptState.ui.courseId;
  }
  return null;
}

// ==================== 全局划词浮动「查概念」按钮 ====================
let selectionDebounceTimer = null;
function initConceptSelectionLookup() {
  if (window.__uqSelectionInited) return;
  window.__uqSelectionInited = true;
  const selBtn = document.getElementById('uq-selection-lookup-btn');
  if (selBtn && window.lucide) window.lucide.createIcons({ nodes: [selBtn] });

  const hideBtn = () => {
    const btn = document.getElementById('uq-selection-lookup-btn');
    if (btn) btn.classList.add('hidden');
  };

  const checkSelection = () => {
    const btn = document.getElementById('uq-selection-lookup-btn');
    if (!btn) return;
    const sel = window.getSelection ? window.getSelection() : null;
    if (!sel || sel.isCollapsed || !sel.rangeCount) { hideBtn(); return; }
    const text = sel.toString().trim().replace(/\s+/g, ' ');
    if (text.length < 2 || text.length > 26) { hideBtn(); return; }

    const anchorEl = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement);
    if (!anchorEl || !anchorEl.closest('#app-root') || anchorEl.closest('input, textarea, select')) {
      hideBtn();
      return;
    }

    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) { hideBtn(); return; }

    btn.dataset.selectedTerm = text;
    btn.dataset.selectedContext = anchorEl.closest('.rich-content')?.textContent?.slice(0, 220) || '';
    const top = Math.max(64, rect.top - 42);
    const left = Math.min(window.innerWidth - 110, Math.max(12, rect.left + rect.width / 2 - 48));
    btn.style.top = `${top}px`;
    btn.style.left = `${left}px`;
    btn.classList.remove('hidden');
  };

  document.addEventListener('mouseup', () => {
    clearTimeout(selectionDebounceTimer);
    selectionDebounceTimer = setTimeout(checkSelection, 80);
  });
  document.addEventListener('touchend', () => {
    clearTimeout(selectionDebounceTimer);
    selectionDebounceTimer = setTimeout(checkSelection, 260);
  });
  document.addEventListener('selectionchange', () => {
    clearTimeout(selectionDebounceTimer);
    selectionDebounceTimer = setTimeout(checkSelection, 220);
  });
  window.addEventListener('scroll', hideBtn, { passive: true });
  document.getElementById('app-root')?.addEventListener('scroll', hideBtn, { passive: true });

  document.getElementById('uq-selection-lookup-btn')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const btn = e.currentTarget;
    const term = btn.dataset.selectedTerm || '';
    const context = btn.dataset.selectedContext || '';
    hideBtn();
    if (window.getSelection) try { window.getSelection().removeAllRanges(); } catch (_) {}
    if (term) {
      openConceptDrawer({ term, courseId: getActivePracticeCourseId(), context });
    }
  });
}

// ==================== 全站「原地查词（AI 优先 + 同页网页搜索）+ 递归下钻」抽屉 ====================
function buildWebSearchUrl(term, engine = 'baike') {
  const q = encodeURIComponent(String(term || '').trim() || '计算机基础概念');
  if (engine === 'quark') return `https://quark.sm.cn/s?q=${q}`;
  if (engine === 'bingdict') return `https://cn.bing.com/dict/search?q=${q}`;
  if (engine === 'youdao') return `https://m.youdao.com/dict?le=eng&q=${q}`;
  if (engine === 'wiki') return `https://zh.m.wikipedia.org/w/index.php?search=${q}`;
  return `https://baike.baidu.com/search/word?word=${q}`;
}

let __uqLockedScrollY = 0;
let __uqScrollLocked = false;
function lockBodyScrollForDrawer() {
  if (__uqScrollLocked) return;
  __uqScrollLocked = true;
  if (typeof isAppShellScrollActive === 'function' && isAppShellScrollActive()) {
    const root = document.getElementById('app-root');
    __uqLockedScrollY = root ? root.scrollTop : 0;
    if (root) root.style.overflowY = 'hidden';
    return;
  }
  __uqLockedScrollY = window.scrollY || window.pageYOffset || 0;
  document.documentElement.classList.add('uq-drawer-lock');
  document.body.classList.add('uq-drawer-lock');
  document.body.style.top = `-${__uqLockedScrollY}px`;
}
function unlockBodyScrollForDrawer() {
  if (!__uqScrollLocked) return;
  __uqScrollLocked = false;
  const root = document.getElementById('app-root');
  if (root && root.style.overflowY === 'hidden') {
    root.style.overflowY = '';
    root.scrollTop = __uqLockedScrollY;
    return;
  }
  document.documentElement.classList.remove('uq-drawer-lock');
  document.body.classList.remove('uq-drawer-lock');
  document.body.style.top = '';
  window.scrollTo(0, __uqLockedScrollY);
}

function openConceptDrawer({ term = '', conceptId = null, courseId = null, context = '', resetStack = false, tab = 'ai' } = {}) {
  const cleanTerm = String(term || '').trim();
  const matched = conceptId
    ? findConceptByIdOrTerm(conceptId, courseId)
    : (cleanTerm ? findConceptByIdOrTerm(cleanTerm, courseId) : null);

  const entry = {
    term: cleanTerm || (matched ? matched.title : ''),
    conceptId: matched ? matched.id : null,
    courseId: courseId || (matched ? matched.courseId : getActivePracticeCourseId()) || 'c_general',
    context: context || '',
    card: matched || null,
    loading: false,
    error: ''
  };

  if (resetStack || !conceptState.ui.drawerOpen) {
    conceptState.ui.drawerStack = entry.term ? [entry] : [];
  } else if (entry.term) {
    const top = conceptState.ui.drawerStack[conceptState.ui.drawerStack.length - 1];
    if (!top || top.term.toLowerCase() !== entry.term.toLowerCase()) {
      conceptState.ui.drawerStack.push(entry);
    }
  }

  const wasClosed = !conceptState.ui.drawerOpen;
  conceptState.ui.drawerOpen = true;
  conceptState.ui.drawerTab = tab === 'web' ? 'web' : 'ai';
  if (wasClosed) pushConceptHistoryLayer('drawer');
  lockBodyScrollForDrawer();
  renderConceptDrawer();

  // AI 优先：本地无匹配且已配置 AI 时，自动立刻触发零基础大白话讲解
  const cur = conceptState.ui.drawerStack[conceptState.ui.drawerStack.length - 1];
  if (cur && !cur.card && cur.term && conceptState.ui.drawerTab === 'ai' && typeof hasAiConfig === 'function' && hasAiConfig()) {
    triggerAiConceptLookup(conceptState.ui.drawerStack.length - 1);
  }
}

function closeConceptDrawer(fromPopstate = false) {
  conceptState.ui.drawerOpen = false;
  if (window.__uqDrawerDragCleanup) { window.__uqDrawerDragCleanup(); window.__uqDrawerDragCleanup = null; }
  unlockBodyScrollForDrawer();
  const root = document.getElementById('concept-drawer-root');
  if (root) {
    root.className = 'hidden';
    root.innerHTML = '';
  }
}

async function triggerAiConceptLookup(stackIdx) {
  const entry = conceptState.ui.drawerStack[stackIdx];
  if (!entry || !entry.term) return;
  if (typeof hasAiConfig !== 'function' || !hasAiConfig()) {
    entry.error = '尚未配置 AI 助教密钥，可点击下方「配置 AI 密钥」或切到「同页网页搜索」直接查看';
    renderConceptDrawer();
    return;
  }

  conceptState.ui.drawerTab = 'ai';
  entry.loading = true;
  entry.error = '';
  renderConceptDrawer();

  try {
    const courseName = entry.courseId && entry.courseId !== 'c_general' ? getConceptCourseName(entry.courseId) : '';
    const msgs = buildConceptLookupMessages(entry.term, courseName, entry.context);
    const raw = await callAiChat(msgs, 0.25);
    const parsed = extractJsonObjectFromText(raw);
    const card = normalizeConceptItem({
      ...parsed,
      title: parsed.title || entry.term,
      courseId: entry.courseId || 'c_general',
      prereqs: parsed.prereq_terms || parsed.prereqs || []
    }, entry.courseId || 'c_general', true);

    entry.card = card;
    entry.conceptId = card ? card.id : null;
    entry.loading = false;
    renderConceptDrawer();
  } catch (err) {
    entry.loading = false;
    entry.error = err.message || 'AI 查词失败，请重试或切换到「同页网页搜索」';
    renderConceptDrawer();
  }
}

function saveCardToPersonalVocab(card) {
  if (!card) return;
  const norm = normalizeConceptItem({ ...card, isUserSaved: true, updatedAt: Date.now() }, card.courseId || 'c_general', true);
  if (!norm) return;
  const idx = conceptState.userCards.findIndex(c => c.id === norm.id || c.title.toLowerCase() === norm.title.toLowerCase());
  if (idx >= 0) {
    conceptState.userCards[idx] = { ...conceptState.userCards[idx], ...norm, isUserSaved: true, updatedAt: Date.now() };
  } else {
    conceptState.userCards.unshift(norm);
  }
  if (!conceptState.mastery[norm.id]) {
    conceptState.mastery[norm.id] = { level: 'unfamiliar', note: '', updatedAt: Date.now() };
  }
  pushUserConceptsToCloud(true);
  if (typeof showToast === 'function') showToast(`已将「${norm.title}」存入我的生词本`, 'success');
}

function renderConceptDrawer() {
  const root = document.getElementById('concept-drawer-root');
  if (!root) return;
  if (!conceptState.ui.drawerOpen) {
    root.className = 'hidden';
    root.innerHTML = '';
    return;
  }

  const stack = conceptState.ui.drawerStack;
  const curIdx = stack.length - 1;
  const cur = curIdx >= 0 ? stack[curIdx] : null;
  const card = cur ? cur.card : null;
  const isSavedInVocab = card && conceptState.userCards.some(c => c.id === card.id || c.title.toLowerCase() === card.title.toLowerCase());
  const mastery = card ? getConceptMastery(card.id) : { level: 'unfamiliar' };
  const searchTerm = cur ? cur.term : '';
  const activeTab = conceptState.ui.drawerTab === 'web' ? 'web' : 'ai';
  const webEngine = conceptState.ui.webEngine || 'baike';
  const encodedSearch = encodeURIComponent(searchTerm || '计算机基础概念');

  const breadcrumbHtml = stack.length > 1 ? `
    <div class="flex items-center gap-1 overflow-x-auto pb-1 text-[11px] text-slate-500">
      ${stack.map((item, i) => `
        ${i > 0 ? `<span class="uq-crumb-sep">›</span>` : ''}
        <button type="button" data-drawer-crumb="${i}" class="px-1.5 py-0.5 rounded-md shrink-0 transition ${i === curIdx ? 'bg-indigo-100 text-indigo-700 font-semibold' : 'hover:bg-slate-100'}">${escapeHtml(item.term)}</button>
      `).join('')}
    </div>
  ` : '';

  let contentHtml = '';
  if (activeTab === 'web') {
    const iframeUrl = buildWebSearchUrl(searchTerm, webEngine);
    contentHtml = `
      <div class="uq-web-pane">
        <div class="uq-web-toolbar">
          <div class="uq-web-engine-row">
            <button type="button" data-web-engine="baike" class="uq-engine-pill ${webEngine === 'baike' ? 'active' : ''}">百科</button>
            <button type="button" data-web-engine="quark" class="uq-engine-pill ${webEngine === 'quark' ? 'active' : ''}">夸克</button>
            <button type="button" data-web-engine="bingdict" class="uq-engine-pill ${webEngine === 'bingdict' ? 'active' : ''}">必应词典</button>
            <button type="button" data-web-engine="youdao" class="uq-engine-pill ${webEngine === 'youdao' ? 'active' : ''}">有道</button>
            <button type="button" data-web-engine="wiki" class="uq-engine-pill ${webEngine === 'wiki' ? 'active' : ''}">维基</button>
          </div>
          <div class="uq-web-ext-row">
            <span class="text-[10px] text-slate-400 shrink-0">纯净外跳</span>
            <a href="https://cn.bing.com/search?q=${encodedSearch}" target="_blank" rel="noopener noreferrer" class="uq-ext-pill">
              <i data-lucide="external-link" stroke-width="1.7" class="w-3 h-3"></i><span>必应</span>
            </a>
            <a href="https://metaso.cn/?q=${encodedSearch}" target="_blank" rel="noopener noreferrer" class="uq-ext-pill">
              <i data-lucide="sparkles" stroke-width="1.7" class="w-3 h-3"></i><span>秘塔</span>
            </a>
            <a href="https://www.google.com/search?q=${encodedSearch}" target="_blank" rel="noopener noreferrer" class="uq-ext-pill">
              <i data-lucide="globe" stroke-width="1.7" class="w-3 h-3"></i><span>Google</span>
            </a>
          </div>
        </div>
        ${searchTerm ? `
          <div class="uq-web-frame-wrap">
            <iframe class="uq-web-iframe" src="${iframeUrl}" title="同页网页搜索" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>
          </div>
        ` : `
          <div class="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-2">
            <div class="w-9 h-9 rounded-full bg-slate-100 text-slate-500 inline-flex items-center justify-center">
              <i data-lucide="globe" stroke-width="1.7" class="w-4 h-4"></i>
            </div>
            <div class="text-sm font-semibold text-slate-800">在上方输入任意词即可同页浏览网页结果</div>
            <div class="text-xs text-slate-500">内置百科、夸克、必应词典、有道、维基无广告同页直看，并支持必应/秘塔/Google 一键外跳</div>
          </div>
        `}
      </div>
    `;
  } else {
    let aiInner = '';
    if (!cur) {
      const recent = conceptState.userCards.slice(0, 8);
      aiInner = `
        <div class="space-y-4 py-2">
          <div class="uq-box-formal text-xs text-slate-600 leading-relaxed">
            输入任何看不懂的名词（如 <strong>不可变对象</strong>、<strong>哈希值</strong>、<strong>滑动窗口</strong>、<strong>范式</strong>），<strong>优先由 AI 用零基础大白话讲透</strong>，并可随时切到右侧「同页网页搜索」核对教材原词。
          </div>
          ${recent.length ? `
            <div class="space-y-2">
              <div class="text-xs font-semibold text-slate-500">最近查过的生词</div>
              <div class="flex flex-wrap gap-1.5">
                ${recent.map(c => `<button type="button" data-drawer-drill="${escapeHtml(c.title)}" data-drawer-drill-id="${escapeHtml(c.id)}" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 text-xs font-medium transition">${escapeHtml(c.title)}</button>`).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
    } else if (cur.loading) {
      aiInner = `
        <div class="py-10 text-center space-y-3">
          <div class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 animate-pulse">
            <i data-lucide="sparkles" stroke-width="1.75" class="w-4 h-4"></i>
          </div>
          <div class="text-sm font-semibold text-slate-800">AI 正在用零基础大白话拆解「${escapeHtml(cur.term)}」…</div>
          <div class="text-xs text-slate-500">同时找出学懂它之前可能需要补的前置概念</div>
          <div class="pt-1">
            <button type="button" data-switch-drawer-tab="web" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium">
              <i data-lucide="globe" stroke-width="1.7" class="w-3.5 h-3.5"></i><span>先看同页网页搜索</span>
            </button>
          </div>
        </div>
      `;
    } else if (card) {
      const prereqPills = (card.prereqs || []).map(p => {
        const found = findConceptByIdOrTerm(p, card.courseId);
        const label = found ? found.title : p;
        const pid = found ? found.id : '';
        return `<button type="button" data-drawer-drill="${escapeHtml(label)}" data-drawer-drill-id="${escapeHtml(pid)}" class="uq-prereq-pill"><i data-lucide="${found ? 'book-open' : 'search'}" stroke-width="1.7" class="w-3 h-3"></i><span>${escapeHtml(label)}</span></button>`;
      }).join('');

      aiInner = `
        <div class="space-y-3.5 fade-in">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full ${card.priority === 'foundation' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}">
              <i data-lucide="${card.priority === 'foundation' ? 'layers' : 'flame'}" stroke-width="1.7" class="w-3 h-3"></i><span>${card.priority === 'foundation' ? '基础前置' : '高频必考'}</span>
            </span>
            <span class="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${escapeHtml(getConceptCourseName(card.courseId))}</span>
            <span class="text-[11px] text-slate-400 truncate">${escapeHtml(card.chapter)}</span>
          </div>

          <h3 class="text-lg font-bold text-slate-900 leading-snug">${escapeHtml(card.title)}</h3>

          ${prereqPills ? `
            <div class="uq-box-formal space-y-1.5">
              <div class="text-[11px] font-semibold text-slate-500">前置 / 关联概念（点一下原地继续往下查）：</div>
              <div class="flex flex-wrap gap-1.5">${prereqPills}</div>
            </div>
          ` : ''}

          ${card.eli5 ? `
            <div class="uq-box-eli5 space-y-1">
              <div class="text-xs font-bold text-indigo-700 flex items-center gap-1.5"><i data-lucide="lightbulb" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>零基础大白话</span></div>
              <div class="rich-content text-sm text-slate-800 leading-relaxed">${renderConceptRichText(card.eli5, false)}</div>
            </div>
          ` : ''}

          ${card.formal_def ? `
            <div class="uq-box-formal space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"><i data-lucide="book-open" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>课本原话 / 标准定义</span></span>
                <span class="text-[10px] text-slate-400">可点关键词记忆</span>
              </div>
              <div class="rich-content text-sm text-slate-800 leading-relaxed">${renderConceptRichText(card.formal_def, conceptState.ui.clozeMode)}</div>
            </div>
          ` : ''}

          ${card.examples && card.examples.length ? `
            <div class="space-y-1.5">
              <div class="text-xs font-bold text-slate-700 flex items-center gap-1.5"><i data-lucide="list-checks" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>具体例子 / 清单</span></div>
              ${card.examples.map(ex => `
                <div class="uq-box-formal rich-content text-xs sm:text-sm text-slate-800 leading-relaxed font-mono whitespace-pre-wrap">${escapeHtml(ex)}</div>
              `).join('')}
            </div>
          ` : ''}

          ${card.comparisons && card.comparisons.length ? `
            <div class="space-y-1.5">
              <div class="text-xs font-bold text-slate-700 flex items-center gap-1.5"><i data-lucide="scale" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>易混概念对比</span></div>
              <div class="uq-compare-list">
                ${card.comparisons.map(cp => `
                  <div class="uq-compare-item">
                    <div class="uq-compare-term">${renderRichText(cp.left)}</div>
                    <div class="rich-content text-slate-700">${renderRichText(cp.right)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${card.exam_tips ? `
            <div class="uq-box-tips space-y-1">
              <div class="text-xs font-bold text-amber-800 flex items-center gap-1.5"><i data-lucide="target" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>考试怎么考 / 秒杀口诀</span></div>
              <div class="rich-content text-xs sm:text-sm text-slate-800 leading-relaxed">${renderRichText(card.exam_tips)}</div>
            </div>
          ` : ''}


        </div>
      `;
    } else {
      aiInner = `
        <div class="py-4 space-y-4">
          <div class="uq-box-formal space-y-2.5">
            <div class="text-sm font-bold text-slate-900">本地概念库暂未收录「${escapeHtml(cur.term)}」</div>
            ${cur.error ? `<div class="text-xs text-rose-600 font-medium leading-relaxed">${escapeHtml(cur.error)}</div>` : ''}
            <div class="flex flex-wrap gap-2 pt-1">
              <button type="button" id="btn-drawer-ai-go" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
                <i data-lucide="sparkles" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>让 AI 用大白话讲透</span>
              </button>
              <button type="button" data-switch-drawer-tab="web" class="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5">
                <i data-lucide="globe" stroke-width="1.7" class="w-3.5 h-3.5"></i><span>同页网页搜索</span>
              </button>
              ${!(typeof hasAiConfig === 'function' && hasAiConfig()) ? `<button type="button" id="btn-drawer-open-aicfg" class="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700">配置 AI 密钥</button>` : ''}
            </div>
          </div>
        </div>
      `;
    }
    const footerBarHtml = (card && !cur.loading) ? `
      <div class="uq-drawer-footer-bar">
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" data-drawer-mastery="unfamiliar" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition ${mastery.level === 'unfamiliar' ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-600 border-slate-200'}">没懂</button>
          <button type="button" data-drawer-mastery="familiar" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition ${mastery.level === 'familiar' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-slate-600 border-slate-200'}">眼熟</button>
          <button type="button" data-drawer-mastery="mastered" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition ${mastery.level === 'mastered' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-200'}">吃透</button>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" id="btn-drawer-save-vocab" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border whitespace-nowrap transition ${isSavedInVocab ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'}">
            <i data-lucide="${isSavedInVocab ? 'check' : 'bookmark'}" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>${isSavedInVocab ? '已收藏' : '生词本'}</span>
          </button>
          <button type="button" id="btn-drawer-ai-regen" title="让 AI 重新讲一遍" class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 whitespace-nowrap">
            <i data-lucide="sparkles" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>重讲</span>
          </button>
        </div>
      </div>
    ` : '';
    contentHtml = `<div class="uq-drawer-scroll space-y-3">${aiInner}</div>${footerBarHtml}`;
  }

  const curVh = Math.max(32, Math.min(90, Number(conceptState.ui.drawerHeightVh) || 52));
  const isExpandedSheet = curVh >= 72;
  root.className = 'uq-drawer-backdrop';
  root.innerHTML = `
    <div class="uq-drawer-panel" id="uq-drawer-panel" style="height:${curVh}dvh" role="dialog" aria-label="概念速查抽屉">
      <div class="uq-drawer-drag-bar" id="uq-drawer-drag-bar" title="上下拖动调节高度">
        <div class="uq-drawer-handle"></div>
      </div>
      <div class="uq-drawer-header space-y-2">
        <div class="uq-drawer-title-row flex items-center justify-between gap-2" id="uq-drawer-title-row">
          <div class="flex items-center gap-2 min-w-0">
            ${stack.length > 1 ? `<button type="button" id="btn-drawer-back" class="uq-icon-square-btn" title="返回上一层"><i data-lucide="arrow-left" stroke-width="1.75" class="w-4 h-4"></i></button>` : ''}
            <span class="font-bold text-sm text-slate-900 inline-flex items-center gap-1.5 truncate"><i data-lucide="book-open" stroke-width="1.75" class="w-4 h-4 text-indigo-600 shrink-0"></i><span>概念速查</span></span>
            <span class="text-[10px] text-slate-400">可上下拖动</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" id="btn-drawer-toggle-height" class="uq-icon-square-btn uq-drawer-expand-btn" title="${isExpandedSheet ? '恢复半屏对照题目' : '展开全屏浏览'}">
              <i data-lucide="${isExpandedSheet ? 'chevrons-down' : 'chevrons-up'}" stroke-width="1.75" class="w-4 h-4"></i>
            </button>
            <button type="button" id="btn-drawer-close" class="uq-icon-square-btn" title="关闭 (Esc)"><i data-lucide="x" stroke-width="1.75" class="w-4 h-4"></i></button>
          </div>
        </div>

        ${breadcrumbHtml}

        <form id="form-drawer-search" class="flex items-center gap-1.5">
          <input type="text" id="input-drawer-term" value="${escapeHtml(searchTerm)}" placeholder="输入任意不懂的概念，回车优先 AI 讲透…" class="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 text-xs sm:text-sm outline-none" />
          <button type="submit" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0">查词</button>
        </form>

        <div class="uq-segmented" role="tablist">
          <button type="button" role="tab" aria-selected="${activeTab === 'ai'}" data-switch-drawer-tab="ai" class="uq-segmented-btn ${activeTab === 'ai' ? 'active' : ''}">
            <i data-lucide="sparkles" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>AI 概念精讲</span>
          </button>
          <button type="button" role="tab" aria-selected="${activeTab === 'web'}" data-switch-drawer-tab="web" class="uq-segmented-btn ${activeTab === 'web' ? 'active' : ''}">
            <i data-lucide="globe" stroke-width="1.7" class="w-3.5 h-3.5"></i><span>同页网页搜索</span>
          </button>
        </div>
      </div>

      ${contentHtml}
    </div>
  `;

  // 绑定抽屉事件（含 iOS 防底层滚动穿透拦截）
  root.onclick = (e) => {
    if (e.target === root) closeConceptDrawer();
  };
  root.ontouchmove = (e) => {
    const insideScroll = e.target && e.target.closest && e.target.closest('.uq-drawer-scroll, .uq-web-frame-wrap');
    if (!insideScroll) {
      e.preventDefault();
    }
  };
  document.getElementById('btn-drawer-close')?.addEventListener('click', closeConceptDrawer);
  document.getElementById('btn-drawer-toggle-height')?.addEventListener('click', () => {
    const nextVh = (conceptState.ui.drawerHeightVh || 52) >= 72 ? 52 : 88;
    conceptState.ui.drawerHeightVh = nextVh;
    const pnl = document.getElementById('uq-drawer-panel');
    if (pnl) pnl.style.height = nextVh + 'dvh';
    renderConceptDrawer();
  });

  // 上下拖拽调节抽屉高度（支持手机触摸 + 鼠标拖动，向下拖到底自动关闭）
  const panelEl = document.getElementById('uq-drawer-panel');
  const dragTargets = [
    document.getElementById('uq-drawer-drag-bar'),
    document.getElementById('uq-drawer-title-row')
  ].filter(Boolean);
  if (panelEl && dragTargets.length && window.innerWidth < 1024) {
    let dragging = false;
    let startY = 0;
    let startH = 0;
    let lastY = 0;
    let lastTime = 0;
    let velocity = 0;

    const onDragStart = (clientY, target) => {
      if (target && target.closest && target.closest('button, input, a')) return;
      dragging = true;
      startY = clientY;
      lastY = clientY;
      lastTime = Date.now();
      velocity = 0;
      startH = panelEl.getBoundingClientRect().height;
      panelEl.classList.add('is-dragging');
    };
    const onDragMove = (clientY, ev) => {
      if (!dragging) return;
      if (ev && ev.cancelable) ev.preventDefault();
      const now = Date.now();
      const dt = Math.max(1, now - lastTime);
      velocity = (clientY - lastY) / dt;
      lastY = clientY;
      lastTime = now;
      const vhPx = window.innerHeight || 800;
      const deltaY = startY - clientY;
      const nextPx = Math.max(120, Math.min(vhPx * 0.92, startH + deltaY));
      panelEl.style.height = ((nextPx / vhPx) * 100).toFixed(2) + 'dvh';
    };
    const onDragEnd = () => {
      if (!dragging) return;
      dragging = false;
      panelEl.classList.remove('is-dragging');
      const vhPx = window.innerHeight || 800;
      const curPx = panelEl.getBoundingClientRect().height;
      const endVh = (curPx / vhPx) * 100;
      if (endVh < 24 || (velocity > 0.65 && endVh < 52)) {
        conceptState.ui.drawerHeightVh = 52;
        closeConceptDrawer();
        return;
      }
      const clampedVh = Math.round(Math.max(32, Math.min(90, endVh)));
      conceptState.ui.drawerHeightVh = clampedVh;
      panelEl.style.height = clampedVh + 'dvh';
      const expandBtn = document.getElementById('btn-drawer-toggle-height');
      if (expandBtn) {
        const exp = clampedVh >= 72;
        expandBtn.title = exp ? '恢复半屏对照题目' : '展开全屏浏览';
        expandBtn.innerHTML = `<i data-lucide="${exp ? 'chevrons-down' : 'chevrons-up'}" stroke-width="1.75" class="w-4 h-4"></i>`;
        if (window.lucide) lucide.createIcons();
      }
    };

    dragTargets.forEach(el => {
      el.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length === 1) onDragStart(e.touches[0].clientY, e.target);
      }, { passive: true });
      el.addEventListener('mousedown', (e) => {
        if (e.button === 0) onDragStart(e.clientY, e.target);
      });
    });
    const onTouchMoveWin = (e) => {
      if (dragging && e.touches && e.touches.length === 1) onDragMove(e.touches[0].clientY, e);
    };
    const onMouseMoveWin = (e) => {
      if (dragging) onDragMove(e.clientY, e);
    };
    const onEndWin = () => onDragEnd();
    if (window.__uqDrawerDragCleanup) window.__uqDrawerDragCleanup();
    window.addEventListener('touchmove', onTouchMoveWin, { passive: false });
    window.addEventListener('touchend', onEndWin);
    window.addEventListener('touchcancel', onEndWin);
    window.addEventListener('mousemove', onMouseMoveWin);
    window.addEventListener('mouseup', onEndWin);
    window.__uqDrawerDragCleanup = () => {
      window.removeEventListener('touchmove', onTouchMoveWin);
      window.removeEventListener('touchend', onEndWin);
      window.removeEventListener('touchcancel', onEndWin);
      window.removeEventListener('mousemove', onMouseMoveWin);
      window.removeEventListener('mouseup', onEndWin);
    };
  }
  document.getElementById('btn-drawer-back')?.addEventListener('click', () => {
    if (conceptState.ui.drawerStack.length > 1) {
      conceptState.ui.drawerStack.pop();
      renderConceptDrawer();
    }
  });

  root.querySelectorAll('[data-drawer-crumb]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.drawerCrumb);
      if (Number.isFinite(idx) && idx >= 0) {
        conceptState.ui.drawerStack = conceptState.ui.drawerStack.slice(0, idx + 1);
        renderConceptDrawer();
      }
    });
  });

  root.querySelectorAll('[data-switch-drawer-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.dataset.switchDrawerTab === 'web' ? 'web' : 'ai';
      const typed = (document.getElementById('input-drawer-term')?.value || '').trim();
      if (typed && (!cur || cur.term !== typed)) {
        openConceptDrawer({ term: typed, courseId: cur ? cur.courseId : getActivePracticeCourseId(), tab: targetTab });
        return;
      }
      conceptState.ui.drawerTab = targetTab;
      renderConceptDrawer();
    });
  });

  root.querySelectorAll('[data-web-engine]').forEach(btn => {
    btn.addEventListener('click', () => {
      const eng = btn.dataset.webEngine || 'baike';
      conceptState.ui.webEngine = eng;
      try { localStorage.setItem('uniquiz_web_engine_v2', eng); } catch (_) {}
      renderConceptDrawer();
    });
  });

  document.getElementById('form-drawer-search')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (document.getElementById('input-drawer-term')?.value || '').trim();
    if (!val) return;
    // 回车永远优先走 AI 概念精讲
    openConceptDrawer({ term: val, courseId: cur ? cur.courseId : getActivePracticeCourseId(), tab: 'ai' });
  });

  root.querySelectorAll('[data-drawer-drill]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextTerm = btn.dataset.drawerDrill || '';
      const nextId = btn.dataset.drawerDrillId || null;
      openConceptDrawer({
        term: nextTerm,
        conceptId: nextId || null,
        courseId: card ? card.courseId : (cur ? cur.courseId : null),
        context: card ? `${card.title}：${card.eli5 || card.formal_def}` : '',
        tab: 'ai'
      });
    });
  });

  root.querySelectorAll('[data-drawer-mastery]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (!card) return;
      setConceptMastery(card.id, btn.dataset.drawerMastery);
      renderConceptDrawer();
      if (state.activeView === 'concepts' && typeof render === 'function') render();
    });
  });

  document.getElementById('btn-drawer-save-vocab')?.addEventListener('click', () => {
    if (!card) return;
    saveCardToPersonalVocab(card);
    renderConceptDrawer();
    if (state.activeView === 'concepts' && typeof render === 'function') render();
  });

  document.getElementById('btn-drawer-ai-go')?.addEventListener('click', () => {
    if (curIdx >= 0) triggerAiConceptLookup(curIdx);
  });

  document.getElementById('btn-drawer-ai-regen')?.addEventListener('click', () => {
    if (curIdx >= 0) triggerAiConceptLookup(curIdx);
  });

  document.getElementById('btn-drawer-open-aicfg')?.addEventListener('click', () => {
    if (typeof openAiConfigModal === 'function') {
      openAiConfigModal(() => {
        if (curIdx >= 0) triggerAiConceptLookup(curIdx);
      });
    }
  });

  if (window.lucide) window.lucide.createIcons({ nodes: [root] });
  if (typeof renderMathIn === 'function') renderMathIn(root);
}

// ==================== 视图 5：沉浸式概念书架（书架 -> 书内目录 -> 单卡专注精读） ====================
function getConceptsForBook(bookId) {
  if (bookId === '__vocab__') return [...(conceptState.userCards || [])];
  return getAllConceptsList(bookId);
}

function getBookReaderQueue() {
  const ui = conceptState.ui;
  if (!ui.courseId || !ui.selectedChapter) return [];
  let list = getConceptsForBook(ui.courseId);
  if (ui.selectedChapter !== '__all__') {
    list = list.filter(c => (c.chapter || '核心基础概念') === ui.selectedChapter);
  }
  if (ui.readerOnlyUnmastered) {
    const unm = list.filter(c => getConceptMastery(c.id).level !== 'mastered');
    if (unm.length) list = unm;
  }
  return list;
}

function openConceptBook(bookId) {
  if (!conceptState.ui.courseId) pushConceptHistoryLayer('book');
  conceptState.ui.courseId = bookId;
  conceptState.ui.selectedChapter = null;
  conceptState.ui.readerIndex = 0;
  conceptState.ui.readerOnlyUnmastered = false;
  render();
  if (typeof setAppScrollTop === 'function') setAppScrollTop(0, false); else window.scrollTo({ top: 0, behavior: 'instant' });
}

function openConceptReader(bookId, chapterName, startIndex = 0, onlyUnmastered = false) {
  if (!conceptState.ui.selectedChapter) pushConceptHistoryLayer('reader');
  conceptState.ui.courseId = bookId;
  conceptState.ui.selectedChapter = chapterName;
  conceptState.ui.readerOnlyUnmastered = Boolean(onlyUnmastered);
  conceptState.ui.readerIndex = Math.max(0, Number(startIndex) || 0);
  render();
  if (typeof setAppScrollTop === 'function') setAppScrollTop(0, false); else window.scrollTo({ top: 0, behavior: 'instant' });
}

function openConceptManageModal() {
  const isBookView = Boolean(conceptState.ui.courseId && conceptState.ui.courseId !== '__vocab__');
  const bookTitle = isBookView ? getConceptCourseName(conceptState.ui.courseId) : '全科概念库';
  openModal(`
    <div class="p-5 space-y-4">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h3 class="font-bold text-slate-900 text-base">概念库管理</h3>
          <p class="text-xs text-slate-500 mt-0.5">${escapeHtml(bookTitle)} · 云端同步免改代码</p>
        </div>
        <button type="button" id="modal-close-x" class="uq-icon-square-btn"><i data-lucide="x" stroke-width="1.75" class="w-4 h-4"></i></button>
      </div>
      <div class="space-y-2.5">
        <button type="button" id="act-concept-import" class="uq-action-row">
          <span class="uq-action-row-icon"><i data-lucide="upload" stroke-width="1.75" class="w-4 h-4"></i></span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-bold text-slate-900">导入 / 按章追加 JSON</span>
            <span class="block text-xs text-slate-500 mt-0.5">按章节分批导入概念包，自动同步四端设备</span>
          </span>
          <i data-lucide="chevron-right" stroke-width="1.75" class="w-4 h-4 text-slate-400 shrink-0"></i>
        </button>
        <button type="button" id="act-concept-extract" class="uq-action-row">
          <span class="uq-action-row-icon"><i data-lucide="wand-2" stroke-width="1.75" class="w-4 h-4"></i></span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-bold text-slate-900">从题库一键提取必考概念</span>
            <span class="block text-xs text-slate-500 mt-0.5">AI 扫描已有题目与解析，自动提炼高频考点卡片</span>
          </span>
          <i data-lucide="chevron-right" stroke-width="1.75" class="w-4 h-4 text-slate-400 shrink-0"></i>
        </button>
        <button type="button" id="act-concept-prompt" class="uq-action-row">
          <span class="uq-action-row-icon"><i data-lucide="sliders-horizontal" stroke-width="1.75" class="w-4 h-4"></i></span>
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-bold text-slate-900">自定义 AI 讲解风格</span>
            <span class="block text-xs text-slate-500 mt-0.5">定制大白话程度或大题采分模板，实时生效</span>
          </span>
          <i data-lucide="chevron-right" stroke-width="1.75" class="w-4 h-4 text-slate-400 shrink-0"></i>
        </button>
      </div>
    </div>
  `);

  document.getElementById('modal-close-x')?.addEventListener('click', closeModal);
  document.getElementById('act-concept-import')?.addEventListener('click', () => { closeModal(); openConceptImportModal(); });
  document.getElementById('act-concept-extract')?.addEventListener('click', () => { closeModal(); openConceptExtractModal(); });
  document.getElementById('act-concept-prompt')?.addEventListener('click', () => { closeModal(); openCustomPromptModal(); });
}

function renderConceptsShelfView() {
  const ui = conceptState.ui;
  const kw = (ui.search || '').trim().toLowerCase();

  if (kw) {
    const allList = getAllConceptsList('all');
    const hits = allList.filter(c => {
      const hay = [c.title, ...(c.aliases || []), c.chapter, c.eli5, c.formal_def, c.exam_tips].join(' ').toLowerCase();
      return hay.includes(kw);
    });
    return `
      <div class="space-y-4 fade-in">
        <div class="flex items-center gap-2">
          <input type="text" id="concept-search-input" value="${escapeHtml(ui.search)}" placeholder="搜索全科概念，或回车让 AI 讲透…" class="flex-1 px-4 py-2.5 rounded-2xl border border-slate-200 bg-white focus:border-indigo-500 text-sm outline-none shadow-sm" />
          <button type="button" id="btn-concept-clear-search" class="px-3.5 py-2.5 rounded-2xl bg-slate-100 text-xs font-semibold text-slate-600 shrink-0">取消</button>
        </div>
        <div class="flex items-center justify-between gap-2 px-1">
          <span class="text-xs text-slate-500">本地找到 ${hits.length} 条相关概念</span>
          <button type="button" id="btn-concept-search-ai-inline" class="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700">
            <i data-lucide="sparkles" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>直接让 AI / 网页查「${escapeHtml(ui.search)}」</span>
          </button>
        </div>
        <div class="space-y-2.5">
          ${hits.map(c => `
            <button type="button" data-shelf-hit-id="${escapeHtml(c.id)}" data-shelf-hit-term="${escapeHtml(c.title)}" data-shelf-hit-course="${escapeHtml(c.courseId)}" class="w-full text-left bg-white hover:bg-indigo-50/40 rounded-2xl border border-slate-200 p-4 shadow-sm transition space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold text-sm text-slate-900">${escapeHtml(c.title)}</span>
                <span class="text-[11px] text-slate-400 shrink-0">${escapeHtml(getConceptCourseName(c.courseId))}</span>
              </div>
              <div class="text-xs text-slate-600 line-clamp-2">${escapeHtml(c.eli5 || c.formal_def || '')}</div>
            </button>
          `).join('') || `
            <div class="bg-white rounded-2xl border border-dashed border-slate-300 py-10 px-4 text-center space-y-3">
              <div class="text-sm text-slate-500">书架里暂未收录「${escapeHtml(ui.search)}」</div>
              <button type="button" id="btn-concept-search-ai" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"><i data-lucide="sparkles" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>让 AI 用零基础大白话讲透</span></button>
            </div>
          `}
        </div>
      </div>
    `;
  }

  const courses = getAllConceptCourses();
  const catMap = new Map();
  courses.forEach(c => {
    const fullC = (typeof state !== 'undefined' && Array.isArray(state.courses)) ? state.courses.find(x => x.id === c.id) : null;
    const cat = (fullC && fullC.category) || '学科概念书';
    if (!catMap.has(cat)) catMap.set(cat, []);
    catMap.get(cat).push(c);
  });

  const shelfHtml = [...catMap.entries()].map(([cat, list]) => `
    <div class="space-y-2.5">
      <h3 class="text-xs font-bold tracking-wider text-slate-400 px-1">${escapeHtml(cat)}</h3>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${list.map(c => {
          const items = getAllConceptsList(c.id);
          const cnt = items.length;
          const chCnt = new Set(items.map(x => x.chapter).filter(Boolean)).size;
          const mastered = items.filter(x => getConceptMastery(x.id).level === 'mastered').length;
          const pct = cnt ? Math.round((mastered / cnt) * 100) : 0;
          return `
            <button type="button" data-open-book="${escapeHtml(c.id)}" class="uq-book-card">
              <div class="min-w-0 flex-1 space-y-1.5">
                <div class="font-bold text-sm text-slate-900 truncate">${escapeHtml(c.name)}</div>
                <div class="text-xs text-slate-500">
                  ${cnt > 0 ? `${cnt} 个概念 · ${chCnt} 个章节 · 已吃透 ${mastered}/${cnt}` : '暂未导入概念（点进可从题库一键提取）'}
                </div>
                ${cnt > 0 ? `<div class="uq-progress-track"><div class="uq-progress-fill" style="width:${pct}%"></div></div>` : ''}
              </div>
              <i data-lucide="chevron-right" stroke-width="1.75" class="w-4 h-4 uq-book-card-chevron"></i>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `).join('');

  const vocabCnt = (conceptState.userCards || []).length;
  const vocabMastered = (conceptState.userCards || []).filter(x => getConceptMastery(x.id).level === 'mastered').length;

  return `
    <div class="space-y-5 fade-in">
      <!-- 极简书架顶栏（管理功能移入弹窗，绝不遮挡顶部导航） -->
      <div class="flex items-center justify-between gap-2 px-1">
        <div class="min-w-0">
          <h2 class="font-bold text-lg text-slate-900">概念书架</h2>
          <p class="text-xs text-slate-500">选一本书进入沉浸学习，免受干扰</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" id="btn-concept-ai-ask" class="px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm">
            <i data-lucide="sparkles" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>查词</span>
          </button>
          <button type="button" id="btn-concept-manage-toggle" title="概念库管理" class="uq-icon-square-btn">
            <i data-lucide="more-horizontal" stroke-width="1.75" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <!-- 单行搜索框（支持回车直达 AI 概念精讲） -->
      <div>
        <input type="text" id="concept-search-input" value="${escapeHtml(ui.search)}" placeholder="搜概念或关键词，回车 AI 优先讲透…" class="w-full px-4 py-2.5 rounded-2xl border border-slate-200 bg-white focus:border-indigo-500 text-sm outline-none shadow-sm" />
      </div>

      <!-- 一本书一本书 -->
      <div class="space-y-5">
        ${shelfHtml}

        <!-- 专属生词本 -->
        <div class="space-y-2.5">
          <h3 class="text-xs font-bold tracking-wider text-slate-400 px-1">个人沉淀</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <button type="button" data-open-book="__vocab__" class="uq-book-card">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="font-bold text-sm text-slate-900">我的概念生词本</div>
                <div class="text-xs text-slate-500">${vocabCnt ? `共 ${vocabCnt} 个查过的生词 · 已吃透 ${vocabMastered}/${vocabCnt}` : '刷题时点查并收藏的生词会自动收进这里'}</div>
              </div>
              <i data-lucide="chevron-right" stroke-width="1.75" class="w-4 h-4 uq-book-card-chevron"></i>
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderConceptBookTocView() {
  const ui = conceptState.ui;
  const bookId = ui.courseId;
  const bookName = bookId === '__vocab__' ? '我的概念生词本' : getConceptCourseName(bookId);
  const items = getConceptsForBook(bookId);
  const masteredTotal = items.filter(c => getConceptMastery(c.id).level === 'mastered').length;
  const unmasteredTotal = items.length - masteredTotal;

  const chMap = new Map();
  items.forEach(c => {
    const ch = c.chapter || '核心基础概念';
    if (!chMap.has(ch)) chMap.set(ch, []);
    chMap.get(ch).push(c);
  });

  const chaptersHtml = [...chMap.entries()].map(([chName, list]) => {
    const mCnt = list.filter(x => getConceptMastery(x.id).level === 'mastered').length;
    const pct = list.length ? Math.round((mCnt / list.length) * 100) : 0;
    return `
      <button type="button" data-enter-chapter="${escapeHtml(chName)}" class="uq-book-card">
        <div class="min-w-0 flex-1 space-y-1.5">
          <div class="font-bold text-sm text-slate-900">${escapeHtml(chName)}</div>
          <div class="text-xs text-slate-500">${list.length} 个概念 · 已吃透 ${mCnt}/${list.length}</div>
          <div class="uq-progress-track"><div class="uq-progress-fill-emerald" style="width:${pct}%"></div></div>
        </div>
        <i data-lucide="chevron-right" stroke-width="1.75" class="w-4 h-4 uq-book-card-chevron"></i>
      </button>
    `;
  }).join('');

  return `
    <div class="space-y-4 fade-in max-w-3xl mx-auto">
      <!-- 极简书内顶栏 -->
      <div class="flex items-center justify-between gap-2">
        <button type="button" id="btn-back-to-shelf" class="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1">
          <i data-lucide="arrow-left" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>书架</span>
        </button>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" id="btn-concept-ai-ask" class="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold inline-flex items-center gap-1">
            <i data-lucide="sparkles" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>查词</span>
          </button>
          ${bookId !== '__vocab__' ? `
            <button type="button" id="btn-concept-manage-toggle" title="管理本书概念" class="uq-icon-square-btn">
              <i data-lucide="more-horizontal" stroke-width="1.75" class="w-4 h-4"></i>
            </button>
          ` : ''}
        </div>
      </div>

      <!-- 书籍封面头卡 -->
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3.5">
        <div class="space-y-1">
          <h2 class="font-bold text-lg text-slate-900">${escapeHtml(bookName)}</h2>
          <p class="text-xs text-slate-500">共 ${items.length} 个核心概念 · 已吃透 ${masteredTotal} 个</p>
        </div>
        ${items.length ? `
          <div class="flex flex-wrap gap-2">
            <button type="button" id="btn-start-immersive-all" class="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition inline-flex items-center justify-center gap-1.5">
              <i data-lucide="play" stroke-width="1.75" class="w-4 h-4"></i><span>开始沉浸学习</span>
            </button>
            ${unmasteredTotal > 0 && unmasteredTotal < items.length ? `
              <button type="button" id="btn-start-immersive-unm" class="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition">
                只看未吃透 (${unmasteredTotal})
              </button>
            ` : ''}
          </div>
        ` : `
          <div class="pt-1 flex flex-wrap gap-2">
            ${bookId !== '__vocab__' ? `
              <button type="button" id="btn-empty-extract" class="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5">
                <i data-lucide="wand-2" stroke-width="1.75" class="w-4 h-4"></i><span>从本课题库一键提取概念</span>
              </button>
              <button type="button" id="btn-empty-import" class="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">导入 JSON</button>
            ` : `<div class="text-xs text-slate-500">在刷题或阅读时点查任意词并点「存入生词本」，就会自动汇集到这里。</div>`}
          </div>
        `}
      </div>

      <!-- 干净章节目录 -->
      ${items.length ? `
        <div class="space-y-2.5">
          <div class="text-xs font-bold text-slate-400 px-1">按章节进入沉浸精读</div>
          ${chaptersHtml}
        </div>
      ` : ''}
    </div>
  `;
}

function renderConceptImmersiveReaderView() {
  const ui = conceptState.ui;
  const queue = getBookReaderQueue();
  if (!queue.length) {
    ui.selectedChapter = null;
    return renderConceptBookTocView();
  }
  if (ui.readerIndex >= queue.length) ui.readerIndex = queue.length - 1;
  if (ui.readerIndex < 0) ui.readerIndex = 0;

  const c = queue[ui.readerIndex];
  const m = getConceptMastery(c.id);
  const progressPct = Math.round(((ui.readerIndex + 1) / queue.length) * 100);
  const chapterTitle = ui.selectedChapter === '__all__' ? c.chapter : ui.selectedChapter;

  const prereqHtml = (c.prereqs || []).length ? `
    <div class="flex flex-wrap items-center gap-1.5 pt-1">
      <span class="text-xs text-slate-400">前置知识：</span>
      ${c.prereqs.map(p => {
        const f = findConceptByIdOrTerm(p, c.courseId);
        const lbl = f ? f.title : p;
        return `<button type="button" data-concept-open-term="${escapeHtml(lbl)}" data-concept-open-id="${escapeHtml(f ? f.id : '')}" data-concept-course="${escapeHtml(c.courseId)}" class="uq-prereq-pill">${escapeHtml(lbl)}</button>`;
      }).join('')}
    </div>
  ` : '';

  const eli5Block = c.eli5 ? `
    <div class="uq-box-eli5 space-y-1.5">
      <div class="text-xs font-bold text-indigo-700 flex items-center gap-1.5"><i data-lucide="lightbulb" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>零基础大白话</span></div>
      <div class="rich-content uq-reader-body text-slate-800">${renderConceptRichText(c.eli5, false)}</div>
    </div>
  ` : '';

  const formalBlock = c.formal_def ? `
    <div class="uq-box-formal space-y-1.5">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"><i data-lucide="book-open" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>课本原话 / 标准定义</span></span>
        ${ui.clozeMode ? `<span class="text-[11px] text-indigo-600 font-medium">点遮罩揭晓关键词</span>` : ''}
      </div>
      <div class="rich-content uq-reader-body text-slate-800">${renderConceptRichText(c.formal_def, ui.clozeMode)}</div>
    </div>
  ` : '';

  return `
    <div class="space-y-4 fade-in max-w-3xl mx-auto">
      <!-- 顶部纯净专注栏 -->
      <div class="flex items-center justify-between gap-2">
        <button type="button" id="btn-reader-back-toc" class="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0">
          <i data-lucide="arrow-left" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>目录</span>
        </button>
        <div class="flex items-center justify-center gap-1 min-w-0 px-1 text-xs font-semibold text-slate-500"><span class="truncate">${escapeHtml(chapterTitle || '')}</span><span class="shrink-0">· ${ui.readerIndex + 1}/${queue.length}</span></div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" id="btn-reader-toggle-mode" class="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 whitespace-nowrap">${ui.mode === 'eli5' ? '白话优先' : '原话优先'}</button>
          <button type="button" id="btn-reader-toggle-cloze" class="px-2.5 py-1.5 rounded-xl border text-xs font-semibold whitespace-nowrap transition ${ui.clozeMode ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200 text-slate-700'}">挖空</button>
        </div>
      </div>

      <!-- 极细阅读进度条 -->
      <div class="uq-progress-track">
        <div class="uq-progress-fill" style="width:${progressPct}%"></div>
      </div>

      <!-- 沉浸精读主卡 -->
      <div class="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${c.priority === 'foundation' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}">
              <i data-lucide="${c.priority === 'foundation' ? 'layers' : 'flame'}" stroke-width="1.7" class="w-3 h-3"></i><span>${c.priority === 'foundation' ? '基础前置' : '高频必考'}</span>
            </span>
            ${m.level === 'mastered' ? `<span class="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800"><i data-lucide="check" stroke-width="2" class="w-3 h-3"></i><span>已吃透</span></span>` : ''}
          </div>
          <h2 class="uq-reader-title text-slate-900">${escapeHtml(c.title)}</h2>
          ${prereqHtml}
        </div>

        ${ui.mode === 'eli5' ? `${eli5Block}${formalBlock}` : `${formalBlock}${eli5Block}`}

        ${c.examples && c.examples.length ? `
          <div class="space-y-2">
            <div class="text-xs font-bold text-slate-700 flex items-center gap-1.5"><i data-lucide="list-checks" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>具体例子 / 清单</span></div>
            ${c.examples.map(ex => `
              <div class="uq-box-formal text-xs sm:text-sm text-slate-800 leading-relaxed font-mono whitespace-pre-wrap">${escapeHtml(ex)}</div>
            `).join('')}
          </div>
        ` : ''}

        ${c.comparisons && c.comparisons.length ? `
          <div class="space-y-2">
            <div class="text-xs font-bold text-slate-700 flex items-center gap-1.5"><i data-lucide="scale" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>易混概念对比</span></div>
            <div class="uq-compare-list">
              ${c.comparisons.map(cp => `
                <div class="uq-compare-item">
                  <div class="uq-compare-term">${renderRichText(cp.left)}</div>
                  <div class="rich-content text-slate-700">${renderRichText(cp.right)}</div>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${c.exam_tips ? `
          <div class="uq-box-tips space-y-1">
            <div class="text-xs font-bold text-amber-800 flex items-center gap-1.5"><i data-lucide="target" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>考点与秒杀口诀</span></div>
            <div class="rich-content text-sm text-slate-800 leading-relaxed">${renderRichText(c.exam_tips)}</div>
          </div>
        ` : ''}

        <!-- 卡片底部自评与联动 -->
        <div class="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex items-center gap-1.5">
            <button type="button" data-reader-mastery="unfamiliar" class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${m.level === 'unfamiliar' ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-600 border-slate-200'}">没懂</button>
            <button type="button" data-reader-mastery="familiar" class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${m.level === 'familiar' ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-50 text-slate-600 border-slate-200'}">眼熟</button>
            <button type="button" data-reader-mastery="mastered" class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${m.level === 'mastered' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 text-slate-600 border-slate-200'}">吃透</button>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" data-concept-open-term="${escapeHtml(c.title)}" data-concept-open-id="${escapeHtml(c.id)}" data-concept-course="${escapeHtml(c.courseId)}" class="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition"><i data-lucide="sparkles" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>AI / 网页查</span></button>
            <button type="button" data-concept-practice="${escapeHtml(c.id)}" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition">刷相关题 →</button>
          </div>
        </div>
      </div>

      <!-- 底部翻页栏 -->
      <div class="flex items-center justify-between gap-3 pt-1">
        <button type="button" id="btn-reader-prev" ${ui.readerIndex <= 0 ? 'disabled' : ''} class="px-5 py-3 rounded-2xl bg-white border border-slate-200 disabled:opacity-40 text-sm font-semibold text-slate-700 shadow-sm transition shrink-0">← 上一个</button>
        <button type="button" id="btn-reader-next" ${ui.readerIndex >= queue.length - 1 ? 'disabled' : ''} class="uq-reader-next-btn rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-sm font-semibold text-white shadow-sm transition">
          ${ui.readerIndex >= queue.length - 1 ? '本章已学完' : '下一个概念 →'}
        </button>
      </div>
    </div>
  `;
}

function renderConceptsView() {
  const ui = conceptState.ui;
  if (!ui.courseId) return renderConceptsShelfView();
  if (!ui.selectedChapter) return renderConceptBookTocView();
  return renderConceptImmersiveReaderView();
}

function bindConceptsEvents() {
  const ui = conceptState.ui;

  const searchInput = document.getElementById('concept-search-input');
  let searchTimer = null;
  searchInput?.addEventListener('input', (e) => {
    ui.search = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const pos = searchInput.selectionStart;
      render();
      const el = document.getElementById('concept-search-input');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
    }, 180);
  });
  searchInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const kw = (searchInput.value || '').trim();
      if (kw) openConceptDrawer({ term: kw, resetStack: true, tab: 'ai' });
    }
  });

  document.getElementById('btn-concept-clear-search')?.addEventListener('click', () => { ui.search = ''; render(); });
  document.getElementById('btn-concept-search-ai')?.addEventListener('click', () => {
    openConceptDrawer({ term: ui.search, resetStack: true, tab: 'ai' });
  });
  document.getElementById('btn-concept-search-ai-inline')?.addEventListener('click', () => {
    openConceptDrawer({ term: ui.search, resetStack: true, tab: 'ai' });
  });
  document.querySelectorAll('[data-shelf-hit-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      openConceptDrawer({
        term: btn.dataset.shelfHitTerm,
        conceptId: btn.dataset.shelfHitId,
        courseId: btn.dataset.shelfHitCourse,
        resetStack: true,
        tab: 'ai'
      });
    });
  });

  document.getElementById('btn-concept-ai-ask')?.addEventListener('click', () => {
    openConceptDrawer({ term: '', courseId: ui.courseId && ui.courseId !== '__vocab__' ? ui.courseId : null, resetStack: true, tab: 'ai' });
    setTimeout(() => document.getElementById('input-drawer-term')?.focus(), 60);
  });

  document.getElementById('btn-concept-manage-toggle')?.addEventListener('click', openConceptManageModal);
  document.getElementById('btn-empty-extract')?.addEventListener('click', openConceptExtractModal);
  document.getElementById('btn-empty-import')?.addEventListener('click', openConceptImportModal);

  document.querySelectorAll('[data-open-book]').forEach(btn => {
    btn.addEventListener('click', () => openConceptBook(btn.dataset.openBook));
  });

  document.getElementById('btn-back-to-shelf')?.addEventListener('click', () => {
    ui.courseId = null;
    ui.selectedChapter = null;
    render();
  });
  document.getElementById('btn-start-immersive-all')?.addEventListener('click', () => openConceptReader(ui.courseId, '__all__', 0, false));
  document.getElementById('btn-start-immersive-unm')?.addEventListener('click', () => openConceptReader(ui.courseId, '__all__', 0, true));
  document.querySelectorAll('[data-enter-chapter]').forEach(btn => {
    btn.addEventListener('click', () => openConceptReader(ui.courseId, btn.dataset.enterChapter, 0, false));
  });

  document.getElementById('btn-reader-back-toc')?.addEventListener('click', () => {
    ui.selectedChapter = null;
    render();
  });
  document.getElementById('btn-reader-toggle-mode')?.addEventListener('click', () => {
    ui.mode = ui.mode === 'eli5' ? 'formal' : 'eli5';
    render();
  });
  document.getElementById('btn-reader-toggle-cloze')?.addEventListener('click', () => {
    ui.clozeMode = !ui.clozeMode;
    render();
  });
  document.getElementById('btn-reader-prev')?.addEventListener('click', () => {
    if (ui.readerIndex > 0) { ui.readerIndex--; render(); if (typeof setAppScrollTop === 'function') setAppScrollTop(0, false); else window.scrollTo({ top: 0, behavior: 'instant' }); }
  });
  document.getElementById('btn-reader-next')?.addEventListener('click', () => {
    const q = getBookReaderQueue();
    if (ui.readerIndex < q.length - 1) { ui.readerIndex++; render(); if (typeof setAppScrollTop === 'function') setAppScrollTop(0, false); else window.scrollTo({ top: 0, behavior: 'instant' }); }
  });

  document.querySelectorAll('[data-reader-mastery]').forEach(btn => {
    btn.addEventListener('click', () => {
      const q = getBookReaderQueue();
      const cur = q[ui.readerIndex];
      if (!cur) return;
      const lvl = btn.dataset.readerMastery;
      setConceptMastery(cur.id, lvl);
      render();
    });
  });

  document.querySelectorAll('[data-concept-open-term]').forEach(btn => {
    btn.addEventListener('click', () => {
      openConceptDrawer({
        term: btn.dataset.conceptOpenTerm,
        conceptId: btn.dataset.conceptOpenId || null,
        courseId: btn.dataset.conceptCourse || null,
        resetStack: true,
        tab: 'ai'
      });
    });
  });

  document.querySelectorAll('[data-concept-practice]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = findConceptByIdOrTerm(btn.dataset.conceptPractice);
      if (!c) return;
      const kws = [c.title, ...(c.aliases || [])].map(s => s.toLowerCase()).filter(s => s.length >= 2);
      const eqIds = resolveEquivalentCourseIds(c.courseId);
      const matchedQs = (state.questions || []).filter(q => {
        if (eqIds && !eqIds.has(q.courseId)) {
          const qEq = resolveEquivalentCourseIds(q.courseId);
          if (!qEq || !qEq.has(c.courseId)) return false;
        }
        const hay = `${q.stem} ${q.analysis || ''} ${(q.tags || []).join(' ')}`.toLowerCase();
        return kws.some(k => hay.includes(k));
      });
      if (!matchedQs.length) {
        if (typeof showToast === 'function') showToast(`当前题库暂无直接匹配「${c.title}」的题目`, 'info');
        return;
      }
      startSession(matchedQs.map(q => q.id), `概念专练：${c.title}`, false, `concept:${c.id}`, true);
    });
  });
}

// ==================== 弹窗 1：概念库 JSON 导入 / 按章增量追加（0 次改代码热更新） ====================
function openConceptImportModal() {
  const courses = getAllConceptCourses();
  openModal(`
    <div class="p-5 space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h3 class="font-bold text-slate-900 text-base flex items-center gap-2"><i data-lucide="upload" stroke-width="1.75" class="w-4 h-4 text-indigo-600"></i><span>导入 / 按章追加概念库 JSON</span></h3>
        <button type="button" id="modal-close-x" class="uq-icon-square-btn"><i data-lucide="x" stroke-width="1.75" class="w-4 h-4"></i></button>
      </div>
      <p class="text-xs text-slate-500 leading-relaxed">
        支持一次性导入整门课，或<strong>按章节分批追加导入</strong>（如学完马原第一章就导第一章，不覆盖已有章节）。导入后自动保存本机并同步云端 Supabase，<strong>四台设备免改代码立即生效</strong>。
      </p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
        <div>
          <label class="block font-semibold text-slate-700 mb-1">目标科目</label>
          <select id="imp-concept-course" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
            <option value="__auto__">自动识别 JSON 里的 courseId</option>
            ${courses.map(c => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}</option>`).join('')}
            <option value="__new__">+ 新建独立科目…</option>
          </select>
        </div>
        <div>
          <label class="block font-semibold text-slate-700 mb-1">导入模式</label>
          <select id="imp-concept-mode" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
            <option value="merge">按章增量追加 / 同 ID 更新（推荐）</option>
            <option value="replace">整科覆盖替换</option>
          </select>
        </div>
      </div>
      <div id="imp-new-course-box" class="hidden grid grid-cols-2 gap-2.5 text-xs">
        <input type="text" id="imp-new-cid" placeholder="科目英文ID，如 c_os" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
        <input type="text" id="imp-new-cname" placeholder="科目名称，如 操作系统" class="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50" />
      </div>
      <div class="space-y-1.5">
        <div class="flex items-center justify-between text-xs">
          <label class="font-semibold text-slate-700">粘贴 JSON 或上传 .json 文件</label>
          <label class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-semibold cursor-pointer hover:bg-indigo-100">
            选择文件
            <input type="file" id="imp-concept-file" accept=".json,application/json" class="hidden" />
          </label>
        </div>
        <textarea id="imp-concept-json" rows="7" placeholder='支持完整包 {"courseId":"c_cn","courseName":"计算机网络","concepts":[...]} 或直接粘贴概念数组 [...]' class="w-full p-3 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs outline-none"></textarea>
      </div>
      <div id="imp-concept-msg" class="text-xs text-rose-600 hidden"></div>
      <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
        <button type="button" id="imp-concept-cancel" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold">取消</button>
        <button type="button" id="imp-concept-submit" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">确认导入并同步云端</button>
      </div>
    </div>
  `);

  document.getElementById('modal-close-x')?.addEventListener('click', closeModal);
  document.getElementById('imp-concept-cancel')?.addEventListener('click', closeModal);
  document.getElementById('imp-concept-course')?.addEventListener('change', (e) => {
    document.getElementById('imp-new-course-box')?.classList.toggle('hidden', e.target.value !== '__new__');
  });
  document.getElementById('imp-concept-file')?.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const ta = document.getElementById('imp-concept-json');
      if (ta) ta.value = String(reader.result || '');
    };
    reader.readAsText(f, 'utf-8');
  });

  document.getElementById('imp-concept-submit')?.addEventListener('click', async () => {
    const msgEl = document.getElementById('imp-concept-msg');
    const showErr = (t) => { if (msgEl) { msgEl.textContent = t; msgEl.classList.remove('hidden'); } };
    const raw = (document.getElementById('imp-concept-json')?.value || '').trim();
    if (!raw) return showErr('请先粘贴 JSON 内容或选择 .json 文件');

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return showErr('JSON 格式有误：' + e.message);
    }

    const selCourse = document.getElementById('imp-concept-course')?.value || '__auto__';
    const mode = document.getElementById('imp-concept-mode')?.value || 'merge';
    let targetCid = '';
    let targetName = '';
    let arr = [];

    if (Array.isArray(parsed)) {
      arr = parsed;
    } else if (parsed && Array.isArray(parsed.concepts)) {
      arr = parsed.concepts;
      targetCid = parsed.courseId || parsed.course_id || '';
      targetName = parsed.courseName || parsed.course_name || '';
    } else {
      return showErr('JSON 必须是概念数组 [...] 或包含 concepts 数组的对象');
    }

    if (selCourse === '__new__') {
      targetCid = (document.getElementById('imp-new-cid')?.value || '').trim() || ('c_' + Date.now().toString(36));
      targetName = (document.getElementById('imp-new-cname')?.value || '').trim() || targetCid;
    } else if (selCourse !== '__auto__') {
      targetCid = selCourse;
      targetName = getConceptCourseName(selCourse);
    }

    if (!targetCid) {
      targetCid = (arr[0] && (arr[0].courseId || arr[0].course_id)) || 'c_general';
    }
    if (!targetName) targetName = getConceptCourseName(targetCid);

    const normalized = arr.map(item => normalizeConceptItem({ ...item, courseId: targetCid }, targetCid, false)).filter(Boolean);
    if (!normalized.length) return showErr('未解析出任何有效概念（请确保每条含 title 字段）');

    const existing = conceptState.banks[targetCid];
    let finalList = normalized;
    if (mode === 'merge' && existing && Array.isArray(existing.concepts)) {
      const byKey = new Map();
      existing.concepts.forEach(c => byKey.set(c.id, c));
      normalized.forEach(c => {
        const dupByTitle = [...byKey.values()].find(x => x.title.toLowerCase() === c.title.toLowerCase());
        if (dupByTitle) byKey.delete(dupByTitle.id);
        byKey.set(c.id, c);
      });
      finalList = [...byKey.values()];
    }

    conceptState.banks[targetCid] = {
      courseId: targetCid,
      courseName: targetName,
      version: ((existing && Number(existing.version)) || 0) + 1,
      updatedAt: Date.now(),
      concepts: finalList
    };

    const syncRes = await pushConceptBankToCloud(targetCid);
    closeModal();
    conceptState.ui.courseId = targetCid;
    render();
    if (typeof showToast === 'function') {
      showToast(
        syncRes.ok
          ? `已导入 ${normalized.length} 条概念到「${targetName}」并同步云端`
          : `已本地导入 ${normalized.length} 条概念（${syncRes.reason}）`,
        syncRes.ok ? 'success' : 'info'
      );
    }
  });
}

// ==================== 弹窗 2：从现有题库一键提取核心概念 ====================
function openConceptExtractModal() {
  const courses = (typeof state !== 'undefined' && Array.isArray(state.courses)) ? state.courses : [];
  if (!courses.length) {
    if (typeof showToast === 'function') showToast('请先在题库里添加至少一门课程', 'info');
    return;
  }
  openModal(`
    <div class="p-5 space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h3 class="font-bold text-slate-900 text-base flex items-center gap-2"><i data-lucide="wand-2" stroke-width="1.75" class="w-4 h-4 text-indigo-600"></i><span>从现有题库一键提取必考概念</span></h3>
        <button type="button" id="modal-close-x" class="uq-icon-square-btn"><i data-lucide="x" stroke-width="1.75" class="w-4 h-4"></i></button>
      </div>
      <p class="text-xs text-slate-500 leading-relaxed">
        自动扫描你已导入题库里的题干、标签和解析，提炼出本课最常考的 8～15 个核心概念及零基础前置概念，并直接追加到本课概念库中（0 手动整理）。
      </p>
      <div class="text-xs space-y-1.5">
        <label class="block font-semibold text-slate-700">选择要扫描的课程题库</label>
        <select id="ext-course-select" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
          ${courses.map(c => {
            const cnt = (state.questions || []).filter(q => q.courseId === c.id).length;
            return `<option value="${escapeHtml(c.id)}" ${conceptState.ui.courseId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}（${cnt} 题）</option>`;
          }).join('')}
        </select>
      </div>
      <div id="ext-status" class="text-xs text-indigo-700 hidden"></div>
      <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
        <button type="button" id="ext-cancel" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold">取消</button>
        <button type="button" id="ext-run" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"><i data-lucide="sparkles" stroke-width="1.75" class="w-3.5 h-3.5"></i><span>开始 AI 提取并导入</span></button>
      </div>
    </div>
  `);

  document.getElementById('modal-close-x')?.addEventListener('click', closeModal);
  document.getElementById('ext-cancel')?.addEventListener('click', closeModal);
  document.getElementById('ext-run')?.addEventListener('click', async () => {
    const cid = document.getElementById('ext-course-select')?.value;
    const statusEl = document.getElementById('ext-status');
    const runBtn = document.getElementById('ext-run');
    if (!cid) return;
    if (typeof hasAiConfig !== 'function' || !hasAiConfig()) {
      closeModal();
      if (typeof openAiConfigModal === 'function') openAiConfigModal();
      return;
    }

    const qs = (state.questions || []).filter(q => q.courseId === cid);
    if (!qs.length) {
      if (statusEl) { statusEl.textContent = '该课程暂无题目'; statusEl.classList.remove('hidden'); }
      return;
    }

    const step = Math.max(1, Math.floor(qs.length / 35));
    const sampled = [];
    for (let i = 0; i < qs.length && sampled.length < 35; i += step) {
      const q = qs[i];
      sampled.push(`[${q.chapter || ''}] 标签:${(q.tags || []).join(',')} | ${String(q.stem || '').slice(0, 90)}`);
    }

    if (runBtn) runBtn.disabled = true;
    if (statusEl) {
      statusEl.textContent = `正在分析「${getConceptCourseName(cid)}」的 ${sampled.length} 条题库样本并生成零基础概念卡，请稍候 10~25 秒…`;
      statusEl.classList.remove('hidden');
    }

    try {
      const msgs = buildExtractConceptsMessages(getConceptCourseName(cid), sampled.join('\n'));
      const raw = await callAiChat(msgs, 0.25);
      const arr = extractJsonArrayFromText(raw);
      const normalized = arr.map(item => normalizeConceptItem({ ...item, courseId: cid }, cid, false)).filter(Boolean);
      if (!normalized.length) throw new Error('未能提取出有效概念，请重试');

      const existing = conceptState.banks[cid];
      const byKey = new Map();
      if (existing && Array.isArray(existing.concepts)) {
        existing.concepts.forEach(c => byKey.set(c.id, c));
      }
      normalized.forEach(c => {
        const dup = [...byKey.values()].find(x => x.title.toLowerCase() === c.title.toLowerCase());
        if (dup) byKey.delete(dup.id);
        byKey.set(c.id, c);
      });

      conceptState.banks[cid] = {
        courseId: cid,
        courseName: getConceptCourseName(cid),
        version: ((existing && Number(existing.version)) || 0) + 1,
        updatedAt: Date.now(),
        concepts: [...byKey.values()]
      };

      const syncRes = await pushConceptBankToCloud(cid);
      closeModal();
      conceptState.ui.courseId = cid;
      render();
      if (typeof showToast === 'function') {
        showToast(`成功提取并追加 ${normalized.length} 条概念${syncRes.ok ? '（已同步云端）' : ''}`, 'success');
      }
    } catch (err) {
      if (runBtn) runBtn.disabled = false;
      if (statusEl) {
        statusEl.textContent = '提取失败：' + (err.message || '未知错误');
        statusEl.classList.remove('hidden');
      }
    }
  });
}

// ==================== 弹窗 3：云端自定义 AI 讲解提示词（免改代码热调风格） ====================
function openCustomPromptModal() {
  const curTutor = (state.prefs && state.prefs.customTutorPrompt) || '';
  const curConcept = (state.prefs && state.prefs.customConceptPrompt) || '';
  openModal(`
    <div class="p-5 space-y-4">
      <div class="flex items-center justify-between gap-2">
        <h3 class="font-bold text-slate-900 text-base flex items-center gap-2"><i data-lucide="sliders-horizontal" stroke-width="1.75" class="w-4 h-4 text-indigo-600"></i><span>自定义 AI 讲解风格</span></h3>
        <button type="button" id="modal-close-x" class="uq-icon-square-btn"><i data-lucide="x" stroke-width="1.75" class="w-4 h-4"></i></button>
      </div>
      <div class="space-y-3 text-xs">
        <div>
          <label class="block font-semibold text-slate-700 mb-1">刷题页「AI 助教剖析」额外/自定义规则（留空使用内置零基础大白话模板）</label>
          <textarea id="cfg-tutor-prompt" rows="4" placeholder="例如：我基础很薄弱，请务必把每一步推导都拆成小学都能懂的大白话，并举生活例子…" class="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none">${escapeHtml(curTutor)}</textarea>
        </div>
        <div>
          <label class="block font-semibold text-slate-700 mb-1">「原地查概念」额外风格要求（留空使用默认）</label>
          <textarea id="cfg-concept-prompt" rows="3" placeholder="例如：如果是马原/毛概概念，请重点给出期末大题的采分句模板…" class="w-full p-2.5 rounded-xl border border-slate-200 bg-slate-50 outline-none">${escapeHtml(curConcept)}</textarea>
        </div>
      </div>
      <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
        <button type="button" id="cfg-prompt-reset" class="px-3 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-medium uq-push-left">恢复默认</button>
        <button type="button" id="cfg-prompt-cancel" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold">取消</button>
        <button type="button" id="cfg-prompt-save" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">保存并同步</button>
      </div>
    </div>
  `);

  document.getElementById('modal-close-x')?.addEventListener('click', closeModal);
  document.getElementById('cfg-prompt-cancel')?.addEventListener('click', closeModal);
  document.getElementById('cfg-prompt-reset')?.addEventListener('click', () => {
    const a = document.getElementById('cfg-tutor-prompt');
    const b = document.getElementById('cfg-concept-prompt');
    if (a) a.value = '';
    if (b) b.value = '';
  });
  document.getElementById('cfg-prompt-save')?.addEventListener('click', () => {
    state.prefs.customTutorPrompt = (document.getElementById('cfg-tutor-prompt')?.value || '').trim();
    state.prefs.customConceptPrompt = (document.getElementById('cfg-concept-prompt')?.value || '').trim();
    if (typeof touchPrefs === 'function') touchPrefs();
    if (typeof saveState === 'function') saveState();
    closeModal();
    if (typeof showToast === 'function') showToast('AI 讲解风格已保存并同步全端', 'success');
  });
}
