// ==================== 全局状态机、防冲突增量云同步、SRS 间隔重复与防丢卷模考引擎 ====================

let INITIAL_COURSES = [];
let INITIAL_QUESTIONS = [];

let cloudSyncTimer = null;
let lastCloudPullAt = 0;
let hasPulledOnceInSession = false;
let autoNextTimer = null;
let examInterval = null;
let touchStartX = 0;
let touchStartY = 0;
let questionShownAt = Date.now();
let audioCtx = null;

const dirtyBankIds = new Set();
const deletedBankIds = new Set();

let state = {
  demoMode: false,
  cloudSchema: 'v5', // 'v5' | 'v4_legacy'
  bankMetaMap: {},   // courseId -> { isOwner, ownerEmail, visibility, shareCode, classCode, version }
  auth: { email: null, userId: null, accessToken: null, refreshToken: null, mode: 'guest' },
  cloudConfig: { url: DEFAULT_SUPABASE_URL, anonKey: DEFAULT_SUPABASE_ANON_KEY },
  syncStatus: 'idle',
  lastSyncError: '',
  courses: [],
  questions: [],
  records: {},
  dailyStats: {},
  archivedCourses: [],
  prefs: {
    theme: 'system', // 'system' | 'light' | 'dark'
    fontSize: 'base', // 'sm' | 'base' | 'lg'
    instantGrade: true,
    autoNextOnCorrect: true,
    soundEnabled: false,
    focusMode: false,
    flashcardHideAnswer: true,
    removeWrongOnCorrect: false,
    wrongClearStreak: 2,
    dailyGoal: 30,
    splitScratchpad: false,
    pencilOnly: false,
    examObjectiveOnly: true,
    displayName: ''
  },
  activeView: 'dashboard',
  dashTab: 'quick', // 'quick' | 'exam'
  dashFilter: { courseId: 'all', chapter: 'all', module: 'all', type: 'all', onlyUnattempted: false },
  diagCourseId: 'c_python',
  diagExpanded: false,
  showArchivedCourses: false,
  savedSessions: {},
  lastSessionKey: null,
  session: {
    key: null,
    title: '综合练习',
    queue: [],
    index: 0,
    studyMode: false,
    shuffleOptions: false,
    showNav: false,
    showSettings: false,
    slideDir: '',
    sessionCompleted: false,
    autoNextPending: false,
    isExam: false,
    examDurationSec: 0,
    examRemainingSec: 0,
    examDeadlineAt: null,
    examFinished: false,
    examStartedAt: null,
    answers: {}
  },
  pyRunner: { openQid: null, code: '', output: '', running: false },
  aiTutor: { openQid: null, loading: false, contentByQid: {}, error: '' },
  wbTab: 'wrong', // 'wrong' | 'favorite' | 'flagged'
  wbCourse: 'all',
  wbType: 'all',
  bankTab: 'list', // 'list' | 'import_json' | 'import_ai' | 'import_md'
  bankSelectedCourse: null,
  bankSelectedChapter: 'all',
  bankSearch: '',
  bankModule: 'all',
  bankType: 'all',
  bankPage: 1,
  bankBatchMode: false,
  bankSelectedIds: [],
  importPreview: [],
  importPendingCourses: [],
  importSkippedDup: 0,
  importFileName: '',
  importJsonText: '',
  importTargetMode: '__auto__',
  importNewCourseName: '',
  importTargetSummary: '',
  importAiRawText: '',
  importAiLoading: false,
  importError: ''
};

// ==================== 主题与音效引擎 ====================
const darkMediaQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function applyTheme() {
  const mode = (state.prefs && state.prefs.theme) || 'system';
  const isDark = mode === 'dark' || (mode === 'system' && darkMediaQuery && darkMediaQuery.matches);
  document.documentElement.classList.toggle('dark', Boolean(isDark));
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', isDark ? '#0b0f19' : '#f8fafc');

  const btn = document.getElementById('btn-theme-toggle');
  if (btn) {
    const icon = mode === 'dark' ? 'moon' : mode === 'light' ? 'sun' : 'monitor';
    const label = mode === 'dark' ? '深色模式（点击切换）' : mode === 'light' ? '浅色模式（点击切换）' : '跟随系统主题（点击切换）';
    btn.title = label;
    btn.innerHTML = `<i data-lucide="${icon}" class="w-4 h-4"></i>`;
    if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
  }
}

if (darkMediaQuery && darkMediaQuery.addEventListener) {
  darkMediaQuery.addEventListener('change', () => {
    if (state.prefs.theme === 'system') applyTheme();
  });
}

function playFeedbackSound(isCorrect) {
  if (!state.prefs.soundEnabled) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;
    if (isCorrect) {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.3, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    }
  } catch (e) {}
}

// ==================== 账号与持久化脏标记队列（断网改题关闭后重开不丢失） ====================
function getActiveStorageKey() {
  if (state.auth && state.auth.email) return STORAGE_KEY + '__u_' + state.auth.email.toLowerCase();
  return STORAGE_KEY;
}

function getDirtyQueueStorageKey() {
  if (state.auth && state.auth.email) return DIRTY_SYNC_KEY + '__u_' + state.auth.email.toLowerCase();
  return DIRTY_SYNC_KEY;
}

function persistDirtyQueue() {
  kvSet(getDirtyQueueStorageKey(), {
    dirty: [...dirtyBankIds],
    deleted: [...deletedBankIds]
  });
}

function restoreDirtyQueue() {
  dirtyBankIds.clear();
  deletedBankIds.clear();
  try {
    const raw = kvGet(getDirtyQueueStorageKey());
    if (!raw) return;
    const parsed = JSON.parse(raw);
    (Array.isArray(parsed.dirty) ? parsed.dirty : []).forEach(id => { if (id) dirtyBankIds.add(id); });
    (Array.isArray(parsed.deleted) ? parsed.deleted : []).forEach(id => { if (id) deletedBankIds.add(id); });
  } catch (e) {}
}

function markBankDirty(courseId) {
  if (!courseId) return;
  deletedBankIds.delete(courseId);
  dirtyBankIds.add(courseId);
  persistDirtyQueue();
}

function markBankDeleted(courseId) {
  if (!courseId) return;
  dirtyBankIds.delete(courseId);
  deletedBankIds.add(courseId);
  persistDirtyQueue();
}

function isCourseOwner(courseId) {
  const m = state.bankMetaMap && state.bankMetaMap[courseId];
  return !m || m.isOwner !== false;
}

function genShareCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function sanitizeQuestionItem(q) {
  if (!q || typeof q !== 'object') return q;
  return {
    ...q,
    image: sanitizeImageUrl(q.image)
  };
}

// ==================== 配置与状态加载 ====================
function loadCloudConfig() {
  try {
    const raw = kvGet(CLOUD_CFG_KEY);
    if (raw) {
      const cfg = JSON.parse(raw);
      state.cloudConfig = {
        url: (cfg.url || DEFAULT_SUPABASE_URL || '').replace(/\/+$/, ''),
        anonKey: cfg.anonKey || DEFAULT_SUPABASE_ANON_KEY || ''
      };
      return;
    }
  } catch (e) {}
  state.cloudConfig = {
    url: (DEFAULT_SUPABASE_URL || '').replace(/\/+$/, ''),
    anonKey: DEFAULT_SUPABASE_ANON_KEY || ''
  };
}

function saveCloudConfig(url, anonKey) {
  state.cloudConfig = { url: (url || '').trim().replace(/\/+$/, ''), anonKey: (anonKey || '').trim() };
  kvSet(CLOUD_CFG_KEY, state.cloudConfig);
}

function hasCloudConfig() {
  return Boolean(state.cloudConfig.url && state.cloudConfig.anonKey && state.cloudConfig.url.startsWith('https://'));
}

function loadAuthSession() {
  try {
    const raw = kvGet(AUTH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.email) {
        state.auth = parsed;
        return;
      }
    }
  } catch (e) {}
  state.auth = { email: null, userId: null, accessToken: null, refreshToken: null, mode: 'guest' };
}

function saveAuthSession() {
  if (state.auth && state.auth.email) kvSet(AUTH_KEY, state.auth);
  else kvRemove(AUTH_KEY);
}

function createDefaultSession() {
  return {
    key: null, title: '综合练习', queue: [], index: 0, studyMode: false, shuffleOptions: false,
    showNav: false, showSettings: false, slideDir: '', sessionCompleted: false, autoNextPending: false,
    isExam: false, examDurationSec: 0, examRemainingSec: 0, examDeadlineAt: null, examFinished: false, examStartedAt: null, answers: {}
  };
}

function hydrateUserData(parsed) {
  if (parsed && Array.isArray(parsed.courses) && Array.isArray(parsed.questions)) {
    state.courses = parsed.courses;
    state.questions = parsed.questions.map(sanitizeQuestionItem);
    state.records = parsed.records || {};
    state.dailyStats = parsed.dailyStats || {};
    state.archivedCourses = Array.isArray(parsed.archivedCourses) ? parsed.archivedCourses : [];
    state.savedSessions = parsed.savedSessions || {};
    state.lastSessionKey = parsed.lastSessionKey || null;
    state.bankMetaMap = parsed.bankMetaMap || {};
    if (parsed.prefs) state.prefs = { ...state.prefs, ...parsed.prefs };

    // 自动校准诊断课程默认选中项
    if (state.courses.length && !state.courses.some(c => c.id === state.diagCourseId)) {
      state.diagCourseId = state.courses[0].id;
    }

    state.session = createDefaultSession();
    if (state.lastSessionKey && state.savedSessions[state.lastSessionKey]) {
      const saved = state.savedSessions[state.lastSessionKey];
      if (Array.isArray(saved.queue) && saved.queue.length) {
        state.session = {
          ...state.session,
          ...saved,
          showNav: false,
          showSettings: false,
          slideDir: '',
          sessionCompleted: false,
          autoNextPending: false
        };
        if (state.session.isExam && !state.session.examFinished && state.session.examDeadlineAt) {
          state.session.examRemainingSec = Math.max(0, Math.round((state.session.examDeadlineAt - Date.now()) / 1000));
        }
      }
    }
    return true;
  }
  return false;
}

function loadState() {
  restoreDirtyQueue();
  try {
    const raw = kvGet(getActiveStorageKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.isLeanPayload) {
        applyCloudPayload(parsed, false);
        resumeExamTimerIfNeeded();
        return;
      }
      if (hydrateUserData(parsed)) {
        resumeExamTimerIfNeeded();
        return;
      }
    }
  } catch (e) {}
  state.courses = JSON.parse(JSON.stringify(INITIAL_COURSES));
  state.questions = JSON.parse(JSON.stringify(INITIAL_QUESTIONS));
  state.records = {};
  state.dailyStats = {};
  state.archivedCourses = [];
  state.bankMetaMap = {};
  state.savedSessions = {};
  state.lastSessionKey = null;
  state.session = createDefaultSession();
}

function buildSyncPayload() {
  const builtinQIds = new Set(INITIAL_QUESTIONS.map(q => q.id));
  const notes = {};
  const editedBuiltins = {};
  state.questions.forEach(q => {
    if (q.note) notes[q.id] = q.note;
    if (builtinQIds.has(q.id) && (q.userEdited || q.image || (q.tags && q.tags.length))) {
      editedBuiltins[q.id] = sanitizeQuestionItem(q);
    }
  });
  return {
    courses: state.courses,
    customQuestions: state.questions.filter(q => !builtinQIds.has(q.id)).map(sanitizeQuestionItem),
    editedBuiltins,
    notes,
    records: state.records,
    dailyStats: state.dailyStats,
    archivedCourses: state.archivedCourses,
    bankMetaMap: state.bankMetaMap,
    savedSessions: state.savedSessions,
    lastSessionKey: state.lastSessionKey,
    prefs: state.prefs
  };
}

function applyCloudPayload(payload, mergeWithCurrent = false) {
  if (!payload || typeof payload !== 'object') return;
  const baseCourses = JSON.parse(JSON.stringify(INITIAL_COURSES));
  const baseQuestions = JSON.parse(JSON.stringify(INITIAL_QUESTIONS));
  const editedMap = payload.editedBuiltins || {};
  const localNotes = {};
  if (mergeWithCurrent) state.questions.forEach(q => { if (q.note) localNotes[q.id] = q.note; });
  const notes = { ...localNotes, ...(payload.notes || {}) };

  const hydratedBuiltins = baseQuestions.map(q => {
    const ed = editedMap[q.id];
    const mergedQ = ed ? { ...q, ...ed } : q;
    if (notes[q.id]) mergedQ.note = notes[q.id];
    return sanitizeQuestionItem(mergedQ);
  });

  const builtinQIds = new Set(INITIAL_QUESTIONS.map(q => q.id));
  const localCustomQ = mergeWithCurrent ? state.questions.filter(q => !builtinQIds.has(q.id)) : [];
  const qMap = new Map();
  [...localCustomQ, ...(Array.isArray(payload.customQuestions) ? payload.customQuestions : [])].forEach(q => {
    const clean = sanitizeQuestionItem(q);
    if (notes[clean.id]) clean.note = notes[clean.id];
    qMap.set(clean.id, clean);
  });

  const cMap = new Map();
  baseCourses.forEach(c => cMap.set(c.id, c));
  if (mergeWithCurrent) state.courses.forEach(c => cMap.set(c.id, c));
  (Array.isArray(payload.courses) ? payload.courses : (Array.isArray(payload.customCourses) ? payload.customCourses : [])).forEach(c => cMap.set(c.id, c));

  hydrateUserData({
    courses: [...cMap.values()],
    questions: [...qMap.values(), ...hydratedBuiltins],
    bankMetaMap: { ...(state.bankMetaMap || {}), ...(payload.bankMetaMap || {}) },
    records: mergeWithCurrent ? mergeRecordsMap(state.records, payload.records) : (payload.records || {}),
    dailyStats: mergeWithCurrent ? mergeDailyStats(state.dailyStats, payload.dailyStats) : (payload.dailyStats || {}),
    archivedCourses: Array.isArray(payload.archivedCourses) ? payload.archivedCourses : state.archivedCourses,
    savedSessions: mergeWithCurrent ? mergeSessionsMap(state.savedSessions, payload.savedSessions) : (payload.savedSessions || {}),
    lastSessionKey: payload.lastSessionKey || state.lastSessionKey || null,
    prefs: payload.prefs ? { ...state.prefs, ...payload.prefs } : state.prefs
  });
  applyTheme();
  kvSet(getActiveStorageKey(), { isLeanPayload: true, ...buildSyncPayload() });
}

// ==================== V5 按 version 增量拉取与防覆盖推送 ====================
function authHeaders(extra = {}) {
  return {
    'apikey': state.cloudConfig.anonKey,
    'Authorization': 'Bearer ' + state.auth.accessToken,
    ...extra
  };
}

async function refreshCloudTokenIfNeeded() {
  if (!state.auth.refreshToken || !hasCloudConfig()) return false;
  try {
    const res = await fetch(`${state.cloudConfig.url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: { 'apikey': state.cloudConfig.anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: state.auth.refreshToken })
    });
    if (!res.ok) return false;
    const data = await res.json();
    if (data.access_token) {
      state.auth.accessToken = data.access_token;
      if (data.refresh_token) state.auth.refreshToken = data.refresh_token;
      saveAuthSession();
      return true;
    }
  } catch (e) {}
  return false;
}

function buildProgressOnlyPayload() {
  const notes = {};
  state.questions.forEach(q => { if (q.note) notes[q.id] = q.note; });
  return {
    notes,
    records: state.records,
    dailyStats: state.dailyStats,
    archivedCourses: state.archivedCourses,
    savedSessions: state.savedSessions,
    lastSessionKey: state.lastSessionKey,
    prefs: state.prefs
  };
}

async function pullFromCloudLegacy() {
  const res = await fetch(`${state.cloudConfig.url}/rest/v1/user_study_data?user_id=eq.${encodeURIComponent(state.auth.userId)}&select=payload,updated_at`, {
    headers: authHeaders()
  });
  if (!res.ok) return null;
  const rows = await res.json();
  return (Array.isArray(rows) && rows.length && rows[0].payload) ? rows[0].payload : null;
}

async function pullFromCloud(retried = false) {
  if (state.auth.mode !== 'cloud' || !hasCloudConfig() || !state.auth.accessToken || !state.auth.userId) return;
  state.syncStatus = 'syncing';
  state.lastSyncError = '';
  if (typeof updateAccountBadge === 'function') updateAccountBadge();

  try {
    // 第一步：仅拉取课程轻量元数据（不含庞大的 questions 字段！）与个人学习进度
    const [banksMetaRes, progRes] = await Promise.all([
      fetch(`${state.cloudConfig.url}/rest/v1/course_banks?select=id,owner_id,owner_email,course_meta,visibility,share_code,class_code,version,updated_at`, { headers: authHeaders() }),
      fetch(`${state.cloudConfig.url}/rest/v1/user_study_progress?user_id=eq.${encodeURIComponent(state.auth.userId)}&select=payload,updated_at`, { headers: authHeaders() })
    ]);

    if ((banksMetaRes.status === 401 || progRes.status === 401) && !retried && await refreshCloudTokenIfNeeded()) {
      return pullFromCloud(true);
    }

    if (banksMetaRes.status === 404 || progRes.status === 404 || banksMetaRes.status === 400 || progRes.status === 400) {
      state.cloudSchema = 'v4_legacy';
      const legacyPayload = await pullFromCloudLegacy();
      lastCloudPullAt = Date.now();
      hasPulledOnceInSession = true;
      if (legacyPayload) applyCloudPayload(legacyPayload, true);
      state.syncStatus = 'synced';
      state.lastSyncError = '';
      if (typeof render === 'function') render();
      return;
    }

    if (!banksMetaRes.ok || !progRes.ok) {
      const t1 = await banksMetaRes.text().catch(() => '');
      const t2 = await progRes.text().catch(() => '');
      throw new Error(`HTTP ${banksMetaRes.status}/${progRes.status} ${(t1 || t2).slice(0, 120)}`);
    }

    state.cloudSchema = 'v5';
    const remoteMetas = await banksMetaRes.json();
    const progRows = await progRes.json();
    lastCloudPullAt = Date.now();
    hasPulledOnceInSession = true;

    const hasV5Data = (Array.isArray(remoteMetas) && remoteMetas.length > 0) || (Array.isArray(progRows) && progRows.length > 0);
    if (!hasV5Data) {
      const legacyPayload = await pullFromCloudLegacy();
      if (legacyPayload) {
        applyCloudPayload(legacyPayload, true);
        state.courses.forEach(c => markBankDirty(c.id));
        await pushToCloud(true, false, false, true);
        state.syncStatus = 'synced';
        if (typeof render === 'function') render();
        return;
      }
    }

    // 第二步：对比本地 version 与本地缓存，仅针对新增或版本升级的课程按需拉取 questions！
    const localQuestionsByCourse = new Map();
    state.questions.forEach(q => {
      if (!localQuestionsByCourse.has(q.courseId)) localQuestionsByCourse.set(q.courseId, []);
      localQuestionsByCourse.get(q.courseId).push(q);
    });

    const idsNeedingFullPull = [];
    (Array.isArray(remoteMetas) ? remoteMetas : []).forEach(b => {
      if (deletedBankIds.has(b.id)) return;
      const isOwner = b.owner_id === state.auth.userId;
      if (dirtyBankIds.has(b.id) && isOwner) return; // 本地有尚未上传的新修改，保留本地版本
      const localMeta = state.bankMetaMap && state.bankMetaMap[b.id];
      const hasLocalCachedCourse = state.courses.some(c => c.id === b.id);
      const versionChanged = !localMeta || Number(localMeta.version || 0) !== Number(b.version || 1);
      if (!hasLocalCachedCourse || versionChanged) {
        idsNeedingFullPull.push(b.id);
      }
    });

    const downloadedQuestionsMap = new Map();
    if (idsNeedingFullPull.length > 0) {
      // 分批或一次性精确拉取变更课程的 questions
      const inFilter = idsNeedingFullPull.map(id => `"${String(id).replace(/"/g, '')}"`).join(',');
      const qRes = await fetch(`${state.cloudConfig.url}/rest/v1/course_banks?id=in.(${encodeURIComponent(inFilter)})&select=id,questions`, {
        headers: authHeaders()
      });
      if (qRes.ok) {
        const qRows = await qRes.json();
        (Array.isArray(qRows) ? qRows : []).forEach(row => {
          downloadedQuestionsMap.set(row.id, Array.isArray(row.questions) ? row.questions : []);
        });
      }
    }

    const prevSession = { ...state.session };
    const prevActiveView = state.activeView;
    const progPayload = (Array.isArray(progRows) && progRows.length && progRows[0].payload) ? progRows[0].payload : {};

    const localNotes = {};
    state.questions.forEach(q => { if (q.note) localNotes[q.id] = q.note; });
    const mergedNotes = { ...localNotes, ...(progPayload.notes || {}) };

    const cMap = new Map();
    const qByCourse = new Map();
    const metaMap = { ...(state.bankMetaMap || {}) };

    // 1) 保留本地尚未同步的脏课程（包括离线新建的课程）
    state.courses.forEach(c => {
      if (dirtyBankIds.has(c.id) && !deletedBankIds.has(c.id)) {
        cMap.set(c.id, c);
        const qs = (localQuestionsByCourse.get(c.id) || []).map(q => ({
          ...sanitizeQuestionItem(q),
          note: mergedNotes[q.id] || q.note || ''
        }));
        qByCourse.set(c.id, qs);
      }
    });

    const sharedUpdates = [];
    // 2) 应用云端课程元数据与（增量下载或本地缓存命中的）题目
    (Array.isArray(remoteMetas) ? remoteMetas : []).forEach(b => {
      const prevMetaForToast = state.bankMetaMap && state.bankMetaMap[b.id];
      const prevCountForToast = (localQuestionsByCourse.get(b.id) || []).length;
      if (deletedBankIds.has(b.id)) return;
      const isOwner = b.owner_id === state.auth.userId;
      metaMap[b.id] = {
        isOwner,
        ownerEmail: b.owner_email || '',
        visibility: b.visibility || 'private',
        shareCode: b.share_code || '',
        classCode: b.class_code || '',
        version: b.version || 1
      };
      if (dirtyBankIds.has(b.id) && isOwner) return;

      const meta = b.course_meta || {};
      cMap.set(b.id, {
        id: b.id,
        name: meta.name || b.id,
        category: meta.category || '专业必修课',
        examDate: meta.examDate || '',
        color: meta.color || 'indigo'
      });

      const rawQs = downloadedQuestionsMap.has(b.id)
        ? downloadedQuestionsMap.get(b.id)
        : (localQuestionsByCourse.get(b.id) || []);
      if (!isOwner && prevMetaForToast && Number(b.version || 1) > Number(prevMetaForToast.version || 0)) {
        const diff = rawQs.length - prevCountForToast;
        const diffStr = diff > 0 ? `+${diff}题` : diff < 0 ? `${diff}题` : `v${b.version}`;
        sharedUpdates.push(`《${meta.name || b.id}》(${diffStr})`);
      }

      const qs = rawQs.map(q => sanitizeQuestionItem({
        ...q,
        courseId: b.id,
        note: mergedNotes[q.id] || q.note || ''
      }));
      qByCourse.set(b.id, qs);
    });

    state.bankMetaMap = metaMap;
    hydrateUserData({
      courses: [...cMap.values()],
      questions: [...qByCourse.values()].flat(),
      bankMetaMap: metaMap,
      records: mergeRecordsMap(state.records, progPayload.records),
      dailyStats: mergeDailyStats(state.dailyStats, progPayload.dailyStats),
      archivedCourses: Array.isArray(progPayload.archivedCourses) ? progPayload.archivedCourses : state.archivedCourses,
      savedSessions: mergeSessionsMap(state.savedSessions, progPayload.savedSessions),
      lastSessionKey: progPayload.lastSessionKey || state.lastSessionKey || null,
      prefs: progPayload.prefs ? { ...state.prefs, ...progPayload.prefs } : state.prefs
    });

    // 保持当前刷题或模考现场不被后台自动拉取打断
    if (prevActiveView === 'practice' && prevSession.key) {
      if (prevSession.isExam && !prevSession.examFinished) {
        state.session = prevSession;
      } else if (state.savedSessions[prevSession.key]) {
        const mergedSess = state.savedSessions[prevSession.key];
        const bestIdx = computeSmartResumeIndex(mergedSess.queue || [], mergedSess);
        state.session = {
          ...state.session,
          ...mergedSess,
          index: Math.max(mergedSess.index || 0, bestIdx),
          showNav: prevSession.showNav,
          showSettings: prevSession.showSettings
        };
      }
    }

    applyTheme();
    kvSet(getActiveStorageKey(), { isLeanPayload: true, ...buildSyncPayload() });
    state.syncStatus = 'synced';
    state.lastSyncError = '';
    if (sharedUpdates.length && typeof showToast === 'function') {
      showToast(`共享题库已同步更新：${sharedUpdates.join('、')}`, 'success');
    }
    if (typeof render === 'function') render();
    try {
      const pendingCode = (localStorage.getItem('uniquiz_pending_share_code') || '').trim().toUpperCase();
      if (pendingCode && state.auth.mode === 'cloud' && state.auth.accessToken) {
        localStorage.removeItem('uniquiz_pending_share_code');
        const matched = await subscribeByShareCode(pendingCode);
        showToast(`已通过分享码 ${pendingCode} 自动添加：${matched.map(x => x.course_name).join('、')}`, 'success');
      }
    } catch (subErr) {
      showToast('分享码自动加入失败：' + (subErr.message || '请检查分享码'), 'error');
    }
  } catch (e) {
    state.syncStatus = 'error';
    state.lastSyncError = e.message || '网络异常';
    if (typeof updateAccountBadge === 'function') updateAccountBadge();
  }
}

async function pushToCloud(silent = true, retried = false, isExiting = false, forceAllBanks = false) {
  if (!hasCloudConfig()) {
    if (!silent) showToast('缺少云端密钥：请切到「云端配置」确认已填写 Anon Key', 'error');
    return;
  }
  if (state.auth.mode !== 'cloud' || !state.auth.accessToken || !state.auth.userId) {
    if (!silent) showToast('云端登录凭证缺失或已过期，请重新登录', 'error');
    return;
  }
  state.syncStatus = 'syncing';
  state.lastSyncError = '';
  if (typeof updateAccountBadge === 'function') updateAccountBadge();

  try {
    if (state.cloudSchema === 'v4_legacy') {
      const bodyStr = JSON.stringify({
        user_id: state.auth.userId,
        email: state.auth.email,
        payload: buildSyncPayload(),
        updated_at: new Date().toISOString()
      });
      const fetchOpts = {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates' }),
        body: bodyStr
      };
      if (isExiting && bodyStr.length < 55000) fetchOpts.keepalive = true;
      const res = await fetch(`${state.cloudConfig.url}/rest/v1/user_study_data?on_conflict=user_id`, fetchOpts);
      if (res.status === 401 && !retried && await refreshCloudTokenIfNeeded()) return pushToCloud(silent, true, isExiting, forceAllBanks);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.syncStatus = 'synced';
      if (typeof updateAccountBadge === 'function') updateAccountBadge();
      if (!silent) showToast('已同步到云端', 'success');
      return;
    }

    // 防整包覆盖保护：若当前标签页尚未拉取过远端进度，推送前先拉取并做细粒度合并
    if (!hasPulledOnceInSession && !isExiting) {
      try {
        const preRes = await fetch(`${state.cloudConfig.url}/rest/v1/user_study_progress?user_id=eq.${encodeURIComponent(state.auth.userId)}&select=payload`, {
          headers: authHeaders()
        });
        if (preRes.ok) {
          const rows = await preRes.json();
          const remoteProg = (Array.isArray(rows) && rows.length && rows[0].payload) ? rows[0].payload : null;
          if (remoteProg) {
            state.records = mergeRecordsMap(state.records, remoteProg.records);
            state.dailyStats = mergeDailyStats(state.dailyStats, remoteProg.dailyStats);
            state.savedSessions = mergeSessionsMap(state.savedSessions, remoteProg.savedSessions);
            if (remoteProg.notes) {
              state.questions.forEach(q => {
                if (!q.note && remoteProg.notes[q.id]) q.note = remoteProg.notes[q.id];
              });
            }
          }
          hasPulledOnceInSession = true;
        }
      } catch (e) {}
    }

    // 1) 同步轻量个人进度
    const progBody = JSON.stringify({
      user_id: state.auth.userId,
      email: state.auth.email,
      payload: buildProgressOnlyPayload(),
      updated_at: new Date().toISOString()
    });
    const progOpts = {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates' }),
      body: progBody
    };
    if (isExiting && progBody.length < 55000) progOpts.keepalive = true;
    const pRes = await fetch(`${state.cloudConfig.url}/rest/v1/user_study_progress?on_conflict=user_id`, progOpts);
    if (pRes.status === 401 && !retried && await refreshCloudTokenIfNeeded()) return pushToCloud(silent, true, isExiting, forceAllBanks);
    if (pRes.status === 404 || pRes.status === 400) {
      state.cloudSchema = 'v4_legacy';
      return pushToCloud(silent, retried, isExiting, forceAllBanks);
    }
    if (!pRes.ok) {
      const txt = await pRes.text().catch(() => '');
      throw new Error(`进度同步失败 HTTP ${pRes.status} ${txt.slice(0, 100)}`);
    }

    // 2) 推送所有被标记为脏的自有课程题库（新建课、编辑课、录题、改题、删题均会触发）
    const targetIds = forceAllBanks
      ? state.courses.filter(c => isCourseOwner(c.id)).map(c => c.id)
      : [...dirtyBankIds].filter(cid => isCourseOwner(cid));

    for (const cid of targetIds) {
      const course = state.courses.find(c => c.id === cid);
      if (!course) {
        dirtyBankIds.delete(cid);
        continue;
      }
      const meta = state.bankMetaMap[cid] || { isOwner: true, visibility: 'private', shareCode: '', classCode: '', version: 0 };
      const nextVer = (meta.version || 0) + 1;
      const cleanQs = state.questions
        .filter(q => q.courseId === cid)
        .map(q => sanitizeQuestionItem({ ...q, note: '' }));

      const bRes = await fetch(`${state.cloudConfig.url}/rest/v1/course_banks?on_conflict=id`, {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json', 'Prefer': 'resolution=merge-duplicates' }),
        body: JSON.stringify({
          id: cid,
          owner_id: state.auth.userId,
          owner_email: state.auth.email,
          course_meta: course,
          questions: cleanQs,
          visibility: meta.visibility || 'private',
          share_code: meta.shareCode || null,
          class_code: meta.classCode || null,
          version: nextVer,
          updated_at: new Date().toISOString()
        })
      });
      if (!bRes.ok) {
        const txt = await bRes.text().catch(() => '');
        throw new Error(`题库《${course.name}》同步失败 HTTP ${bRes.status} ${txt.slice(0, 100)}`);
      }
      state.bankMetaMap[cid] = { ...meta, isOwner: true, ownerEmail: state.auth.email, version: nextVer };
      dirtyBankIds.delete(cid);
    }

    // 3) 处理已删除的自有课程题库（彻底杜绝删课复活）
    for (const cid of [...deletedBankIds]) {
      const delRes = await fetch(`${state.cloudConfig.url}/rest/v1/course_banks?id=eq.${encodeURIComponent(cid)}&owner_id=eq.${encodeURIComponent(state.auth.userId)}`, {
        method: 'DELETE',
        headers: authHeaders()
      });
      if (delRes.ok || delRes.status === 404) {
        deletedBankIds.delete(cid);
      }
    }

    persistDirtyQueue();
    kvSet(getActiveStorageKey(), { isLeanPayload: true, ...buildSyncPayload() });
    state.syncStatus = 'synced';
    state.lastSyncError = '';
    if (typeof updateAccountBadge === 'function') updateAccountBadge();
    if (!silent) showToast('已同步到云端 ✓', 'success');
  } catch (e) {
    state.syncStatus = 'error';
    state.lastSyncError = e.message || '网络异常';
    if (typeof updateAccountBadge === 'function') updateAccountBadge();
    if (!silent) showToast('同步失败：' + state.lastSyncError, 'error');
  }
}

async function subscribeByShareCode(rawCode) {
  const code = (rawCode || '').trim().toUpperCase();
  if (code.length < 3) throw new Error('请输入有效的分享码或班级码');
  if (state.auth.mode !== 'cloud' || !state.auth.accessToken) throw new Error('请先登录云端账号再加入共享课');
  const res = await fetch(`${state.cloudConfig.url}/rest/v1/rpc/subscribe_by_code`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ p_code: code })
  });
  if (res.status === 401 && await refreshCloudTokenIfNeeded()) return subscribeByShareCode(rawCode);
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    let msg = '';
    try {
      const parsed = JSON.parse(txt);
      msg = parsed.message || parsed.error_description || parsed.hint || parsed.details || '';
    } catch (_) {
      msg = txt;
    }
    if (txt.includes('Could not find the function') || (txt.includes('subscribe_by_code') && txt.includes('schema cache'))) {
      throw new Error('云端尚未升级 V5 共享函数，请先在「云端配置」复制 V5 升级 SQL 到 Supabase 执行');
    }
    throw new Error(msg ? `加入失败 (${res.status})：${msg}` : `加入失败 (${res.status})`);
  }
  const matched = await res.json();
  if (!Array.isArray(matched) || !matched.length) {
    throw new Error(`未找到分享码/班级码为「${code}」的共享课程`);
  }
  await pullFromCloud();
  return matched;
}

async function unsubscribeSharedBank(bankId) {
  if (state.auth.mode === 'cloud' && state.auth.accessToken && state.cloudSchema === 'v5') {
    await fetch(`${state.cloudConfig.url}/rest/v1/user_subscriptions?user_id=eq.${encodeURIComponent(state.auth.userId)}&bank_id=eq.${encodeURIComponent(bankId)}`, {
      method: 'DELETE',
      headers: authHeaders()
    }).catch(() => {});
  }
  state.courses = state.courses.filter(c => c.id !== bankId);
  state.questions = state.questions.filter(q => q.courseId !== bankId);
  delete state.bankMetaMap[bankId];
  saveState();
  if (typeof render === 'function') render();
  showToast('已取消订阅该共享课程', 'info');
}

// 将只读订阅的共享课程一键克隆为个人可自由编辑的私有副本
function cloneSharedCourseToPrivate(sourceCourseId) {
  const srcCourse = state.courses.find(c => c.id === sourceCourseId);
  if (!srcCourse) return null;
  const newCid = uid('c');
  const clonedCourse = {
    ...srcCourse,
    id: newCid,
    name: `${srcCourse.name}（个人副本）`
  };
  const srcQs = state.questions.filter(q => q.courseId === sourceCourseId);
  const idMap = new Map();
  const clonedQs = srcQs.map(q => {
    const nqid = uid('q');
    idMap.set(q.id, nqid);
    return {
      ...JSON.parse(JSON.stringify(q)),
      id: nqid,
      courseId: newCid,
      source: '共享课克隆副本'
    };
  });

  // 同步继承原题的个人做题记录
  idMap.forEach((nqid, oldQid) => {
    if (state.records[oldQid]) {
      state.records[nqid] = { ...state.records[oldQid] };
    }
  });

  state.courses.unshift(clonedCourse);
  state.questions = [...clonedQs, ...state.questions];
  state.bankMetaMap[newCid] = {
    isOwner: true,
    ownerEmail: state.auth.email || '',
    visibility: 'private',
    shareCode: '',
    classCode: '',
    version: 0
  };
  markBankDirty(newCid);
  saveState();
  return { course: clonedCourse, idMap };
}

// 从仓库本地 ./data/ 目录一键按需导入预置公共题库
async function importPresetDataBanks() {
  const res = await fetch('./data/courses.json');
  if (!res.ok) throw new Error('未检测到预置题库目录 ./data/courses.json');
  const courses = await res.json();
  if (!Array.isArray(courses) || !courses.length) throw new Error('预置课程清单为空');

  let addedCourses = 0;
  let addedQuestions = 0;
  const existingCids = new Set(state.courses.map(c => c.id));
  const normStem = s => String(s || '').replace(/\s+/g, '').toLowerCase();
  const existingQKeys = new Set(state.questions.map(q => `${q.courseId}||${normStem(q.stem)}`));

  for (const c of courses) {
    if (!c || !c.id) continue;
    // 为避免多用户云端 course_banks 主键冲突，生成账号专属课程 ID
    const targetCourse = state.courses.find(x => x.name === c.name && isCourseOwner(x.id));
    let cid = targetCourse ? targetCourse.id : (existingCids.has(c.id) ? uid('c') : uid('c_' + c.id.replace(/^c_/, '')));
    if (!targetCourse) {
      state.courses.push({
        id: cid,
        name: c.name,
        category: c.category || '专业必修课',
        examDate: c.examDate || '',
        color: c.color || 'indigo'
      });
      state.bankMetaMap[cid] = { isOwner: true, visibility: 'private', shareCode: '', classCode: '', version: 0 };
      existingCids.add(cid);
      addedCourses += 1;
    }

    try {
      const qRes = await fetch(`./data/${c.id}.json`);
      if (qRes.ok) {
        const qs = await qRes.json();
        (Array.isArray(qs) ? qs : []).forEach(item => {
          const stem = String(item.stem || '').trim();
          if (!stem) return;
          const dk = `${cid}||${normStem(stem)}`;
          if (existingQKeys.has(dk)) return;
          existingQKeys.add(dk);
          state.questions.push(sanitizeQuestionItem({
            ...item,
            id: uid('q'),
            courseId: cid
          }));
          addedQuestions += 1;
        });
      }
    } catch (e) {}
    markBankDirty(cid);
  }

  saveState();
  return { addedCourses, addedQuestions };
}

function scheduleCloudSync() {
  if (state.auth.mode !== 'cloud' || !hasCloudConfig()) return;
  clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(() => { pushToCloud(true); }, 600);
}

// 模考与普通刷题均实时持久化，防止意外刷新或后台杀进程丢卷
function persistCurrentSession() {
  if (state.session && state.session.key && state.session.queue && state.session.queue.length) {
    if (state.session.isExam && state.session.examFinished) {
      // 已交卷的模考移除未完成标记
      delete state.savedSessions[state.session.key];
      if (state.lastSessionKey === state.session.key) state.lastSessionKey = null;
      return;
    }
    state.savedSessions[state.session.key] = {
      key: state.session.key,
      title: state.session.title,
      queue: state.session.queue,
      index: state.session.index,
      studyMode: state.session.studyMode,
      shuffleOptions: state.session.shuffleOptions,
      isExam: Boolean(state.session.isExam),
      examDurationSec: state.session.examDurationSec || 0,
      examRemainingSec: state.session.examRemainingSec || 0,
      examDeadlineAt: state.session.examDeadlineAt || null,
      examFinished: Boolean(state.session.examFinished),
      examStartedAt: state.session.examStartedAt || null,
      answers: state.session.answers,
      updatedAt: Date.now()
    };
    state.lastSessionKey = state.session.key;
  }
}

function saveState() {
  persistCurrentSession();
  kvSet(getActiveStorageKey(), { isLeanPayload: true, ...buildSyncPayload() });
  scheduleCloudSync();
}

// ==================== 题目与间隔重复（SRS 与错题本解耦） ====================
function calcStreakDays() {
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const k = todayKey(-i);
    const st = state.dailyStats[k];
    if (st && st.count > 0) streak += 1;
    else if (i === 0) continue;
    else break;
  }
  return streak;
}

function getQuestionModule(q) {
  if (q && (q.module === 'choice' || q.module === 'other')) return q.module;
  return (q && (q.type === 'single_choice' || q.type === 'multi_choice')) ? 'choice' : 'other';
}

function matchesModule(q, mod) {
  return !mod || mod === 'all' || getQuestionModule(q) === mod;
}

function getCourseById(id) {
  return state.courses.find(c => c.id === id) || { id, name: '未分类课程', category: '其他', color: 'slate' };
}

function getRecord(qid) {
  return state.records[qid] || {
    attempts: 0, correctCount: 0, wrongCount: 0,
    inWrongBook: false, favorite: false, flagged: false, lastResult: null,
    easeFactor: 2.5, intervalDays: 0, repetitions: 0, nextReviewAt: 0, updatedAt: 0
  };
}

// 修复 SRS 与错题本耦合死循环：按真实到期时间 nextReviewAt 判断今日是否应复习
function isDueForReview(qid) {
  const rec = getRecord(qid);
  if (rec.attempts <= 0 && !rec.inWrongBook) return false;
  if (rec.nextReviewAt && rec.nextReviewAt > 0) {
    return rec.nextReviewAt <= Date.now();
  }
  // 兼容旧数据：在错题本但尚未生成 nextReviewAt 的题目立即安排复习
  return Boolean(rec.inWrongBook);
}

function applySrsUpdate(rec, quality) {
  const dayMs = 24 * 60 * 60 * 1000;
  let ef = rec.easeFactor || 2.5;
  let reps = rec.repetitions || 0;
  let interval = rec.intervalDays || 0;
  if (quality < 3) {
    reps = 0;
    interval = 0;
    rec.inWrongBook = true;
    rec.nextReviewAt = Date.now(); // 答错留在今日待复习
  } else {
    if (reps === 0) interval = quality === 5 ? 3 : 1;
    else if (reps === 1) interval = quality === 5 ? 6 : 3;
    else interval = Math.max(1, Math.round(interval * ef * (quality === 3 ? 0.8 : quality === 5 ? 1.25 : 1)));
    reps += 1;
    ef = Math.max(1.3, ef + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
    rec.nextReviewAt = Date.now() + interval * dayMs;
    const targetStreak = typeof state.prefs.wrongClearStreak === 'number'
      ? state.prefs.wrongClearStreak
      : (state.prefs.removeWrongOnCorrect ? 1 : 2);
    if (rec.inWrongBook && targetStreak > 0 && reps >= targetStreak) {
      rec.inWrongBook = false;
      if (typeof showToast === 'function') {
        showToast(`已连续答对 ${reps} 次，自动移出错题本`, 'success');
      }
    }
  }
  rec.easeFactor = Number(ef.toFixed(2));
  rec.repetitions = reps;
  rec.intervalDays = interval;
  rec.updatedAt = Date.now();
}

// ==================== 练习与科学模考会话引擎 ====================
function stopTimers() {
  if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }
  if (examInterval) { clearInterval(examInterval); examInterval = null; }
  state.session.autoNextPending = false;
}

function cancelAutoNext() {
  if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }
  if (state.session.autoNextPending) {
    state.session.autoNextPending = false;
    if (typeof render === 'function') render();
  }
}

function computeSmartResumeIndex(queue, savedSession) {
  if (!queue || !queue.length) return 0;
  const savedIdx = savedSession && typeof savedSession.index === 'number' ? savedSession.index : 0;
  const savedAns = (savedSession && savedSession.answers) || {};
  const firstUnattempted = queue.findIndex(id => {
    const inSess = savedAns[id] && savedAns[id].submitted;
    const inRec = getRecord(id).attempts > 0;
    return !inSess && !inRec;
  });
  if (savedSession && (savedIdx > 0 || Object.keys(savedAns).length > 0)) {
    const curId = queue[Math.min(savedIdx, queue.length - 1)];
    const curDone = (savedAns[curId] && savedAns[curId].submitted) || getRecord(curId).attempts > 0;
    if (curDone && firstUnattempted > savedIdx) return firstUnattempted;
    return Math.min(savedIdx, queue.length - 1);
  }
  if (firstUnattempted > 0) return firstUnattempted;
  if (firstUnattempted === -1) return queue.length - 1;
  return 0;
}

function startSession(questionIds, title, studyMode = false, sessionKey = null, forceReset = false) {
  stopTimers();
  if (!questionIds.length) {
    showToast('当前筛选条件下没有题目', 'error');
    return;
  }
  const key = sessionKey || ('custom:' + title);
  const existing = !forceReset && state.savedSessions[key];
  const validIds = new Set(questionIds);

  if (!forceReset) {
    let mergedQueue = [...questionIds];
    let baseAnswers = {};
    if (existing && Array.isArray(existing.queue) && existing.queue.length) {
      const keptQueue = existing.queue.filter(id => validIds.has(id));
      const keptSet = new Set(keptQueue);
      mergedQueue = [...keptQueue, ...questionIds.filter(id => !keptSet.has(id))];
      baseAnswers = { ...(existing.answers || {}) };
    }
    const resumeIdx = computeSmartResumeIndex(mergedQueue, existing);
    state.session = {
      key, title, queue: mergedQueue,
      index: resumeIdx,
      studyMode,
      shuffleOptions: existing ? (existing.shuffleOptions ?? state.session.shuffleOptions) : state.session.shuffleOptions,
      showNav: false, showSettings: false, slideDir: '', sessionCompleted: false, autoNextPending: false,
      isExam: false, examDurationSec: 0, examRemainingSec: 0, examDeadlineAt: null, examFinished: false, examStartedAt: null,
      answers: baseAnswers
    };
    questionShownAt = Date.now();
    saveState();
    state.activeView = 'practice';
    if (typeof render === 'function') render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  state.session = {
    key, title, queue: [...questionIds], index: 0,
    studyMode, shuffleOptions: state.session.shuffleOptions,
    showNav: false, showSettings: false, slideDir: '', sessionCompleted: false, autoNextPending: false,
    isExam: false, examDurationSec: 0, examRemainingSec: 0, examDeadlineAt: null, examFinished: false, examStartedAt: null,
    answers: {},
    resetAt: Date.now()
  };
  if (state.savedSessions[key]) {
    state.savedSessions[key] = { ...state.session, updatedAt: Date.now() };
  }
  questionShownAt = Date.now();
  saveState();
  state.activeView = 'practice';
  if (typeof render === 'function') render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function getOptionOrder(q, ansState) {
  if (!q.options || !q.options.length) return [];
  if (ansState.optionOrder && ansState.optionOrder.length === q.options.length) return ansState.optionOrder;
  const order = q.options.map((_, i) => i);
  if (state.session.shuffleOptions && (q.type === 'single_choice' || q.type === 'multi_choice')) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  ansState.optionOrder = order;
  return order;
}

function ensureSessionAnswer(qid) {
  if (!state.session.answers[qid]) {
    state.session.answers[qid] = {
      submitted: false, isCorrect: null, userChoice: [], userBlanks: [],
      userText: '', selfGrade: null, optionOrder: null,
      eliminated: [], checkedKeyPoints: [], revealedFlashcard: false, durationSec: 0, justGraded: false
    };
  }
  const a = state.session.answers[qid];
  if (!Array.isArray(a.eliminated)) a.eliminated = [];
  if (!Array.isArray(a.checkedKeyPoints)) a.checkedKeyPoints = [];
  return a;
}

function recordOutcome(qid, isCorrect, qualityOverride = null) {
  const rec = getRecord(qid);
  rec.attempts += 1;
  if (isCorrect) {
    rec.correctCount += 1;
    rec.lastResult = 'correct';
    applySrsUpdate(rec, qualityOverride || 4);
  } else {
    rec.wrongCount += 1;
    rec.inWrongBook = true;
    rec.lastResult = 'wrong';
    applySrsUpdate(rec, qualityOverride || 1);
  }
  state.records[qid] = rec;

  const tk = todayKey(0);
  if (!state.dailyStats[tk]) state.dailyStats[tk] = { count: 0, correct: 0 };
  state.dailyStats[tk].count += 1;
  if (isCorrect) state.dailyStats[tk].correct += 1;

  saveState();
  if (typeof updateNavBadges === 'function') updateNavBadges();
}

function resumeExamTimerIfNeeded() {
  if (examInterval) { clearInterval(examInterval); examInterval = null; }
  if (!state.session || !state.session.isExam || state.session.examFinished) return;

  const tick = () => {
    if (!state.session.isExam || state.session.examFinished) {
      clearInterval(examInterval);
      examInterval = null;
      return;
    }
    if (state.session.examDeadlineAt) {
      state.session.examRemainingSec = Math.max(0, Math.round((state.session.examDeadlineAt - Date.now()) / 1000));
    } else {
      state.session.examRemainingSec = Math.max(0, (state.session.examRemainingSec || 0) - 1);
    }
    const el = document.getElementById('exam-timer-text');
    if (el) el.textContent = formatSec(state.session.examRemainingSec);
    if (state.session.examRemainingSec <= 0) {
      finishMockExam();
    }
  };

  tick();
  examInterval = setInterval(tick, 1000);
}

// 按题型分层均衡抽样组卷
function sampleStratifiedQuestions(pool, targetCount) {
  if (pool.length <= targetCount) {
    const copy = [...pool];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  const buckets = new Map();
  pool.forEach(q => {
    const t = q.type || 'single_choice';
    if (!buckets.has(t)) buckets.set(t, []);
    buckets.get(t).push(q);
  });

  // 打乱每个题型桶
  buckets.forEach(arr => {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  });

  const picked = [];
  const leftovers = [];
  const total = pool.length;
  buckets.forEach((arr) => {
    const quota = Math.min(arr.length, Math.max(1, Math.round((arr.length / total) * targetCount)));
    picked.push(...arr.slice(0, quota));
    leftovers.push(...arr.slice(quota));
  });

  // 裁剪或补齐到精确题数，并按单选->多选->判断->填空->简答标准试卷顺序排列
  if (picked.length > targetCount) {
    picked.length = targetCount;
  } else if (picked.length < targetCount) {
    for (let i = leftovers.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [leftovers[i], leftovers[j]] = [leftovers[j], leftovers[i]];
    }
    picked.push(...leftovers.slice(0, targetCount - picked.length));
  }

  const typeOrder = { single_choice: 1, multi_choice: 2, true_false: 3, fill_blank: 4, short_answer: 5 };
  picked.sort((a, b) => (typeOrder[a.type] || 9) - (typeOrder[b.type] || 9));
  return picked;
}

function startMockExam(courseId, count = 30, minutes = 40, objectiveOnly = true) {
  stopTimers();
  let pool = state.questions.filter(q => courseId === 'all' || q.courseId === courseId);
  if (objectiveOnly) {
    const objPool = pool.filter(q => q.type !== 'short_answer');
    if (objPool.length > 0) pool = objPool;
    else showToast('该课程仅有简答题，已自动切换为全题型卷', 'info');
  }
  if (!pool.length) {
    showToast('当前课程暂无题目', 'error');
    return;
  }

  const picked = sampleStratifiedQuestions(pool, Math.min(count, pool.length)).map(q => q.id);
  const cName = courseId === 'all' ? '全科综合' : getCourseById(courseId).name;
  const durSec = minutes * 60;
  const now = Date.now();

  state.session = {
    key: 'exam:' + now,
    title: `${cName} · 模考 (${picked.length}题)`,
    queue: picked,
    index: 0,
    studyMode: false,
    shuffleOptions: true,
    showNav: false,
    showSettings: false,
    slideDir: '',
    sessionCompleted: false,
    autoNextPending: false,
    isExam: true,
    examDurationSec: durSec,
    examRemainingSec: durSec,
    examDeadlineAt: now + durSec * 1000,
    examFinished: false,
    examStartedAt: now,
    answers: {}
  };
  questionShownAt = now;
  saveState();
  state.activeView = 'practice';
  resumeExamTimerIfNeeded();
  if (typeof render === 'function') render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// 客观题精确判分；简答题不再“随便填个 1 就判满分”污染正确率！
function gradeQuestionSilent(q, ans) {
  if (q.type === 'single_choice' || q.type === 'multi_choice' || q.type === 'true_false') {
    if (!ans.userChoice || !ans.userChoice.length) return false;
    const u = [...ans.userChoice].sort((a, b) => a - b);
    const k = [...q.answer].sort((a, b) => a - b);
    return u.length === k.length && u.every((v, i) => v === k[i]);
  } else if (q.type === 'fill_blank') {
    if (!q.answer || !q.answer.length) return false;
    for (let i = 0; i < q.answer.length; i++) {
      const acc = (Array.isArray(q.answer[i]) ? q.answer[i] : [q.answer[i]]).map(normalizeBlank);
      if (!acc.includes(normalizeBlank((ans.userBlanks || [])[i]))) return false;
    }
    return true;
  }
  // 简答题：若已手动自评则按自评结果，否则返回 null（待自评，不乱判满分）
  if (ans.selfGrade) return ans.selfGrade === 'mastered';
  if (!ans.userText || !ans.userText.trim()) return false;
  return null;
}

function finishMockExam() {
  stopTimers();
  state.session.examFinished = true;
  if (state.session.examDeadlineAt) {
    state.session.examRemainingSec = Math.max(0, Math.round((state.session.examDeadlineAt - Date.now()) / 1000));
  }
  state.session.queue.forEach(qid => {
    const q = state.questions.find(x => x.id === qid);
    if (!q) return;
    const ans = ensureSessionAnswer(qid);
    const ok = gradeQuestionSilent(q, ans);
    ans.submitted = true;
    ans.isCorrect = ok;
    // 仅对明确判出对错的题目计入全局正确率与错题本；待自评简答题留给考生在报告页复盘自评
    if (ok === true || ok === false) {
      recordOutcome(qid, ok);
    }
  });
  saveState();
  if (typeof render === 'function') render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
