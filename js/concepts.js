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
    courseId: 'all',
    search: '',
    filter: 'all',      // 'all' | 'high' | 'foundation' | 'saved' | 'unmastered'
    mode: 'eli5',       // 'eli5' | 'formal'
    clozeMode: false,
    collapsedChapters: {},
    drawerOpen: false,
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

// ==================== 全站「原地查词 + 递归下钻」抽屉 ====================
function openConceptDrawer({ term = '', conceptId = null, courseId = null, context = '', resetStack = false } = {}) {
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
    // 避免连续重复压入同一个词
    const top = conceptState.ui.drawerStack[conceptState.ui.drawerStack.length - 1];
    if (!top || top.term.toLowerCase() !== entry.term.toLowerCase()) {
      conceptState.ui.drawerStack.push(entry);
    }
  }

  conceptState.ui.drawerOpen = true;
  renderConceptDrawer();

  // 若本地无匹配且用户已配置 AI，自动触发零基础大白话讲解
  const cur = conceptState.ui.drawerStack[conceptState.ui.drawerStack.length - 1];
  if (cur && !cur.card && cur.term && typeof hasAiConfig === 'function' && hasAiConfig()) {
    triggerAiConceptLookup(conceptState.ui.drawerStack.length - 1);
  }
}

function closeConceptDrawer() {
  conceptState.ui.drawerOpen = false;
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
    entry.error = '尚未配置 AI 助教密钥，点击下方「配置 AI 密钥」或直接用搜索引擎查看';
    renderConceptDrawer();
    return;
  }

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
    entry.error = err.message || 'AI 查词失败，请重试或使用下方搜索引擎';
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

  const breadcrumbHtml = stack.length > 1 ? `
    <div class="flex items-center gap-1 overflow-x-auto pb-1.5 text-[11px] text-slate-500">
      ${stack.map((item, i) => `
        ${i > 0 ? `<span class="opacity-50">›</span>` : ''}
        <button type="button" data-drawer-crumb="${i}" class="px-1.5 py-0.5 rounded-md shrink-0 transition ${i === curIdx ? 'bg-indigo-100 text-indigo-700 font-semibold' : 'hover:bg-slate-100'}">${escapeHtml(item.term)}</button>
      `).join('')}
    </div>
  ` : '';

  let bodyHtml = '';
  if (!cur) {
    const recent = conceptState.userCards.slice(0, 6);
    bodyHtml = `
      <div class="space-y-4 py-2">
        <div class="text-xs text-slate-500 leading-relaxed">
          输入任何看不懂的名词（如 <strong>不可变对象</strong>、<strong>哈希值</strong>、<strong>滑动窗口</strong>、<strong>剩余价值</strong>），优先秒开本地概念库，库里没有则由 AI 用零基础大白话现场讲透并支持继续往下追问。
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
    bodyHtml = `
      <div class="py-10 text-center space-y-3">
        <div class="inline-flex items-center justify-center w-10 h-10 rounded-full bg-indigo-50 text-indigo-600 animate-pulse">
          <i data-lucide="sparkles" class="w-5 h-5"></i>
        </div>
        <div class="text-sm font-semibold text-slate-800">正在用零基础大白话拆解「${escapeHtml(cur.term)}」…</div>
        <div class="text-xs text-slate-500">同时为你找出学懂它之前可能需要补的前置概念</div>
      </div>
    `;
  } else if (card) {
    const prereqPills = (card.prereqs || []).map(p => {
      const found = findConceptByIdOrTerm(p, card.courseId);
      const label = found ? found.title : p;
      const pid = found ? found.id : '';
      return `<button type="button" data-drawer-drill="${escapeHtml(label)}" data-drawer-drill-id="${escapeHtml(pid)}" class="uq-prereq-pill">${found ? '📖 ' : '🔍 '}${escapeHtml(label)}</button>`;
    }).join('');

    bodyHtml = `
      <div class="space-y-3.5 fade-in">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${card.priority === 'foundation' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}">
            ${card.priority === 'foundation' ? '⭐ 零基础前置' : '🔥 高频必考'}
          </span>
          <span class="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">${escapeHtml(getConceptCourseName(card.courseId))}</span>
          <span class="text-[11px] text-slate-400 truncate">${escapeHtml(card.chapter)}</span>
        </div>

        <h3 class="text-lg font-bold text-slate-900 leading-snug">${escapeHtml(card.title)}</h3>

        ${prereqPills ? `
          <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
            <div class="text-[11px] font-semibold text-slate-500">不懂相关词？点击继续往下钻（前置/关联概念）：</div>
            <div class="flex flex-wrap gap-1.5">${prereqPills}</div>
          </div>
        ` : ''}

        ${card.eli5 ? `
          <div class="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 space-y-1">
            <div class="text-xs font-bold text-indigo-700 flex items-center gap-1">💡 零基础大白话</div>
            <div class="rich-content text-sm text-slate-800 leading-relaxed">${renderConceptRichText(card.eli5, false)}</div>
          </div>
        ` : ''}

        ${card.formal_def ? `
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-slate-700">📖 课本原话 / 标准定义</span>
              <span class="text-[10px] text-slate-400">可点关键词记忆</span>
            </div>
            <div class="rich-content text-sm text-slate-800 leading-relaxed">${renderConceptRichText(card.formal_def, conceptState.ui.clozeMode)}</div>
          </div>
        ` : ''}

        ${card.examples && card.examples.length ? `
          <div class="space-y-1.5">
            <div class="text-xs font-bold text-slate-700">📌 具体例子 / 清单</div>
            ${card.examples.map(ex => `
              <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80 rich-content text-xs sm:text-sm text-slate-800 leading-relaxed font-mono whitespace-pre-wrap">${escapeHtml(ex)}</div>
            `).join('')}
          </div>
        ` : ''}

        ${card.comparisons && card.comparisons.length ? `
          <div class="space-y-1.5">
            <div class="text-xs font-bold text-slate-700">⚖️ 易混概念对比</div>
            <div class="grid grid-cols-1 gap-1.5">
              ${card.comparisons.map(cp => `
                <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2">
                  <span class="font-bold text-indigo-700 shrink-0">${renderRichText(cp.left)}</span>
                  <span class="text-slate-400 hidden sm:inline">→</span>
                  <span class="text-slate-700 leading-relaxed">${renderRichText(cp.right)}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        ${card.exam_tips ? `
          <div class="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1">
            <div class="text-xs font-bold text-amber-800">🎯 考试怎么考 / 秒杀口诀</div>
            <div class="rich-content text-xs sm:text-sm text-slate-800 leading-relaxed">${renderRichText(card.exam_tips)}</div>
          </div>
        ` : ''}

        <div class="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5">
            <span class="text-[11px] text-slate-500">掌握度：</span>
            <button type="button" data-drawer-mastery="unfamiliar" class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${mastery.level === 'unfamiliar' ? 'bg-rose-600 text-white border-rose-600' : 'bg-white text-slate-600 border-slate-200'}">没懂</button>
            <button type="button" data-drawer-mastery="familiar" class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${mastery.level === 'familiar' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-slate-600 border-slate-200'}">眼熟</button>
            <button type="button" data-drawer-mastery="mastered" class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${mastery.level === 'mastered' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-200'}">吃透</button>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" id="btn-drawer-save-vocab" class="px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${isSavedInVocab ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'}">
              ${isSavedInVocab ? '✓ 已在生词本' : '🔖 存入生词本'}
            </button>
            <button type="button" id="btn-drawer-ai-regen" class="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700">✨ AI 重讲</button>
          </div>
        </div>
      </div>
    `;
  } else {
    bodyHtml = `
      <div class="py-5 space-y-4">
        <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div class="text-sm font-bold text-slate-900">本地概念库暂未收录「${escapeHtml(cur.term)}」</div>
          ${cur.error ? `<div class="text-xs text-rose-600 font-medium">${escapeHtml(cur.error)}</div>` : ''}
          <div class="flex flex-wrap gap-2 pt-1">
            <button type="button" id="btn-drawer-ai-go" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5">
              <i data-lucide="sparkles" class="w-3.5 h-3.5"></i> ✨ 让 AI 用大白话现场讲透
            </button>
            ${!(typeof hasAiConfig === 'function' && hasAiConfig()) ? `<button type="button" id="btn-drawer-open-aicfg" class="px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700">配置 AI 密钥</button>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  const encodedSearch = encodeURIComponent(searchTerm || '计算机基础概念');
  root.className = 'uq-drawer-backdrop';
  root.innerHTML = `
    <div class="uq-drawer-panel fade-in" role="dialog" aria-label="概念速查抽屉">
      <div class="px-4 py-3 border-b border-slate-200 space-y-2 shrink-0">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            ${stack.length > 1 ? `<button type="button" id="btn-drawer-back" class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700" title="返回上一层"><i data-lucide="arrow-left" class="w-4 h-4"></i></button>` : ''}
            <span class="font-bold text-sm text-slate-900 flex items-center gap-1.5"><i data-lucide="book-open" class="w-4 h-4 text-indigo-600"></i> 概念速查 · 原地秒懂</span>
          </div>
          <button type="button" id="btn-drawer-close" class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600" title="关闭 (Esc)"><i data-lucide="x" class="w-4 h-4"></i></button>
        </div>
        ${breadcrumbHtml}
        <form id="form-drawer-search" class="flex items-center gap-1.5">
          <input type="text" id="input-drawer-term" value="${escapeHtml(searchTerm)}" placeholder="输入任意不懂的词，回车秒查…" class="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 text-xs sm:text-sm outline-none" />
          <button type="submit" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0">查词</button>
        </form>
      </div>

      <div class="flex-1 overflow-y-auto px-4 py-3.5 space-y-3">
        ${bodyHtml}
      </div>

      <div class="px-4 py-2.5 border-t border-slate-200 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <span class="text-slate-500">冷门词外部搜索兜底：</span>
        <div class="flex items-center gap-2">
          <a href="https://www.baidu.com/s?wd=${encodedSearch}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 font-medium">🔍 百度搜</a>
          <a href="https://www.google.com/search?q=${encodedSearch}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 font-medium">🌐 Google 搜</a>
        </div>
      </div>
    </div>
  `;

  // 绑定抽屉事件
  root.addEventListener('click', (e) => {
    if (e.target === root) closeConceptDrawer();
  }, { once: true });
  document.getElementById('btn-drawer-close')?.addEventListener('click', closeConceptDrawer);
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

  document.getElementById('form-drawer-search')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = (document.getElementById('input-drawer-term')?.value || '').trim();
    if (!val) return;
    openConceptDrawer({ term: val, courseId: cur ? cur.courseId : getActivePracticeCourseId() });
  });

  root.querySelectorAll('[data-drawer-drill]').forEach(btn => {
    btn.addEventListener('click', () => {
      const nextTerm = btn.dataset.drawerDrill || '';
      const nextId = btn.dataset.drawerDrillId || null;
      openConceptDrawer({
        term: nextTerm,
        conceptId: nextId || null,
        courseId: card ? card.courseId : (cur ? cur.courseId : null),
        context: card ? `${card.title}：${card.eli5 || card.formal_def}` : ''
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

// ==================== 视图 5：独立「概念」Tab（必考地图 + 挖空背诵 + 生词本） ====================
function renderConceptsView() {
  const courses = getAllConceptCourses();
  const ui = conceptState.ui;
  const kw = (ui.search || '').trim().toLowerCase();

  const allList = getAllConceptsList(ui.courseId);
  const filtered = allList.filter(c => {
    if (ui.filter === 'high' && c.priority !== 'high') return false;
    if (ui.filter === 'foundation' && c.priority !== 'foundation') return false;
    if (ui.filter === 'saved' && !c.isUserSaved) return false;
    if (ui.filter === 'unmastered') {
      const m = getConceptMastery(c.id);
      if (m.level === 'mastered') return false;
    }
    if (kw) {
      const hay = [c.title, ...(c.aliases || []), c.chapter, c.eli5, c.formal_def, c.exam_tips].join(' ').toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  const masteredCount = allList.filter(c => getConceptMastery(c.id).level === 'mastered').length;
  const savedCount = conceptState.userCards.length;

  // 按「科目 + 章节」分组
  const groupMap = new Map();
  filtered.forEach(c => {
    const gKey = ui.courseId === 'all' ? `${getConceptCourseName(c.courseId)} · ${c.chapter}` : c.chapter;
    if (!groupMap.has(gKey)) groupMap.set(gKey, []);
    groupMap.get(gKey).push(c);
  });

  const groupsHtml = [...groupMap.entries()].map(([gName, items]) => {
    const gMastered = items.filter(c => getConceptMastery(c.id).level === 'mastered').length;
    const isCollapsed = Boolean(ui.collapsedChapters[gName]);
    const cardsHtml = isCollapsed ? '' : items.map(c => {
      const m = getConceptMastery(c.id);
      const prereqHtml = (c.prereqs || []).length ? `
        <div class="flex flex-wrap items-center gap-1.5 pt-1">
          <span class="text-[11px] text-slate-400">前置/关联：</span>
          ${c.prereqs.map(p => {
            const f = findConceptByIdOrTerm(p, c.courseId);
            const lbl = f ? f.title : p;
            return `<button type="button" data-concept-open-term="${escapeHtml(lbl)}" data-concept-open-id="${escapeHtml(f ? f.id : '')}" data-concept-course="${escapeHtml(c.courseId)}" class="uq-prereq-pill">${escapeHtml(lbl)}</button>`;
          }).join('')}
        </div>
      ` : '';

      const primaryBlock = ui.mode === 'eli5'
        ? (c.eli5 ? `<div class="p-3 rounded-xl bg-indigo-50/60 border border-indigo-200/70"><div class="text-[11px] font-bold text-indigo-700 mb-0.5">💡 零基础大白话</div><div class="rich-content text-sm text-slate-800 leading-relaxed">${renderConceptRichText(c.eli5, false)}</div></div>` : '')
        : (c.formal_def ? `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80"><div class="text-[11px] font-bold text-slate-700 mb-0.5">📖 课本原话 / 标准定义</div><div class="rich-content text-sm text-slate-800 leading-relaxed">${renderConceptRichText(c.formal_def, ui.clozeMode)}</div></div>` : '');

      const secondaryBlock = ui.mode === 'eli5'
        ? (c.formal_def ? `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80"><div class="text-[11px] font-bold text-slate-600 mb-0.5">📖 课本原话 / 标准定义</div><div class="rich-content text-xs sm:text-sm text-slate-700 leading-relaxed">${renderConceptRichText(c.formal_def, ui.clozeMode)}</div></div>` : '')
        : (c.eli5 ? `<div class="p-3 rounded-xl bg-indigo-50/50 border border-indigo-200/60"><div class="text-[11px] font-bold text-indigo-700 mb-0.5">💡 大白话理解</div><div class="rich-content text-xs sm:text-sm text-slate-700 leading-relaxed">${renderConceptRichText(c.eli5, false)}</div></div>` : '');

      return `
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-1 min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${c.priority === 'foundation' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}">
                  ${c.priority === 'foundation' ? '⭐ 基础前置' : '🔥 高频必考'}
                </span>
                ${c.isUserSaved ? `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">🔖 生词本</span>` : ''}
                ${m.level === 'mastered' ? `<span class="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">✓ 已吃透</span>` : ''}
              </div>
              <h4 class="font-bold text-base text-slate-900">${escapeHtml(c.title)}</h4>
            </div>
            <button type="button" data-concept-open-term="${escapeHtml(c.title)}" data-concept-open-id="${escapeHtml(c.id)}" data-concept-course="${escapeHtml(c.courseId)}" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 text-xs font-medium shrink-0">详情 / 追问</button>
          </div>

          ${prereqHtml}
          ${primaryBlock}
          ${secondaryBlock}

          ${c.exam_tips ? `<div class="text-xs text-amber-800 bg-amber-50/70 border border-amber-200/70 rounded-xl px-3 py-2 leading-relaxed"><strong>🎯 考点口诀：</strong>${renderRichText(c.exam_tips)}</div>` : ''}

          <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div class="flex items-center gap-1.5">
              <button type="button" data-card-mastery="${escapeHtml(c.id)}" data-level="unfamiliar" class="px-2.5 py-1 rounded-lg font-medium border transition ${m.level === 'unfamiliar' ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-600 border-slate-200'}">没懂</button>
              <button type="button" data-card-mastery="${escapeHtml(c.id)}" data-level="familiar" class="px-2.5 py-1 rounded-lg font-medium border transition ${m.level === 'familiar' ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-50 text-slate-600 border-slate-200'}">眼熟</button>
              <button type="button" data-card-mastery="${escapeHtml(c.id)}" data-level="mastered" class="px-2.5 py-1 rounded-lg font-medium border transition ${m.level === 'mastered' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 text-slate-600 border-slate-200'}">吃透</button>
            </div>
            <button type="button" data-concept-practice="${escapeHtml(c.id)}" class="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold transition">去刷相关题 →</button>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="space-y-2.5">
        <button type="button" data-toggle-chapter="${escapeHtml(gName)}" class="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-100/80 hover:bg-slate-200/70 text-left transition">
          <div class="flex items-center gap-2 min-w-0">
            <i data-lucide="${isCollapsed ? 'chevron-right' : 'chevron-down'}" class="w-4 h-4 text-slate-500 shrink-0"></i>
            <span class="font-bold text-xs sm:text-sm text-slate-800 truncate">${escapeHtml(gName)}</span>
          </div>
          <span class="text-[11px] font-semibold text-slate-500 shrink-0">已吃透 ${gMastered}/${items.length}</span>
        </button>
        ${isCollapsed ? '' : `<div class="space-y-3">${cardsHtml}</div>`}
      </div>
    `;
  }).join('');

  return `
    <div class="space-y-4 fade-in">
      <!-- 顶部控制与搜索栏 -->
      <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 class="font-bold text-base sm:text-lg text-slate-900 flex items-center gap-2">
              <i data-lucide="book-open" class="w-5 h-5 text-indigo-600"></i>
              全科概念速查与必考地图
            </h2>
            <p class="text-xs text-slate-500 mt-0.5">共 ${allList.length} 条概念 · 已吃透 ${masteredCount} 条 · 生词本 ${savedCount} 条${conceptState.cloudTableMissing ? ' · <span class="text-amber-700">本机离线模式（执行 V7 SQL 后自动云同步）</span>' : ''}</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="btn-concept-ai-ask" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1">
              <i data-lucide="sparkles" class="w-3.5 h-3.5"></i> AI 查任意词
            </button>
            <button type="button" id="btn-concept-import" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1">
              <i data-lucide="upload" class="w-3.5 h-3.5"></i> 导入 / 按章追加
            </button>
            <button type="button" id="btn-concept-extract" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1">
              <i data-lucide="wand-2" class="w-3.5 h-3.5"></i> 从题库提取
            </button>
            <button type="button" id="btn-concept-prompt-cfg" title="自定义 AI 讲解风格，无需改代码" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium inline-flex items-center gap-1">
              <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5"></i> 提示词
            </button>
          </div>
        </div>

        <!-- 搜索框 -->
        <div class="flex items-center gap-2">
          <div class="relative flex-1">
            <input type="text" id="concept-search-input" value="${escapeHtml(ui.search)}" placeholder="秒搜全科概念、别名或关键词（如：不可变、哈希、三次握手、矛盾）… ⌘K" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-indigo-500 text-sm outline-none" />
          </div>
          ${ui.search ? `<button type="button" id="btn-concept-clear-search" class="px-3 py-2.5 rounded-xl bg-slate-100 text-xs font-medium text-slate-600">清空</button>` : ''}
        </div>

        <!-- 科目切换胶囊 -->
        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button type="button" data-concept-course-tab="all" class="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition ${ui.courseId === 'all' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">全部科目</button>
          ${courses.map(c => {
            const cnt = getAllConceptsList(c.id).length;
            return `<button type="button" data-concept-course-tab="${escapeHtml(c.id)}" class="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition ${ui.courseId === c.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">${escapeHtml(c.name)} (${cnt})</button>`;
          }).join('')}
        </div>

        <!-- 筛选与模式切换 -->
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
          <div class="flex flex-wrap items-center gap-1">
            ${[
              ['all', '全部'],
              ['high', '🔥 高频必考'],
              ['foundation', '⭐ 基础前置'],
              ['saved', `🔖 生词本 (${savedCount})`],
              ['unmastered', '❓ 未吃透']
            ].map(([k, lbl]) => `
              <button type="button" data-concept-filter="${k}" class="px-2.5 py-1 rounded-lg font-medium transition ${ui.filter === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">${lbl}</button>
            `).join('')}
          </div>
          <div class="flex items-center gap-2">
            <div class="inline-flex bg-slate-100 p-0.5 rounded-lg">
              <button type="button" data-concept-mode="eli5" class="px-2.5 py-1 rounded-md font-semibold transition ${ui.mode === 'eli5' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'}">大白话优先</button>
              <button type="button" data-concept-mode="formal" class="px-2.5 py-1 rounded-md font-semibold transition ${ui.mode === 'formal' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'}">原话优先</button>
            </div>
            <label class="inline-flex items-center gap-1.5 cursor-pointer select-none px-2.5 py-1 rounded-lg border ${ui.clozeMode ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-semibold' : 'bg-slate-50 border-slate-200 text-slate-600'}">
              <input type="checkbox" id="chk-concept-cloze" ${ui.clozeMode ? 'checked' : ''} class="rounded text-indigo-600" />
              <span>挖空背诵</span>
            </label>
          </div>
        </div>
      </div>

      <!-- 概念列表 -->
      <div class="space-y-4">
        ${groupsHtml || `
          <div class="bg-white rounded-2xl border border-dashed border-slate-300 py-12 px-4 text-center space-y-3">
            <div class="text-sm text-slate-500">${kw ? `本地未找到包含「${escapeHtml(ui.search)}」的概念` : '当前筛选下暂无概念卡片'}</div>
            ${kw ? `<button type="button" id="btn-concept-search-ai" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">✨ 直接让 AI 零基础讲解「${escapeHtml(ui.search)}」</button>` : ''}
          </div>
        `}
      </div>
    </div>
  `;
}

function bindConceptsEvents() {
  const searchInput = document.getElementById('concept-search-input');
  let searchTimer = null;
  searchInput?.addEventListener('input', (e) => {
    conceptState.ui.search = e.target.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      const pos = searchInput.selectionStart;
      render();
      const el = document.getElementById('concept-search-input');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
    }, 180);
  });

  document.getElementById('btn-concept-clear-search')?.addEventListener('click', () => {
    conceptState.ui.search = '';
    render();
  });

  document.getElementById('btn-concept-search-ai')?.addEventListener('click', () => {
    openConceptDrawer({ term: conceptState.ui.search, courseId: conceptState.ui.courseId !== 'all' ? conceptState.ui.courseId : null, resetStack: true });
  });

  document.getElementById('btn-concept-ai-ask')?.addEventListener('click', () => {
    openConceptDrawer({ term: conceptState.ui.search || '', courseId: conceptState.ui.courseId !== 'all' ? conceptState.ui.courseId : null, resetStack: true });
    setTimeout(() => document.getElementById('input-drawer-term')?.focus(), 60);
  });

  document.getElementById('btn-concept-import')?.addEventListener('click', openConceptImportModal);
  document.getElementById('btn-concept-extract')?.addEventListener('click', openConceptExtractModal);
  document.getElementById('btn-concept-prompt-cfg')?.addEventListener('click', openCustomPromptModal);

  document.querySelectorAll('[data-concept-course-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      conceptState.ui.courseId = btn.dataset.conceptCourseTab;
      render();
    });
  });

  document.querySelectorAll('[data-concept-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      conceptState.ui.filter = btn.dataset.conceptFilter;
      render();
    });
  });

  document.querySelectorAll('[data-concept-mode]').forEach(btn => {
    btn.addEventListener('click', () => {
      conceptState.ui.mode = btn.dataset.conceptMode;
      render();
    });
  });

  document.getElementById('chk-concept-cloze')?.addEventListener('change', (e) => {
    conceptState.ui.clozeMode = Boolean(e.target.checked);
    render();
  });

  document.querySelectorAll('[data-toggle-chapter]').forEach(btn => {
    btn.addEventListener('click', () => {
      const ch = btn.dataset.toggleChapter;
      conceptState.ui.collapsedChapters[ch] = !conceptState.ui.collapsedChapters[ch];
      render();
    });
  });

  document.querySelectorAll('[data-concept-open-term]').forEach(btn => {
    btn.addEventListener('click', () => {
      openConceptDrawer({
        term: btn.dataset.conceptOpenTerm,
        conceptId: btn.dataset.conceptOpenId || null,
        courseId: btn.dataset.conceptCourse || null,
        resetStack: true
      });
    });
  });

  document.querySelectorAll('[data-card-mastery]').forEach(btn => {
    btn.addEventListener('click', () => {
      setConceptMastery(btn.dataset.cardMastery, btn.dataset.level);
      render();
    });
  });

  document.querySelectorAll('[data-concept-practice]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = findConceptByIdOrTerm(btn.dataset.conceptPractice);
      if (!c) return;
      const kws = [c.title, ...(c.aliases || [])].map(s => s.toLowerCase()).filter(s => s.length >= 2);
      const matchedQs = (state.questions || []).filter(q => {
        if (c.courseId && c.courseId !== 'c_general' && q.courseId !== c.courseId) return false;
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
      <div class="flex items-center justify-between">
        <h3 class="font-bold text-slate-900 text-base">📥 导入 / 按章追加概念库 JSON</h3>
        <button type="button" id="modal-close-x" class="p-1 rounded-lg text-slate-400 hover:bg-slate-100"><i data-lucide="x" class="w-4 h-4"></i></button>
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
      <div class="flex items-center justify-between">
        <h3 class="font-bold text-slate-900 text-base">🪄 从现有题库一键提取必考概念</h3>
        <button type="button" id="modal-close-x" class="p-1 rounded-lg text-slate-400 hover:bg-slate-100"><i data-lucide="x" class="w-4 h-4"></i></button>
      </div>
      <p class="text-xs text-slate-500 leading-relaxed">
        自动扫描你已导入题库里的题干、标签和解析，提炼出本课最常考的 8～15 个核心概念及零基础前置概念，并直接追加到本课概念库中（0 手动整理）。
      </p>
      <div class="text-xs space-y-1.5">
        <label class="block font-semibold text-slate-700">选择要扫描的课程题库</label>
        <select id="ext-course-select" class="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50">
          ${courses.map(c => {
            const cnt = (state.questions || []).filter(q => q.courseId === c.id).length;
            return `<option value="${escapeHtml(c.id)}">${escapeHtml(c.name)}（${cnt} 题）</option>`;
          }).join('')}
        </select>
      </div>
      <div id="ext-status" class="text-xs text-indigo-700 hidden"></div>
      <div class="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
        <button type="button" id="ext-cancel" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold">取消</button>
        <button type="button" id="ext-run" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">✨ 开始 AI 提取并导入</button>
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

    // 抽样最多 35 题的章节、标签、题干摘要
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
      <div class="flex items-center justify-between">
        <h3 class="font-bold text-slate-900 text-base">⚙️ 自定义 AI 讲解风格（云端同步，免改代码）</h3>
        <button type="button" id="modal-close-x" class="p-1 rounded-lg text-slate-400 hover:bg-slate-100"><i data-lucide="x" class="w-4 h-4"></i></button>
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
        <button type="button" id="cfg-prompt-reset" class="px-3 py-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-medium mr-auto">恢复默认</button>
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
