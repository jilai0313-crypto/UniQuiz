// ==================== 导航栏、总览仪表盘与沉浸刷题/模考核心视图 ====================

function updateAccountBadge() {
  const lbl = document.getElementById('nav-account-label');
  const btn = document.getElementById('btn-account-entry');
  const dot = document.getElementById('nav-sync-dot');
  if (!btn) return;
  btn.className = 'header-glass-circle transition';
  if (state.auth && state.auth.email) {
    const customName = (state.prefs && state.prefs.displayName) ? String(state.prefs.displayName).trim() : '';
    if (lbl) lbl.textContent = customName || '我的';
    const syncText = state.auth.mode === 'cloud'
      ? ((typeof navigator !== 'undefined' && navigator.onLine === false) || state.syncStatus === 'error'
          ? '云端离线/异常'
          : state.syncStatus === 'syncing' ? '云端同步中' : '云端已连接')
      : '本地模式';
    btn.title = `${customName ? customName + ' · ' : ''}${state.auth.email}（${syncText}）`;
    if (dot) {
      if (state.auth.mode === 'cloud') {
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        const dotState = isOffline || state.syncStatus === 'error'
          ? 'dot-error'
          : state.syncStatus === 'syncing'
            ? 'dot-syncing animate-pulse'
            : 'dot-online';
        dot.className = `nav-sync-dot-live ${dotState}`;
      } else {
        dot.className = 'hidden';
      }
    }
  } else {
    if (lbl) lbl.textContent = '登录';
    btn.title = '登录或注册账号';
    if (dot) dot.className = 'hidden';
  }
}

function updateNavBadges() {
  updateAccountBadge();
  const isLoggedIn = Boolean(state.auth && state.auth.email) || state.demoMode;
  const wrongCount = state.questions.filter(q => getRecord(q.id).inWrongBook).length;

  ['nav-wrong-badge', 'mob-nav-wrong-badge'].forEach(id => {
    const badge = document.getElementById(id);
    if (badge) {
      if (wrongCount > 0) {
        badge.textContent = String(wrongCount);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }
  });

  document.querySelectorAll('#main-nav .nav-btn').forEach(btn => {
    const active = btn.dataset.nav === state.activeView;
    btn.className = `nav-btn px-3 py-1.5 rounded-lg text-sm font-medium transition flex items-center gap-1.5 ${
      active ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
    }`;
  });

  document.querySelectorAll('#mobile-bottom-nav .mob-nav-btn').forEach(btn => {
    const active = btn.dataset.nav === state.activeView;
    btn.className = `mob-nav-btn flex-1 py-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition relative ${
      active ? 'text-indigo-600' : 'text-slate-500'
    }`;
  });

  const hideBars = state.activeView === 'practice' && state.prefs.focusMode;
  const header = document.getElementById('global-header');
  if (header) {
    header.classList.toggle('hidden', hideBars);
    const appRootEl = document.getElementById('app-root');
    if (appRootEl) {
      appRootEl.style.paddingTop = hideBars ? 'calc(1.25rem + env(safe-area-inset-top, 0px))' : '';
    }
  }
  const mobNav = document.getElementById('mobile-bottom-nav');
  if (mobNav) {
    mobNav.classList.toggle('hidden', hideBars || !isLoggedIn);
  }
}

function renderDemoBanner() {
  return `
    <div class="mb-4 px-4 py-2.5 rounded-2xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div class="flex items-center gap-2 text-indigo-800 font-medium">
        <i data-lucide="sparkles" class="w-4 h-4 text-indigo-600 shrink-0"></i>
        <span>当前为「示例预览模式」（含 2 道演示题），登录云端账号即可加载个人题库与班级共享课。</span>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" id="btn-demo-login" class="px-3 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold">登录云端</button>
        <button type="button" id="btn-demo-exit" class="px-2.5 py-1 rounded-xl bg-white border border-indigo-200 text-indigo-700 font-medium">退出示例</button>
      </div>
    </div>
  `;
}

function bindDemoBannerEvents() {
  const l = document.getElementById('btn-demo-login');
  if (l) l.addEventListener('click', () => openAuthModal('login'));
  const ex = document.getElementById('btn-demo-exit');
  if (ex) ex.addEventListener('click', () => {
    state.demoMode = false;
    state.courses = [];
    state.questions = [];
    render();
  });
}

function renderWelcomeGate() {
  return `
    <div class="min-h-[74vh] flex items-center justify-center py-6 fade-in">
      <div class="w-full max-w-lg bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-sm text-center space-y-6">
        <div class="mx-auto w-14 h-14 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/20">
          <i data-lucide="graduation-cap" class="w-7 h-7"></i>
        </div>
        <div class="space-y-2">
          <h1 class="text-2xl font-bold tracking-tight text-slate-900">UniQuiz · 大学智能刷题空间 <span class="text-sm font-semibold text-indigo-600">Pro</span></h1>
          <p class="text-sm text-slate-500 leading-relaxed">多端自动同步、断网离线秒开；支持班级共享题库、手写演草板与 AI 错因解析。</p>
        </div>
        <div class="grid grid-cols-3 gap-2 text-left">
          <div class="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div class="text-xs font-bold text-slate-800">离线大容量</div>
            <div class="text-[11px] text-slate-500 mt-0.5">本机离线缓存，无网也能刷</div>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div class="text-xs font-bold text-slate-800">班级增量共享</div>
            <div class="text-[11px] text-slate-500 mt-0.5">班级码一键加入，支持克隆副本</div>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div class="text-xs font-bold text-slate-800">AI 助教闭环</div>
            <div class="text-[11px] text-slate-500 mt-0.5">一键乱序导题与错因深度剖析</div>
          </div>
        </div>
        <div class="space-y-2.5 pt-1">
          <button type="button" id="btn-welcome-login" class="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition flex items-center justify-center gap-2">
            <i data-lucide="log-in" class="w-4 h-4"></i> 登录 / 注册我的账号
          </button>
          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" id="btn-welcome-template" class="py-2.5 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition flex items-center justify-center gap-1.5">
              <i data-lucide="file-json" class="w-3.5 h-3.5"></i> 查看题库导入示例
            </button>
            <button type="button" id="btn-welcome-demo" class="py-2.5 px-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition flex items-center justify-center gap-1.5">
              <i data-lucide="play-circle" class="w-3.5 h-3.5"></i> 体验 2 题交互示例
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindWelcomeEvents() {
  document.getElementById('btn-welcome-login')?.addEventListener('click', () => openAuthModal('login'));
  document.getElementById('btn-welcome-template')?.addEventListener('click', () => openTemplateModal());
  document.getElementById('btn-welcome-demo')?.addEventListener('click', () => {
    state.demoMode = true;
    state.courses = [JSON.parse(JSON.stringify(SAMPLE_TEMPLATE_BUNDLE.course))];
    state.questions = JSON.parse(JSON.stringify(SAMPLE_TEMPLATE_BUNDLE.questions));
    state.activeView = 'dashboard';
    render();
  });
}

// ==================== 视图 1：课程总览 ====================
function getSortedCourses(courses) {
  const order = Array.isArray(state.prefs && state.prefs.courseOrder) ? state.prefs.courseOrder : [];
  if (!order.length) return [...courses];
  const rank = new Map(order.map((id, idx) => [id, idx]));
  return [...courses].sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : 999999;
    const rb = rank.has(b.id) ? rank.get(b.id) : 999999;
    if (ra !== rb) return ra - rb;
    return 0;
  });
}

function renderDashboard() {
  const totalQ = state.questions.length;
  const attemptedQ = state.questions.filter(q => getRecord(q.id).attempts > 0).length;
  const totalAttempts = Object.values(state.records).reduce((s, r) => s + (r.attempts || 0), 0);
  const totalCorrect = Object.values(state.records).reduce((s, r) => s + (r.correctCount || 0), 0);
  const accuracy = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
  const wrongCount = state.questions.filter(q => getRecord(q.id).inWrongBook).length;

  const todayStat = state.dailyStats[todayKey(0)] || { count: 0, correct: 0 };
  const goal = state.prefs.dailyGoal || 30;
  const goalPct = Math.min(100, Math.round((todayStat.count / goal) * 100));
  const streak = calcStreakDays();
  const heatmapCells = [];
  for (let i = 29; i >= 0; i--) {
    const dk = todayKey(-i);
    const cnt = (state.dailyStats[dk] && state.dailyStats[dk].count) || 0;
    const lvl = cnt === 0 ? 'bg-slate-200 dark:bg-slate-800'
      : cnt < 10 ? 'bg-emerald-200 dark:bg-emerald-900'
      : cnt < 25 ? 'bg-emerald-400 dark:bg-emerald-700'
      : 'bg-emerald-600 dark:bg-emerald-500';
    heatmapCells.push(`<span title="${dk}: ${cnt} 题" class="w-3 h-3 rounded-[4px] ${lvl}"></span>`);
  }

  const lastSess = state.lastSessionKey ? state.savedSessions[state.lastSessionKey] : null;
  let resumeBannerHtml = '';
  if (lastSess && lastSess.queue && lastSess.queue.length) {
    const isOngoingExam = lastSess.isExam && !lastSess.examFinished;
    const remSec = isOngoingExam && lastSess.examDeadlineAt
      ? Math.max(0, Math.round((lastSess.examDeadlineAt - Date.now()) / 1000))
      : 0;
    resumeBannerHtml = `
      <div class="${isOngoingExam ? 'bg-slate-900 border border-amber-400/50' : 'bg-indigo-600'} text-white apple-card p-3.5 shadow-sm flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="w-9 h-9 apple-pill bg-white/15 flex items-center justify-center shrink-0">
            <i data-lucide="${isOngoingExam ? 'timer' : 'history'}" class="w-4 h-4"></i>
          </div>
          <div class="min-w-0">
            <div class="text-[11px] ${isOngoingExam ? 'text-amber-300 font-semibold' : 'text-indigo-100'}">${isOngoingExam ? `正在进行中的限时模考（剩余 ${formatSec(remSec)}）` : '上次刷题进度已自动缓存'}</div>
            <div class="font-bold text-sm truncate">${escapeHtml(lastSess.title)} · 第 ${(lastSess.index || 0) + 1}/${lastSess.queue.length} 题</div>
          </div>
        </div>
        <button type="button" id="btn-resume-last" class="px-4 py-2 apple-pill bg-white ${isOngoingExam ? 'text-slate-900' : 'text-indigo-700'} hover:bg-indigo-50 text-xs font-bold transition shadow-sm shrink-0">${isOngoingExam ? '返回考场' : '继续答题'}</button>
      </div>
    `;
  }

  const availableChapters = [...new Set(
    state.questions
      .filter(q => state.dashFilter.courseId === 'all' || q.courseId === state.dashFilter.courseId)
      .map(q => q.chapter).filter(Boolean)
  )];
  if (state.dashFilter.chapter !== 'all' && !availableChapters.includes(state.dashFilter.chapter)) state.dashFilter.chapter = 'all';

  const baseDashQs = state.questions.filter(q => {
    if (state.dashFilter.courseId !== 'all' && q.courseId !== state.dashFilter.courseId) return false;
    if (state.dashFilter.chapter !== 'all' && q.chapter !== state.dashFilter.chapter) return false;
    if (state.dashFilter.onlyUnattempted && getRecord(q.id).attempts > 0) return false;
    return true;
  });
  const dashChoiceCount = baseDashQs.filter(q => getQuestionModule(q) === 'choice').length;
  const dashOtherCount = baseDashQs.length - dashChoiceCount;
  const filteredQs = baseDashQs.filter(q => {
    if (!matchesModule(q, state.dashFilter.module)) return false;
    if (state.dashFilter.type !== 'all' && q.type !== state.dashFilter.type) return false;
    return true;
  });

  const dueIds = state.questions.filter(q => isDueForReview(q.id)).map(q => q.id);
  const sortedCourses = getSortedCourses(state.courses);
  const visibleCourses = sortedCourses.filter(c => state.showArchivedCourses || !state.archivedCourses.includes(c.id));
  const archivedCount = state.courses.length - state.courses.filter(c => !state.archivedCourses.includes(c.id)).length;

  const COLLAPSE_LIMIT = 3;
  const hasMoreCourses = visibleCourses.length > COLLAPSE_LIMIT;
  const displayedCourses = (hasMoreCourses && !state.coursesExpanded) ? visibleCourses.slice(0, COLLAPSE_LIMIT) : visibleCourses;

  const courseCards = displayedCourses.map((c, idx) => {
    const isArch = state.archivedCourses.includes(c.id);
    const cQs = (typeof StoreIndex !== 'undefined') ? StoreIndex.getCourseQuestions(c.id) : state.questions.filter(q => q.courseId === c.id);
    const typeSum = (typeof StoreIndex !== 'undefined') ? StoreIndex.getCourseTypeSummary(c.id) : { subTypeCount: 0, total: cQs.length };
    const cDone = cQs.filter(q => getRecord(q.id).lastResult === 'correct').length;
    const pct = cQs.length ? Math.round((cDone / cQs.length) * 100) : 0;
    const days = daysUntil(c.examDate);
    const savedC = state.savedSessions['course:' + c.id];
    const cIds = cQs.map(q => q.id);
    const cAttempted = cQs.filter(q => getRecord(q.id).attempts > 0).length;
    const resumeIdx = computeSmartResumeIndex(cIds, savedC);
    const hasProg = cAttempted > 0 || (savedC && (savedC.index > 0 || Object.keys(savedC.answers || {}).length > 0));
    const btnLabel = hasProg ? `继续 (${resumeIdx + 1}/${cQs.length})` : `开始刷题 (${cQs.length})`;

    const bm = state.bankMetaMap && state.bankMetaMap[c.id];
    const metaParts = [];
    if (idx === 0) metaParts.push('已置顶');
    if (bm && bm.isOwner === false) metaParts.push('班级共享');
    else if (bm && bm.visibility === 'code') metaParts.push(bm.classCode || bm.shareCode || '共享中');
    if (days !== null) metaParts.push(days >= 0 ? `距考 ${days} 天` : '已结课');
    metaParts.push(`掌握 ${pct}%`);

    return `
      <div data-course-card="${c.id}" class="bg-white apple-card border ${idx === 0 ? 'border-indigo-300/80' : 'border-slate-200/80'} p-4 shadow-sm hover:shadow-md transition flex flex-col gap-3 ${isArch ? 'opacity-60' : ''}">
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-start gap-1.5 min-w-0 flex-1">
            <button type="button" data-course-drag="${c.id}" title="拖动排序" class="course-drag-handle p-0.5 mt-0.5 text-slate-300 hover:text-slate-500 shrink-0">
              <i data-lucide="grip-vertical" class="w-4 h-4"></i>
            </button>
            <div class="min-w-0 flex-1">
              <h3 class="font-semibold text-slate-900 text-[15px] leading-snug truncate">${escapeHtml(c.name)}</h3>
              <div class="text-[11.5px] text-slate-400 truncate mt-0.5 tabular-nums">${escapeHtml(metaParts.join(' · '))}</div>
            </div>
          </div>
          <button type="button" data-course-more="${c.id}" title="更多操作" class="w-7 h-7 apple-pill flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition shrink-0">
            <i data-lucide="more-horizontal" class="w-4 h-4"></i>
          </button>
        </div>

        <div class="grid grid-cols-2 gap-2">
          <button type="button" data-course-type-sheet="${c.id}" ${cQs.length ? '' : 'disabled'} class="py-2.5 px-3 apple-inner bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 text-xs font-semibold transition flex items-center justify-center gap-1 truncate">
            <i data-lucide="layers" class="w-3.5 h-3.5 text-indigo-600 shrink-0"></i>
            <span class="truncate">按题型 (${typeSum.subTypeCount}类)</span>
          </button>
          <button type="button" data-course-practice="${c.id}" ${cQs.length ? '' : 'disabled'} class="py-2.5 px-3 apple-inner bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold transition truncate">
            ${btnLabel}
          </button>
        </div>

        <div class="flex items-center justify-between pt-2 border-t border-slate-100 text-[12px]">
          <button type="button" data-course-study="${c.id}" class="inline-flex items-center gap-1 text-slate-500 hover:text-indigo-600 font-medium transition">
            <i data-lucide="book-open" class="w-3.5 h-3.5"></i><span>背题模式</span>
          </button>
          <button type="button" data-course-pin="${c.id}" class="inline-flex items-center gap-1 ${idx === 0 ? 'text-amber-600 font-semibold' : 'text-slate-400 hover:text-amber-600 font-medium'} transition">
            <i data-lucide="pin" class="w-3.5 h-3.5"></i><span>${idx === 0 ? '已置顶' : '置顶'}</span>
          </button>
        </div>
      </div>
    `;
  }).join('');

  if (!state.courses.some(c => c.id === state.diagCourseId) && state.courses[0]) {
    state.diagCourseId = state.courses[0].id;
  }
  const diagQs = state.questions.filter(q => q.courseId === state.diagCourseId);
  const chapMap = new Map();
  diagQs.forEach(q => {
    const ch = q.chapter || '未分章节';
    if (!chapMap.has(ch)) chapMap.set(ch, { name: ch, total: 0, attempted: 0, attemptsSum: 0, correctSum: 0 });
    const o = chapMap.get(ch);
    o.total += 1;
    const r = getRecord(q.id);
    if (r.attempts > 0) { o.attempted += 1; o.attemptsSum += r.attempts; o.correctSum += r.correctCount; }
  });
  const allChaps = [...chapMap.values()].sort((a, b) => (a.attemptsSum ? a.correctSum / a.attemptsSum : 2) - (b.attemptsSum ? b.correctSum / b.attemptsSum : 2));
  const shownChaps = state.diagExpanded ? allChaps : allChaps.slice(0, 4);

  return `
    <div class="space-y-3.5 fade-in">
      ${resumeBannerHtml}

      <!-- 苹果健康风 3 列核心指标卡 -->
      <section class="bg-white apple-card border border-slate-200/80 p-4 shadow-sm space-y-3">
        <div class="uq-stat-grid">
          <div class="uq-stat-cell">
            <span class="uq-stat-label">今日进度</span>
            <div class="uq-stat-val">${todayStat.count}<span class="uq-stat-sub">/${goal}</span></div>
          </div>
          <div class="uq-stat-cell">
            <span class="uq-stat-label">正确率</span>
            <div class="uq-stat-val ${totalAttempts > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''}">${totalAttempts > 0 ? accuracy + '%' : '—'}</div>
          </div>
          <div class="uq-stat-cell">
            <span class="uq-stat-label">待复盘错题</span>
            <div class="uq-stat-val ${wrongCount > 0 ? 'text-rose-500 dark:text-rose-400' : ''}">${wrongCount}</div>
          </div>
        </div>

        <div class="h-1.5 bg-slate-100 apple-pill overflow-hidden">
          <div class="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 apple-pill transition-all" style="width: ${goalPct}%"></div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <span class="text-slate-400 tabular-nums">已刷 ${attemptedQ}/${totalQ} · 打卡 ${streak} 天</span>
          <div class="flex items-center gap-1.5">
            <button type="button" id="btn-set-goal" class="px-2.5 py-1 apple-pill bg-slate-100 hover:bg-slate-200 font-medium text-slate-600 transition">目标</button>
            <button type="button" id="btn-toggle-heatmap" class="px-2.5 py-1 apple-pill bg-slate-100 hover:bg-slate-200 font-medium text-slate-600 transition">${state.heatmapOpen ? '收起热力图' : '热力图'}</button>
            <button type="button" id="btn-start-srs" ${dueIds.length ? '' : 'disabled'} class="px-3 py-1 apple-pill bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-semibold transition">
              今日必刷 (${dueIds.length})
            </button>
          </div>
        </div>
        ${state.heatmapOpen ? `
          <div class="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
            <span class="text-[11px] text-slate-400 shrink-0">近 30 天</span>
            <div class="flex flex-wrap gap-1 justify-end">${heatmapCells.join('')}</div>
          </div>
        ` : ''}
      </section>

      <!-- 一排苹果滑动分段胶囊栏（自由组卷 / 限时模考 / 章节诊断：支持点击与左右滑动切换） -->
      <div id="dash-tool-dock" class="bg-white apple-card border border-slate-200 p-1.5 shadow-sm grid grid-cols-3">
        <div id="dash-tool-slider" style="opacity: ${state.dashTool ? 1 : 0}; transform: translate3d(${(state.dashTool === 'exam' ? 1 : state.dashTool === 'diag' ? 2 : 0) * 100}%, 0, 0);"></div>
        <button type="button" data-dash-tool="quick" class="py-2 px-2 apple-inner text-xs font-semibold transition-colors flex items-center justify-center gap-1 ${state.dashTool === 'quick' ? 'text-white' : 'text-slate-600 hover:text-slate-900'}">
          <i data-lucide="zap" class="w-3.5 h-3.5"></i> <span>自由组卷</span>
        </button>
        <button type="button" data-dash-tool="exam" class="py-2 px-2 apple-inner text-xs font-semibold transition-colors flex items-center justify-center gap-1 ${state.dashTool === 'exam' ? 'text-white' : 'text-slate-600 hover:text-slate-900'}">
          <i data-lucide="timer" class="w-3.5 h-3.5"></i> <span>限时模考</span>
        </button>
        <button type="button" data-dash-tool="diag" class="py-2 px-2 apple-inner text-xs font-semibold transition-colors flex items-center justify-center gap-1 ${state.dashTool === 'diag' ? 'text-white' : 'text-slate-600 hover:text-slate-900'}">
          <i data-lucide="target" class="w-3.5 h-3.5"></i> <span>章节诊断</span>
        </button>
      </div>

      ${state.dashTool === 'quick' ? `
        <section class="bg-white apple-card border border-slate-200 p-4 shadow-sm space-y-3 fade-in">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-sm text-slate-900">自由组卷刷题</span>
            <div class="flex items-center gap-2">
              <button type="button" id="btn-quick-study" class="px-3.5 py-1.5 apple-pill bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition">背题 (${filteredQs.length})</button>
              <button type="button" id="btn-quick-start" class="px-4 py-1.5 apple-pill bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition flex items-center gap-1"><i data-lucide="zap" class="w-3.5 h-3.5"></i> 刷题 (${filteredQs.length})</button>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-dash-module="all" class="px-3 py-1 apple-pill text-xs font-semibold border transition ${state.dashFilter.module === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200'}">全部 (${baseDashQs.length})</button>
            <button type="button" data-dash-module="choice" class="px-3 py-1 apple-pill text-xs font-semibold border transition ${state.dashFilter.module === 'choice' ? 'bg-blue-600 text-white border-blue-600' : 'bg-blue-50/70 text-blue-700 border-blue-200'}">选择题模块 (${dashChoiceCount})</button>
            <button type="button" data-dash-module="other" class="px-3 py-1 apple-pill text-xs font-semibold border transition ${state.dashFilter.module === 'other' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-emerald-50/70 text-emerald-700 border-emerald-200'}">其他题模块 (${dashOtherCount})</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            <select id="dash-course-filter" class="px-3 py-2 apple-inner border border-slate-200 text-xs bg-slate-50">
              <option value="all" ${state.dashFilter.courseId === 'all' ? 'selected' : ''}>全部课程</option>
              ${state.courses.map(c => `<option value="${c.id}" ${state.dashFilter.courseId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
            <select id="dash-chapter-filter" class="px-3 py-2 apple-inner border border-slate-200 text-xs bg-slate-50">
              <option value="all" ${state.dashFilter.chapter === 'all' ? 'selected' : ''}>全部章节 / 套卷</option>
              ${availableChapters.map(ch => `<option value="${escapeHtml(ch)}" ${state.dashFilter.chapter === ch ? 'selected' : ''}>${escapeHtml(ch)}</option>`).join('')}
            </select>
            <select id="dash-type-filter" class="px-3 py-2 apple-inner border border-slate-200 text-xs bg-slate-50">
              <option value="all" ${state.dashFilter.type === 'all' ? 'selected' : ''}>全部题型</option>
              ${Object.entries(TYPE_META).map(([k, v]) => `<option value="${k}" ${state.dashFilter.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}
            </select>
            <label class="flex items-center gap-2 px-3 py-2 apple-inner border border-slate-200 bg-slate-50 text-xs text-slate-700 cursor-pointer select-none">
              <input type="checkbox" id="dash-unattempted" class="rounded text-indigo-600" ${state.dashFilter.onlyUnattempted ? 'checked' : ''} />
              <span>仅筛选未做过的题</span>
            </label>
          </div>
        </section>
      ` : state.dashTool === 'exam' ? `
        <section class="bg-white apple-card border border-slate-200 p-4 shadow-sm space-y-3 fade-in">
          <div class="flex items-center justify-between gap-2">
            <span class="font-bold text-sm text-slate-900">限时仿真模考</span>
            <button type="button" id="btn-start-exam" class="px-4 py-1.5 apple-pill bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition">开始计时模考</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <select id="exam-course-select" class="px-3 py-2 apple-inner border border-slate-200 text-xs bg-slate-50">
              ${state.courses.map(c => `<option value="${c.id}" ${c.id === state.diagCourseId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
              <option value="all">全科混合</option>
            </select>
            <select id="exam-count-select" class="px-3 py-2 apple-inner border border-slate-200 text-xs bg-slate-50">
              <option value="15">15题 / 20分钟（分层均衡抽卷）</option>
              <option value="30" selected>30题 / 40分钟（分层均衡抽卷）</option>
              <option value="50">50题 / 60分钟（分层均衡抽卷）</option>
            </select>
            <label class="flex items-center gap-2 px-3 py-2 apple-inner border border-slate-200 bg-slate-50 text-xs text-slate-700 cursor-pointer select-none">
              <input type="checkbox" id="exam-obj-only" class="rounded text-indigo-600" ${state.prefs.examObjectiveOnly !== false ? 'checked' : ''} />
              <span>仅抽客观题（自动判卷）</span>
            </label>
          </div>
        </section>
      ` : state.dashTool === 'diag' ? `
        <section class="bg-white apple-card border border-slate-200 p-4 shadow-sm space-y-3 fade-in">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 class="font-bold text-slate-900 text-sm">章节正确率诊断（薄弱优先）</h2>
            <select id="diag-course-select" class="px-3 py-1.5 apple-inner border border-slate-200 text-xs bg-slate-50">
              ${state.courses.map(c => `<option value="${c.id}" ${c.id === state.diagCourseId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
          </div>
          ${allChaps.length ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${shownChaps.map(ch => {
                const acc = ch.attemptsSum ? Math.round((ch.correctSum / ch.attemptsSum) * 100) : null;
                const barCol = acc === null ? 'bg-slate-300' : acc < 65 ? 'bg-rose-500' : acc < 85 ? 'bg-amber-500' : 'bg-emerald-500';
                return `
                  <div class="p-2.5 apple-inner border border-slate-200/80 bg-slate-50/70 flex items-center justify-between gap-2.5">
                    <div class="min-w-0 flex-1">
                      <div class="flex justify-between gap-2 text-xs mb-1">
                        <span class="font-semibold text-slate-800 truncate">${escapeHtml(ch.name)}</span>
                        <span class="text-[11px] text-slate-500 shrink-0">${acc === null ? '未刷' : acc + '%'} (${ch.attempted}/${ch.total})</span>
                      </div>
                      <div class="w-full h-1.5 bg-slate-200 apple-pill overflow-hidden">
                        <div class="h-full ${barCol} apple-pill" style="width: ${acc === null ? 0 : acc}%"></div>
                      </div>
                    </div>
                    <button type="button" data-diag-chapter="${escapeHtml(ch.name)}" class="px-3 py-1 apple-pill bg-indigo-600 text-white text-xs font-semibold shrink-0">专攻</button>
                  </div>
                `;
              }).join('')}
            </div>
            ${allChaps.length > 4 ? `
              <div class="text-center">
                <button type="button" id="btn-toggle-diag-expand" class="text-xs font-medium text-indigo-600 hover:underline">
                  ${state.diagExpanded ? '收起章节列表' : `展开全部 ${allChaps.length} 个章节`}
                </button>
              </div>
            ` : ''}
          ` : `<div class="text-xs text-slate-500 py-3 text-center">该课程暂无章节数据</div>`}
        </section>
      ` : ''}

      <!-- 我的大学课程（置顶优先 + 手柄拖拽排序 + 默认显示前3门） -->
      <section class="space-y-2.5">
        <div class="flex items-center justify-between gap-2 px-1">
          <h2 class="font-bold text-slate-900 text-[17px] tracking-tight">我的课程</h2>
          <div class="flex items-center gap-1.5">
            ${archivedCount > 0 ? `<button type="button" id="btn-toggle-archived" class="px-2.5 py-1.5 apple-pill bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-600 transition">${state.showArchivedCourses ? '隐藏归档' : `归档 (${archivedCount})`}</button>` : ''}
            <button type="button" id="btn-join-shared" class="px-3 py-1.5 apple-pill bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 transition flex items-center gap-1">
              <i data-lucide="users" class="w-3.5 h-3.5"></i> <span>凭码加入</span>
            </button>
            <button type="button" id="btn-add-course" class="px-3 py-1.5 apple-pill bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition flex items-center gap-1 shadow-sm">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> <span>新建</span>
            </button>
          </div>
        </div>
        <div id="course-cards-grid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          ${courseCards || `<div class="col-span-full text-center py-10 px-4 bg-white apple-card border border-dashed border-slate-300 space-y-3">
            <div class="text-sm font-semibold text-slate-700">你的桌面还是空的</div>
            <div class="text-xs text-slate-500">可以点右上角「凭码加入」，前往「题库」用 JSON / AI 导题，或一键载入预置公共课示范库：</div>
            <div class="flex flex-wrap justify-center gap-2 pt-1">
              <button type="button" id="btn-load-preset-banks" class="px-4 py-2 apple-pill bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">一键载入 5 门预置大学题库</button>
              <button type="button" id="btn-empty-go-ai" class="px-4 py-2 apple-pill bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">AI 智能粘贴导题</button>
            </div>
          </div>`}
        </div>
        ${hasMoreCourses ? `
          <button type="button" id="btn-toggle-courses-expand" class="w-full py-2.5 apple-pill bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 transition shadow-sm">
            ${state.coursesExpanded ? '收起其余课程 ▴' : `展开其余 ${visibleCourses.length - COLLAPSE_LIMIT} 门课程 ▾`}
          </button>
        ` : ''}
      </section>
    </div>
  `;
}

function bindDashboardEvents() {
  document.getElementById('btn-resume-last')?.addEventListener('click', () => {
    const s0 = state.savedSessions[state.lastSessionKey];
    if (s0) {
      state.session = { ...state.session, ...s0, showNav: false, showSettings: false, sessionCompleted: false };
      questionShownAt = Date.now();
      state.activeView = 'practice';
      resumeExamTimerIfNeeded();
      render();
      if (typeof setAppScrollTop === 'function') setAppScrollTop(0, true); else window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  document.getElementById('btn-load-preset-banks')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '载入中...';
    try {
      const { addedCourses, addedQuestions } = await importPresetDataBanks();
      showToast(`已载入 ${addedCourses} 门课程、${addedQuestions} 道预置题目`, 'success');
      render();
    } catch (err) {
      showToast(err.message || '载入失败', 'error');
      btn.disabled = false;
      btn.textContent = '一键载入 5 门预置大学题库';
    }
  });

  document.getElementById('btn-empty-go-ai')?.addEventListener('click', () => {
    state.activeView = 'bank';
    state.bankTab = 'import_ai';
    render();
  });

  document.getElementById('btn-toggle-heatmap')?.addEventListener('click', () => {
    state.heatmapOpen = !state.heatmapOpen;
    render();
  });

  document.getElementById('btn-toggle-courses-expand')?.addEventListener('click', () => {
    state.coursesExpanded = !state.coursesExpanded;
    render();
  });

  document.getElementById('btn-set-goal')?.addEventListener('click', () => {
    openModal(`
      <div class="uq-ios-sheet">
        <div class="uq-ios-header">
          <div></div>
          <div class="uq-ios-title">每日目标</div>
          <button type="button" id="modal-cancel" class="uq-ios-close-btn" aria-label="关闭"><i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i></button>
        </div>
        <div class="uq-ios-body">
          <div class="uq-ios-group">
            <div class="uq-ios-row">
              <label for="goal-num-input" class="block text-[12px] text-slate-400">每天计划刷题数量（5 – 300 题）</label>
              <input type="number" id="goal-num-input" min="5" max="300" value="${state.prefs.dailyGoal || 30}" class="uq-ios-input uq-ios-input-mono" />
            </div>
          </div>
        </div>
        <div class="uq-ios-footer">
          <button type="button" id="modal-save-goal" class="uq-ios-btn-primary">保存目标</button>
        </div>
      </div>
    `);
    document.getElementById('modal-cancel').addEventListener('click', closeModal);
    document.getElementById('modal-save-goal').addEventListener('click', () => {
      const v = Math.max(5, Math.min(300, Number(document.getElementById('goal-num-input').value) || 30));
      state.prefs.dailyGoal = v;
      if (typeof touchPrefs === 'function') touchPrefs();
      saveState();
      closeModal();
      showToast(`每日目标已设为 ${v} 题`, 'success');
      render();
    });
  });

  document.getElementById('btn-start-srs')?.addEventListener('click', () => {
    const dueIds = state.questions.filter(q => isDueForReview(q.id)).map(q => q.id);
    startSession(dueIds, '今日艾宾浩斯到期复习', false, 'srs_daily', true);
  });

  const dockEl = document.getElementById('dash-tool-dock');
  const sliderEl = document.getElementById('dash-tool-slider');
  const toolKeys = ['quick', 'exam', 'diag'];
  const getToolIdx = (t) => toolKeys.indexOf(t);

  if (dockEl && sliderEl) {
    const prevIdx = typeof window._prevDashToolIdx === 'number' ? window._prevDashToolIdx : -1;
    const curIdx = getToolIdx(state.dashTool);
    if (curIdx >= 0 && prevIdx >= 0 && prevIdx !== curIdx) {
      sliderEl.style.transition = 'none';
      sliderEl.style.transform = `translate3d(${prevIdx * 100}%, 0, 0)`;
      sliderEl.getBoundingClientRect();
      sliderEl.style.transition = '';
      sliderEl.style.transform = `translate3d(${curIdx * 100}%, 0, 0)`;
    }
    window._prevDashToolIdx = curIdx;

    let dragStartX = 0;
    let isDraggingDock = false;
    dockEl.addEventListener('pointerdown', (e) => {
      dragStartX = e.clientX;
      isDraggingDock = false;
    });
    dockEl.addEventListener('pointermove', (e) => {
      const dx = e.clientX - dragStartX;
      if (Math.abs(dx) > 10) isDraggingDock = true;
      if (!isDraggingDock) return;
      const rect = dockEl.getBoundingClientRect();
      const rel = Math.max(0, Math.min(rect.width - 12, e.clientX - rect.left - 6));
      const segW = (rect.width - 12) / 3;
      const pct = Math.max(0, Math.min(200, ((rel - segW / 2) / segW) * 100));
      sliderEl.style.transition = 'none';
      sliderEl.style.opacity = '1';
      sliderEl.style.transform = `translate3d(${pct}%, 0, 0)`;
    });
    const finishDockDrag = (e) => {
      if (!isDraggingDock) return;
      isDraggingDock = false;
      const rect = dockEl.getBoundingClientRect();
      const rel = Math.max(0, Math.min(rect.width - 1, e.clientX - rect.left));
      const idx = Math.max(0, Math.min(2, Math.floor((rel / rect.width) * 3)));
      const target = toolKeys[idx];
      sliderEl.style.transition = '';
      if (state.dashTool !== target) {
        state.dashTool = target;
        render();
      } else {
        sliderEl.style.transform = `translate3d(${idx * 100}%, 0, 0)`;
      }
    };
    dockEl.addEventListener('pointerup', finishDockDrag);
    dockEl.addEventListener('pointercancel', finishDockDrag);
  }

  document.querySelectorAll('[data-dash-tool]').forEach(b => {
    b.addEventListener('click', () => {
      const t = b.dataset.dashTool;
      state.dashTool = state.dashTool === t ? null : t;
      render();
    });
  });

  if (state.dashTool === 'quick') {
    document.querySelectorAll('[data-dash-module]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.dashFilter.module = btn.dataset.dashModule;
        if (state.dashFilter.type !== 'all') {
          const isChoiceType = state.dashFilter.type === 'single_choice' || state.dashFilter.type === 'multi_choice';
          if ((state.dashFilter.module === 'choice' && !isChoiceType) || (state.dashFilter.module === 'other' && isChoiceType)) {
            state.dashFilter.type = 'all';
          }
        }
        render();
      });
    });
    document.getElementById('dash-course-filter').addEventListener('change', e => { state.dashFilter.courseId = e.target.value; state.dashFilter.chapter = 'all'; render(); });
    document.getElementById('dash-chapter-filter').addEventListener('change', e => { state.dashFilter.chapter = e.target.value; render(); });
    document.getElementById('dash-type-filter').addEventListener('change', e => { state.dashFilter.type = e.target.value; render(); });
    document.getElementById('dash-unattempted').addEventListener('change', e => { state.dashFilter.onlyUnattempted = e.target.checked; render(); });

    const getFiltered = () => state.questions.filter(q => {
      if (state.dashFilter.courseId !== 'all' && q.courseId !== state.dashFilter.courseId) return false;
      if (state.dashFilter.chapter !== 'all' && q.chapter !== state.dashFilter.chapter) return false;
      if (!matchesModule(q, state.dashFilter.module)) return false;
      if (state.dashFilter.type !== 'all' && q.type !== state.dashFilter.type) return false;
      if (state.dashFilter.onlyUnattempted && getRecord(q.id).attempts > 0) return false;
      return true;
    }).map(q => q.id);

    const modLabel = state.dashFilter.module === 'choice' ? ' · 选择题模块' : state.dashFilter.module === 'other' ? ' · 其他题模块' : '';
    document.getElementById('btn-quick-start').addEventListener('click', () => {
      const cName = state.dashFilter.courseId === 'all' ? '综合练习' : getCourseById(state.dashFilter.courseId).name;
      const chSuffix = state.dashFilter.chapter !== 'all' ? ' · ' + state.dashFilter.chapter : '';
      startSession(getFiltered(), cName + modLabel + chSuffix, false, `quick:${state.dashFilter.courseId}:${state.dashFilter.chapter}:${state.dashFilter.module}:${state.dashFilter.type}:${state.dashFilter.onlyUnattempted}`);
    });
    document.getElementById('btn-quick-study').addEventListener('click', () => {
      const cName = state.dashFilter.courseId === 'all' ? '综合背题' : getCourseById(state.dashFilter.courseId).name + ' · 背题';
      startSession(getFiltered(), cName + modLabel, true, `quick:${state.dashFilter.courseId}:${state.dashFilter.chapter}:${state.dashFilter.module}:${state.dashFilter.type}:${state.dashFilter.onlyUnattempted}`);
    });
  } else if (state.dashTool === 'exam') {
    const objOnlyChk = document.getElementById('exam-obj-only');
    if (objOnlyChk) {
      objOnlyChk.addEventListener('change', e => {
        state.prefs.examObjectiveOnly = e.target.checked;
        if (typeof touchPrefs === 'function') touchPrefs();
        saveState();
      });
    }
    document.getElementById('btn-start-exam').addEventListener('click', () => {
      const cid = document.getElementById('exam-course-select').value;
      const cnt = Number(document.getElementById('exam-count-select').value) || 30;
      const objOnly = document.getElementById('exam-obj-only')?.checked ?? true;
      startMockExam(cid, cnt, cnt === 15 ? 20 : cnt === 30 ? 40 : 60, objOnly);
    });
  } else if (state.dashTool === 'diag') {
    document.getElementById('diag-course-select')?.addEventListener('change', e => { state.diagCourseId = e.target.value; state.diagExpanded = false; render(); });
    document.querySelectorAll('[data-diag-chapter]').forEach(btn => {
      btn.addEventListener('click', () => {
        const ch = btn.dataset.diagChapter;
        const ids = state.questions.filter(q => q.courseId === state.diagCourseId && (q.chapter || '未分章节') === ch).map(q => q.id);
        startSession(ids, `${getCourseById(state.diagCourseId).name} · ${ch}`, false, `chap:${state.diagCourseId}:${ch}`);
      });
    });
    document.getElementById('btn-toggle-diag-expand')?.addEventListener('click', () => { state.diagExpanded = !state.diagExpanded; render(); });
  }

  // Course Pin to top
  document.querySelectorAll('[data-course-pin]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.coursePin;
      const curOrder = getSortedCourses(state.courses).map(c => c.id);
      const nextOrder = [cid, ...curOrder.filter(id => id !== cid)];
      state.prefs.courseOrder = nextOrder;
      if (typeof touchPrefs === 'function') touchPrefs();
      saveState();
      showToast('已置顶到最前', 'success');
      render();
    });
  });

  // Silky Finger-Following Multi-Position Course Drag-to-Reorder with FLIP Animation
  const grid = document.getElementById('course-cards-grid');
  if (grid) {
    grid.querySelectorAll('[data-course-drag]').forEach(handle => {
      handle.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        e.preventDefault();
        const card = handle.closest('[data-course-card]');
        if (!card) return;

        const cardRect = card.getBoundingClientRect();
        const startX = e.clientX;
        const startY = e.clientY;
        let lastClientX = startX;
        let lastClientY = startY;
        let scrollRaf = null;
        let ended = false;

        // Create matching placeholder slot in grid
        const placeholder = document.createElement('div');
        placeholder.className = 'course-drop-placeholder apple-card';
        placeholder.style.height = `${cardRect.height}px`;
        grid.insertBefore(placeholder, card);

        // Detach card to fixed floating layer so it follows finger 1:1
        card.style.position = 'fixed';
        card.style.left = `${cardRect.left}px`;
        card.style.top = `${cardRect.top}px`;
        card.style.width = `${cardRect.width}px`;
        card.style.height = `${cardRect.height}px`;
        card.style.margin = '0';
        card.style.zIndex = '60';
        card.style.pointerEvents = 'none';
        card.style.transition = 'none';
        card.style.transform = 'translate3d(0px, 0px, 0) scale(1.02)';
        card.classList.add('course-card-floating');

        try { handle.setPointerCapture(e.pointerId); } catch (_) {}

        const flipMovePlaceholder = (moveFn) => {
          const siblings = [...grid.querySelectorAll('[data-course-card]')].filter(el => el !== card);
          const before = new Map(siblings.map(el => [el, el.getBoundingClientRect()]));
          moveFn();
          siblings.forEach(el => {
            const b = before.get(el);
            const a = el.getBoundingClientRect();
            const ddx = b.left - a.left;
            const ddy = b.top - a.top;
            if (Math.abs(ddx) > 0.5 || Math.abs(ddy) > 0.5) {
              el.style.transition = 'none';
              el.style.transform = `translate3d(${ddx}px, ${ddy}px, 0)`;
              el.getBoundingClientRect(); // force reflow
              el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
              el.style.transform = 'translate3d(0px, 0px, 0)';
            }
          });
        };

        const updatePlaceholderPosition = () => {
          const dx = lastClientX - startX;
          const dy = lastClientY - startY;
          const cx = cardRect.left + cardRect.width / 2 + dx;
          const cy = cardRect.top + cardRect.height / 2 + dy;

          const siblings = [...grid.querySelectorAll('[data-course-card]')].filter(el => el !== card);
          if (!siblings.length) return;

          // Detect single-column vs multi-column grid
          const isSingleCol = siblings.length < 2 || Math.abs(siblings[0].getBoundingClientRect().left - siblings[1].getBoundingClientRect().left) < 10;

          if (isSingleCol) {
            let insertBeforeEl = null;
            for (const sib of siblings) {
              const r = sib.getBoundingClientRect();
              if (cy < r.top + r.height / 2) {
                insertBeforeEl = sib;
                break;
              }
            }
            if (insertBeforeEl) {
              if (placeholder.nextElementSibling !== insertBeforeEl) {
                flipMovePlaceholder(() => grid.insertBefore(placeholder, insertBeforeEl));
              }
            } else {
              if (grid.lastElementChild !== placeholder && !(grid.lastElementChild === card && placeholder.nextElementSibling === card)) {
                flipMovePlaceholder(() => grid.appendChild(placeholder));
              }
            }
          } else {
            for (const sib of siblings) {
              const r = sib.getBoundingClientRect();
              if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
                const nodes = [...grid.children].filter(el => el !== card);
                const pi = nodes.indexOf(placeholder);
                const si = nodes.indexOf(sib);
                if (pi < si) {
                  flipMovePlaceholder(() => grid.insertBefore(placeholder, sib.nextSibling));
                } else if (pi > si) {
                  flipMovePlaceholder(() => grid.insertBefore(placeholder, sib));
                }
                break;
              }
            }
          }
        };

        const autoScrollLoop = () => {
          if (ended) return;
          const edge = 96;
          let delta = 0;
          if (lastClientY < edge) delta = -Math.max(4, Math.round((edge - lastClientY) / 7));
          else if (lastClientY > window.innerHeight - edge) delta = Math.max(4, Math.round((lastClientY - (window.innerHeight - edge)) / 7));
          if (delta !== 0) {
            if (typeof scrollAppBy === 'function') scrollAppBy(delta, false); else window.scrollBy(0, delta);
            updatePlaceholderPosition();
          }
          scrollRaf = requestAnimationFrame(autoScrollLoop);
        };
        scrollRaf = requestAnimationFrame(autoScrollLoop);

        const preventTouchScroll = (te) => { te.preventDefault(); };
        window.addEventListener('touchmove', preventTouchScroll, { passive: false });

        const onMove = (mv) => {
          if (ended) return;
          lastClientX = mv.clientX;
          lastClientY = mv.clientY;
          const dx = lastClientX - startX;
          const dy = lastClientY - startY;
          card.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.02)`;
          updatePlaceholderPosition();
        };

        const onEnd = () => {
          if (ended) return;
          ended = true;
          if (scrollRaf) cancelAnimationFrame(scrollRaf);
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onEnd);
          window.removeEventListener('pointercancel', onEnd);
          window.removeEventListener('touchmove', preventTouchScroll);

          const targetRect = placeholder.getBoundingClientRect();
          const finalDx = targetRect.left - cardRect.left;
          const finalDy = targetRect.top - cardRect.top;
          card.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 180ms ease';
          card.style.transform = `translate3d(${finalDx}px, ${finalDy}px, 0) scale(1)`;

          setTimeout(() => {
            card.classList.remove('course-card-floating');
            card.removeAttribute('style');
            if (placeholder.parentNode === grid) {
              grid.insertBefore(card, placeholder);
              placeholder.remove();
            }
            const visibleIds = [...grid.querySelectorAll('[data-course-card]')].map(el => el.dataset.courseCard);
            const fullCur = getSortedCourses(state.courses).map(c => c.id);
            const remaining = fullCur.filter(id => !visibleIds.includes(id));
            state.prefs.courseOrder = [...visibleIds, ...remaining];
            if (typeof touchPrefs === 'function') touchPrefs();
            saveState();
            render();
          }, 185);
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onEnd);
        window.addEventListener('pointercancel', onEnd);
      });
    });
  }

  document.querySelectorAll('[data-course-type-sheet]').forEach(btn => {
    btn.addEventListener('click', () => openCourseTypeSheet(btn.dataset.courseTypeSheet));
  });
  document.querySelectorAll('[data-course-practice]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.coursePractice;
      startSession(state.questions.filter(q => q.courseId === cid).map(q => q.id), getCourseById(cid).name, false, 'course:' + cid, false);
    });
  });
  document.querySelectorAll('[data-course-restart]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.courseRestart;
      const cname = getCourseById(cid).name;
      openConfirmModal(`从第 1 题重新开始《${cname}》？`, '仅重置本次刷题位置到第 1 题，你的错题本、个人笔记与累计正确率会保留。', () => {
        startSession(state.questions.filter(q => q.courseId === cid).map(q => q.id), cname, false, 'course:' + cid, true);
      });
    });
  });
  document.querySelectorAll('[data-course-study]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.courseStudy;
      startSession(state.questions.filter(q => q.courseId === cid).map(q => q.id), getCourseById(cid).name + ' · 背题', true, 'course:' + cid);
    });
  });
  document.querySelectorAll('[data-course-share]').forEach(btn => {
    btn.addEventListener('click', () => openShareCourseModal(getCourseById(btn.dataset.courseShare)));
  });
  document.querySelectorAll('[data-course-fork]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = getCourseById(btn.dataset.courseFork);
      openConfirmModal(`克隆《${c.name}》为私有副本？`, '将复制整门课程到你的个人账号下，支持自由增删纠错题目并继承已有做题记录。', () => {
        const res = cloneSharedCourseToPrivate(c.id);
        if (res) {
          showToast(`已生成私有副本《${res.course.name}》`, 'success');
          render();
        }
      });
    });
  });
  document.querySelectorAll('[data-course-unsub]').forEach(btn => {
    btn.addEventListener('click', () => {
      const c = getCourseById(btn.dataset.courseUnsub);
      openConfirmModal(`取消订阅《${c.name}》？`, '取消后该共享课会从本机移除，你的历史做题记录仍会保留在云端。', () => unsubscribeSharedBank(c.id));
    });
  });
  document.getElementById('btn-join-shared')?.addEventListener('click', () => openSubscribeModal());
  document.querySelectorAll('[data-course-edit]').forEach(btn => {
    btn.addEventListener('click', () => openCourseModal(getCourseById(btn.dataset.courseEdit)));
  });
  document.querySelectorAll('[data-course-archive]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.courseArchive;
      if (state.archivedCourses.includes(cid)) state.archivedCourses = state.archivedCourses.filter(x => x !== cid);
      else state.archivedCourses.push(cid);
      if (typeof touchArchivedCourses === 'function') touchArchivedCourses();
      saveState();
      render();
    });
  });

  document.querySelectorAll('[data-course-more]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.courseMore;
      const c = getCourseById(cid);
      if (!c) return;
      const isArch = state.archivedCourses.includes(cid);
      const owner = isCourseOwner(cid);
      const cQs = state.questions.filter(q => q.courseId === cid);
      const savedC = state.savedSessions['course:' + cid];
      const hasProg = cQs.some(q => getRecord(q.id).attempts > 0) || Boolean(savedC && (savedC.index > 0 || Object.keys(savedC.answers || {}).length > 0));
      openModal(`
        <div class="uq-ios-sheet">
          <div class="uq-ios-header">
            <div></div>
            <div class="uq-ios-title">${escapeHtml(c.name)}</div>
            <button type="button" id="modal-close-x" class="uq-ios-close-btn" aria-label="关闭">
              <i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i>
            </button>
          </div>
          <div class="uq-ios-body">
            <div class="uq-ios-group">
              ${owner ? `
                <button type="button" id="act-course-share" class="uq-ios-row uq-action-sheet-btn">
                  <i data-lucide="share-2" class="w-4 h-4 text-indigo-500"></i><span>共享给同学 / 班级码</span>
                </button>
                <button type="button" id="act-course-edit" class="uq-ios-row uq-action-sheet-btn">
                  <i data-lucide="pencil" class="w-4 h-4 text-indigo-500"></i><span>编辑课程信息</span>
                </button>
              ` : `
                <button type="button" id="act-course-fork" class="uq-ios-row uq-action-sheet-btn">
                  <i data-lucide="copy-plus" class="w-4 h-4 text-indigo-500"></i><span>克隆为私有副本</span>
                </button>
                <button type="button" id="act-course-unsub" class="uq-ios-row uq-action-sheet-btn danger">
                  <i data-lucide="unlink" class="w-4 h-4"></i><span>取消订阅共享课</span>
                </button>
              `}
              ${hasProg ? `
                <button type="button" id="act-course-restart" class="uq-ios-row uq-action-sheet-btn">
                  <i data-lucide="rotate-ccw" class="w-4 h-4 text-amber-500"></i><span>从第 1 题重新刷</span>
                </button>
              ` : ''}
              <button type="button" id="act-course-archive" class="uq-ios-row uq-action-sheet-btn">
                <i data-lucide="${isArch ? 'eye' : 'eye-off'}" class="w-4 h-4 text-slate-400"></i><span>${isArch ? '取消归档（恢复显示）' : '归档 / 隐藏课程'}</span>
              </button>
            </div>
          </div>
        </div>
      `);
      document.getElementById('modal-close-x')?.addEventListener('click', closeModal);
      document.getElementById('act-course-share')?.addEventListener('click', () => openShareCourseModal(c));
      document.getElementById('act-course-edit')?.addEventListener('click', () => openCourseModal(c));
      document.getElementById('act-course-fork')?.addEventListener('click', () => {
        openConfirmModal(`克隆《${c.name}》为私有副本？`, '将复制整门课程到你的个人账号下，支持自由增删纠错题目并继承已有做题记录。', () => {
          const res = cloneSharedCourseToPrivate(c.id);
          if (res) { showToast(`已生成私有副本《${res.course.name}》`, 'success'); render(); }
        });
      });
      document.getElementById('act-course-unsub')?.addEventListener('click', () => {
        openConfirmModal(`取消订阅《${c.name}》？`, '取消后该共享课会从本机移除，你的历史做题记录仍会保留在云端。', () => unsubscribeSharedBank(c.id));
      });
      document.getElementById('act-course-restart')?.addEventListener('click', () => {
        openConfirmModal(`从第 1 题重新开始《${c.name}》？`, '仅重置本次刷题位置到第 1 题，你的错题本、个人笔记与累计正确率会保留。', () => {
          startSession(state.questions.filter(q => q.courseId === cid).map(q => q.id), c.name, false, 'course:' + cid, true);
        });
      });
      document.getElementById('act-course-archive')?.addEventListener('click', () => {
        if (state.archivedCourses.includes(cid)) state.archivedCourses = state.archivedCourses.filter(x => x !== cid);
        else state.archivedCourses.push(cid);
        if (typeof touchArchivedCourses === 'function') touchArchivedCourses();
        saveState();
        closeModal();
        render();
      });
    });
  });

  document.getElementById('btn-toggle-archived')?.addEventListener('click', () => { state.showArchivedCourses = !state.showArchivedCourses; render(); });
  document.getElementById('btn-add-course')?.addEventListener('click', () => openCourseModal(null));
}


// ==================== v6.0 苹果液态玻璃底部抽屉：按细分题型智能收纳与多选组合 ====================
function closeCourseTypeSheet() {
  const root = document.getElementById('sheet-root');
  if (typeof unlockPageScroll === 'function' && root && !root.classList.contains('hidden')) unlockPageScroll();
  if (!root || root.classList.contains('hidden')) return;
  const backdrop = root.querySelector('.uq-sheet-backdrop');
  const panel = root.querySelector('.uq-sheet-panel');
  if (backdrop) backdrop.classList.remove('open');
  if (panel) {
    panel.style.transition = 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)';
    panel.style.transform = 'translate3d(0, 100%, 0)';
  }
  setTimeout(() => {
    root.classList.add('hidden');
    root.innerHTML = '';
  }, 300);
}

function openCourseTypeSheet(courseId) {
  const root = document.getElementById('sheet-root');
  const course = getCourseById(courseId);
  if (!root || !course) return;
  const sum = (typeof StoreIndex !== 'undefined') ? StoreIndex.getCourseTypeSummary(courseId) : { total: 0, groups: [], allSubTypes: [] };
  if (!sum.total) {
    showToast('该课程暂无题目', 'info');
    return;
  }

  let multiMode = false;
  let onlyUnattempted = false;
  const selectedTypes = new Set();

  const getFilteredIds = (subTypeList) => {
    const set = new Set(subTypeList);
    const out = [];
    sum.allSubTypes.forEach(it => {
      if (set.has(it.subType)) {
        const src = onlyUnattempted ? it.unattemptedIds : it.ids;
        src.forEach(id => out.push(id));
      }
    });
    return out;
  };

  const renderSheetInner = (animateIn = false) => {
    const objTypes = sum.allSubTypes.filter(x => x.family === 'objective').map(x => x.subType);
    const subjTypes = sum.allSubTypes.filter(x => x.family !== 'objective').map(x => x.subType);
    const objCount = getFilteredIds(objTypes).length;
    const subjCount = getFilteredIds(subjTypes).length;
    const multiIds = getFilteredIds([...selectedTypes]);

    root.innerHTML = `
      <div class="uq-sheet-backdrop ${animateIn ? '' : 'open'}" id="uq-sheet-backdrop"></div>
      <div class="uq-sheet-panel ${animateIn ? '' : 'open'}" id="uq-sheet-panel">
        <div class="uq-sheet-handle-zone" id="uq-sheet-handle"><div class="uq-sheet-handle"></div></div>
        <div class="px-5 pb-3 flex items-center justify-between gap-2 border-b border-slate-200/70">
          <div class="min-w-0">
            <h3 class="font-bold text-slate-900 text-base truncate">${escapeHtml(course.name)}</h3>
            <div class="text-[11px] text-slate-500">${escapeHtml(course.category || '课程')} · 共 ${sum.total} 题 · ${sum.subTypeCount} 种细分题型</div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" id="sheet-toggle-multi" class="px-3 py-1.5 apple-pill text-xs font-semibold border transition ${multiMode ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-slate-100 text-slate-700 border-slate-200'}">
              ${multiMode ? '退出多选' : '多选组合'}
            </button>
            <button type="button" id="sheet-close-btn" class="w-8 h-8 apple-pill bg-slate-100 text-slate-500 flex items-center justify-center"><i data-lucide="x" class="w-4 h-4"></i></button>
          </div>
        </div>

        <div class="px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/50">
          <div class="flex flex-wrap items-center gap-1.5">
            ${objCount > 0 ? `<button type="button" id="sheet-quick-obj" class="px-3 py-1 apple-pill bg-blue-50 text-blue-700 border border-blue-200 text-xs font-semibold">全部客观题 (${objCount})</button>` : ''}
            ${subjCount > 0 ? `<button type="button" id="sheet-quick-subj" class="px-3 py-1 apple-pill bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">全部主观/填空 (${subjCount})</button>` : ''}
          </div>
          <label class="flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
            <input type="checkbox" id="sheet-unattempted" class="rounded text-indigo-600" ${onlyUnattempted ? 'checked' : ''} />
            <span>仅未做题</span>
          </label>
        </div>

        <div class="px-5 py-3.5 overflow-y-auto space-y-4 flex-1">
          ${sum.groups.map(g => `
            <div class="space-y-2">
              <div class="text-[11px] font-bold text-slate-400 tracking-wide uppercase">${g.label}</div>
              <div class="grid grid-cols-2 gap-2">
                ${g.items.map(it => {
                  const cnt = onlyUnattempted ? it.unattemptedIds.length : it.count;
                  const pct = it.count ? Math.round((it.attempted / it.count) * 100) : 0;
                  const isSel = selectedTypes.has(it.subType);
                  return `
                    <button type="button" data-sheet-subtype="${escapeHtml(it.subType)}" ${cnt === 0 ? 'disabled' : ''} class="text-left p-3 apple-inner border transition flex flex-col gap-1.5 disabled:opacity-40 ${isSel ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500' : 'border-slate-200 bg-white/80 hover:border-indigo-300'}">
                      <div class="flex items-center justify-between gap-1">
                        <span class="font-bold text-slate-900 text-xs truncate">${escapeHtml(it.subType)}</span>
                        <span class="text-[11px] font-bold text-indigo-600 shrink-0">${cnt} 题</span>
                      </div>
                      <div class="w-full h-1 bg-slate-200/80 apple-pill overflow-hidden">
                        <div class="h-full bg-indigo-500 apple-pill" style="width: ${pct}%"></div>
                      </div>
                      <div class="flex items-center justify-between text-[10px] text-slate-500">
                        <span>已刷 ${it.attempted}/${it.count}</span>
                        <span>${it.acc === null ? '待开刷' : it.acc + '% 正确'}</span>
                      </div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          `).join('')}
        </div>

        ${multiMode ? `
          <div class="px-5 pt-2.5 pb-1 border-t border-slate-200/70">
            <button type="button" id="sheet-start-multi" ${multiIds.length ? '' : 'disabled'} class="w-full py-3 apple-pill bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-bold shadow-sm transition">
              开始联合刷题 (${multiIds.length} 题)
            </button>
          </div>
        ` : ''}
      </div>
    `;

    if (window.lucide) window.lucide.createIcons({ nodes: [root] });

    document.getElementById('uq-sheet-backdrop')?.addEventListener('click', closeCourseTypeSheet);
    document.getElementById('sheet-close-btn')?.addEventListener('click', closeCourseTypeSheet);
    document.getElementById('sheet-toggle-multi')?.addEventListener('click', () => {
      multiMode = !multiMode;
      selectedTypes.clear();
      renderSheetInner();
    });
    document.getElementById('sheet-unattempted')?.addEventListener('change', (e) => {
      onlyUnattempted = e.target.checked;
      renderSheetInner();
    });

    document.getElementById('sheet-quick-obj')?.addEventListener('click', () => {
      const ids = getFilteredIds(objTypes);
      closeCourseTypeSheet();
      startSession(ids, `${course.name} · 全部客观题`, false, `course:${courseId}:sub:objective:${onlyUnattempted}`, false);
    });
    document.getElementById('sheet-quick-subj')?.addEventListener('click', () => {
      const ids = getFilteredIds(subjTypes);
      closeCourseTypeSheet();
      startSession(ids, `${course.name} · 全部主观/填空`, false, `course:${courseId}:sub:subjective:${onlyUnattempted}`, false);
    });

    root.querySelectorAll('[data-sheet-subtype]').forEach(btn => {
      btn.addEventListener('click', () => {
        const st = btn.dataset.sheetSubtype;
        if (multiMode) {
          if (selectedTypes.has(st)) selectedTypes.delete(st);
          else selectedTypes.add(st);
          renderSheetInner();
        } else {
          const ids = getFilteredIds([st]);
          closeCourseTypeSheet();
          startSession(ids, `${course.name} · ${st}`, false, `course:${courseId}:st:${st}:${onlyUnattempted}`, false);
        }
      });
    });

    document.getElementById('sheet-start-multi')?.addEventListener('click', () => {
      const chosen = [...selectedTypes];
      const ids = getFilteredIds(chosen);
      if (!ids.length) return;
      closeCourseTypeSheet();
      startSession(ids, `${course.name} · ${chosen.slice(0, 2).join('+')}${chosen.length > 2 ? '等' : ''}`, false, `course:${courseId}:multi:${chosen.join(',')}:${onlyUnattempted}`, false);
    });

    // 1:1 Pull-down-to-dismiss gesture on handle
    const handleZone = document.getElementById('uq-sheet-handle');
    const panelEl = document.getElementById('uq-sheet-panel');
    if (handleZone && panelEl) {
      let sy = 0;
      let dy = 0;
      handleZone.addEventListener('pointerdown', (e) => {
        sy = e.clientY;
        dy = 0;
        panelEl.style.transition = 'none';
        try { handleZone.setPointerCapture(e.pointerId); } catch (_) {}
      });
      handleZone.addEventListener('pointermove', (e) => {
        if (!sy) return;
        dy = Math.max(0, e.clientY - sy);
        panelEl.style.transform = `translate3d(0, ${dy}px, 0)`;
      });
      const onEnd = () => {
        if (!sy) return;
        sy = 0;
        if (dy > 85) {
          closeCourseTypeSheet();
        } else {
          panelEl.style.transition = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';
          panelEl.style.transform = 'translate3d(0, 0, 0)';
        }
      };
      handleZone.addEventListener('pointerup', onEnd);
      handleZone.addEventListener('pointercancel', onEnd);
    }
  };

  root.classList.remove('hidden');
  renderSheetInner(true);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.getElementById('uq-sheet-backdrop')?.classList.add('open');
      document.getElementById('uq-sheet-panel')?.classList.add('open');
    });
  });
}
