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
          <p class="text-sm text-slate-500 leading-relaxed">题库按账号云端隔离并缓存在本机 IndexedDB，断网离线秒开；支持班级码只读共享、Retina 压感演草板与 AI 导题答疑。</p>
        </div>
        <div class="grid grid-cols-3 gap-2 text-left">
          <div class="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div class="text-xs font-bold text-slate-800">离线大容量</div>
            <div class="text-[11px] text-slate-500 mt-0.5">同源资源 + IndexedDB，无惧弱网</div>
          </div>
          <div class="p-3 rounded-2xl bg-slate-50 border border-slate-100">
            <div class="text-xs font-bold text-slate-800">班级增量共享</div>
            <div class="text-[11px] text-slate-500 mt-0.5">按版本号增量拉取，支持克隆副本</div>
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
    const cQs = state.questions.filter(q => q.courseId === c.id);
    const cChoiceQs = cQs.filter(q => getQuestionModule(q) === 'choice');
    const cOtherQs = cQs.filter(q => getQuestionModule(q) === 'other');
    const cDone = cQs.filter(q => getRecord(q.id).lastResult === 'correct').length;
    const pct = cQs.length ? Math.round((cDone / cQs.length) * 100) : 0;
    const days = daysUntil(c.examDate);
    const countdownHtml = days === null ? '' : days >= 0
      ? `<span class="text-[10px] font-semibold px-2 py-0.5 apple-pill bg-amber-50 text-amber-700 border border-amber-200">距考${days}天</span>`
      : `<span class="text-[10px] text-slate-400">已结课</span>`;
    const savedC = state.savedSessions['course:' + c.id];
    const cIds = cQs.map(q => q.id);
    const cAttempted = cQs.filter(q => getRecord(q.id).attempts > 0).length;
    const resumeIdx = computeSmartResumeIndex(cIds, savedC);
    const hasProg = cAttempted > 0 || (savedC && (savedC.index > 0 || Object.keys(savedC.answers || {}).length > 0));
    const btnLabel = hasProg ? `继续 (${resumeIdx + 1}/${cQs.length})` : `全部刷题 (${cQs.length})`;

    const bm = state.bankMetaMap && state.bankMetaMap[c.id];
    const shareBadge = bm && bm.isOwner === false
      ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 apple-pill bg-emerald-50 text-emerald-700 border border-emerald-200">共享</span>`
      : (bm && bm.visibility === 'code'
        ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 apple-pill bg-blue-50 text-blue-700 border border-blue-200">${escapeHtml(bm.classCode || bm.shareCode || '共享中')}</span>`
        : '');

    return `
      <div data-course-card="${c.id}" class="bg-white apple-card border ${idx === 0 ? 'border-indigo-300' : 'border-slate-200'} p-3 shadow-sm hover:shadow-md transition flex flex-col gap-2.5 ${isArch ? 'opacity-65' : ''}">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0 flex-1">
            <button type="button" data-course-drag="${c.id}" title="按住拖动排序" class="course-drag-handle p-1 text-slate-400 hover:text-indigo-600 shrink-0">
              <i data-lucide="grip-vertical" class="w-4 h-4"></i>
            </button>
            <h3 class="font-bold text-slate-900 text-sm truncate">${escapeHtml(c.name)}</h3>
            ${shareBadge}
            ${countdownHtml}
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <span class="text-[11px] font-bold px-2 py-0.5 apple-pill bg-indigo-50 text-indigo-700">${pct}%</span>
            <button type="button" data-course-pin="${c.id}" title="${idx === 0 ? '已在最前' : '置顶到最前'}" class="w-7 h-7 apple-pill flex items-center justify-center ${idx === 0 ? 'bg-amber-50 text-amber-600' : 'bg-slate-100 text-slate-400 hover:text-amber-600'} transition">
              <i data-lucide="pin" class="w-3.5 h-3.5"></i>
            </button>
          </div>
        </div>

        <div class="grid grid-cols-3 gap-1.5">
          <button type="button" data-course-module-course="${c.id}" data-course-module="choice" ${cChoiceQs.length ? '' : 'disabled'} class="py-2 px-2 apple-inner bg-blue-50 hover:bg-blue-100 disabled:opacity-40 text-blue-700 text-xs font-semibold transition truncate">
            选择题 (${cChoiceQs.length})
          </button>
          <button type="button" data-course-module-course="${c.id}" data-course-module="other" ${cOtherQs.length ? '' : 'disabled'} class="py-2 px-2 apple-inner bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-emerald-700 text-xs font-semibold transition truncate">
            其他题 (${cOtherQs.length})
          </button>
          <button type="button" data-course-practice="${c.id}" class="py-2 px-2 apple-inner bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition truncate">
            ${btnLabel}
          </button>
        </div>

        <div class="flex items-center justify-between gap-1 pt-1 border-t border-slate-100 text-[11px]">
          <div class="flex items-center gap-1">
            <button type="button" data-course-study="${c.id}" class="px-2.5 py-1 apple-pill bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium">背题</button>
            ${hasProg ? `<button type="button" data-course-restart="${c.id}" class="px-2.5 py-1 apple-pill bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 font-medium">从头</button>` : ''}
          </div>
          <div class="flex items-center gap-0.5">
            ${isCourseOwner(c.id)
              ? `<button type="button" data-course-share="${c.id}" title="共享给同学 / 班级码" class="p-1.5 apple-pill text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition"><i data-lucide="share-2" class="w-3.5 h-3.5"></i></button>
                 <button type="button" data-course-edit="${c.id}" title="编辑课程" class="p-1.5 apple-pill text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>`
              : `<button type="button" data-course-fork="${c.id}" title="克隆为私有副本" class="p-1.5 apple-pill text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 transition"><i data-lucide="copy-plus" class="w-3.5 h-3.5"></i></button>
                 <button type="button" data-course-unsub="${c.id}" title="取消订阅共享课" class="p-1.5 apple-pill text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"><i data-lucide="unlink" class="w-3.5 h-3.5"></i></button>`}
            <button type="button" data-course-archive="${c.id}" title="${isArch ? '取消归档' : '隐藏/归档课程'}" class="p-1.5 apple-pill text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition"><i data-lucide="${isArch ? 'eye' : 'eye-off'}" class="w-3.5 h-3.5"></i></button>
          </div>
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

      <!-- 合并紧凑战绩条（点击热力图才展开） -->
      <section class="bg-white apple-card border border-slate-200 p-3.5 shadow-sm space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            <span class="font-bold text-slate-900">今日 ${todayStat.count}/${goal} 题</span>
            <span class="font-bold text-emerald-600">${totalAttempts > 0 ? accuracy + '% 正确' : '待开刷'}</span>
            <span class="font-semibold text-rose-500">${wrongCount} 错</span>
            <span class="text-slate-400">· 已刷 ${attemptedQ}/${totalQ} · 打卡 ${streak} 天</span>
          </div>
          <div class="flex items-center gap-1.5">
            <button type="button" id="btn-set-goal" class="px-2.5 py-1 apple-pill bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-600">目标</button>
            <button type="button" id="btn-start-srs" ${dueIds.length ? '' : 'disabled'} class="px-3 py-1 apple-pill bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-[11px] font-semibold transition">
              今日必刷 (${dueIds.length})
            </button>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <div class="flex-1 h-1.5 bg-slate-100 apple-pill overflow-hidden">
            <div class="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 apple-pill transition-all" style="width: ${goalPct}%"></div>
          </div>
          <button type="button" id="btn-toggle-heatmap" class="px-2.5 py-0.5 apple-pill bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-600 shrink-0">
            ${state.heatmapOpen ? '收起热力图 ▴' : '热力图 ▾'}
          </button>
        </div>
        ${state.heatmapOpen ? `
          <div class="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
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
        <div class="flex flex-wrap items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-2">
            <h2 class="font-bold text-slate-900 text-base">我的课程</h2>
            <span class="text-[11px] text-slate-400">可按住 ⋮⋮ 拖动或点 📌 置顶</span>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${archivedCount > 0 ? `<button type="button" id="btn-toggle-archived" class="px-2.5 py-1.5 apple-pill bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-600">${state.showArchivedCourses ? '隐藏归档' : `归档 (${archivedCount})`}</button>` : ''}
            <button type="button" id="btn-join-shared" class="px-3 py-1.5 apple-pill bg-blue-50 border border-blue-200 hover:bg-blue-100 text-xs font-semibold text-blue-700 transition flex items-center gap-1">
              <i data-lucide="users" class="w-3.5 h-3.5"></i> 凭码加入
            </button>
            <button type="button" id="btn-add-course" class="px-3 py-1.5 apple-pill bg-white border border-slate-200 hover:border-indigo-300 text-xs font-semibold text-slate-700 transition flex items-center gap-1 shadow-sm">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> 新建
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
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
      <div class="p-6 space-y-4">
        <h3 class="font-bold text-slate-900 text-base">设置每日刷题目标</h3>
        <input type="number" id="goal-num-input" min="5" max="300" value="${state.prefs.dailyGoal || 30}" class="w-full px-3 py-2 apple-inner border border-slate-200 text-sm" />
        <div class="flex justify-end gap-2">
          <button type="button" id="modal-cancel" class="px-4 py-2 apple-pill bg-slate-100 text-slate-700 text-xs font-medium">取消</button>
          <button type="button" id="modal-save-goal" class="px-4 py-2 apple-pill bg-indigo-600 text-white text-xs font-semibold">保存</button>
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
            window.scrollBy(0, delta);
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

  document.querySelectorAll('[data-course-module-course]').forEach(btn => {
    btn.addEventListener('click', () => {
      const cid = btn.dataset.courseModuleCourse;
      const mod = btn.dataset.courseModule;
      const ids = state.questions.filter(q => q.courseId === cid && matchesModule(q, mod)).map(q => q.id);
      const mTitle = mod === 'choice' ? '选择题模块' : '其他题模块';
      startSession(ids, `${getCourseById(cid).name} · ${mTitle}`, false, `course:${cid}:${mod}`, false);
    });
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

  document.getElementById('btn-toggle-archived')?.addEventListener('click', () => { state.showArchivedCourses = !state.showArchivedCourses; render(); });
  document.getElementById('btn-add-course')?.addEventListener('click', () => openCourseModal(null));
}

function renderPracticeSummaryCard() {
  const total = state.session.queue.length;
  let correctCnt = 0, answeredCnt = 0, totalSec = 0;
  const wrongIds = [], flaggedIds = [];
  state.session.queue.forEach(id => {
    const a = state.session.answers[id] || {};
    if (a.submitted && a.isCorrect !== null) {
      answeredCnt += 1;
      totalSec += a.durationSec || 0;
      if (a.isCorrect) correctCnt += 1;
      else wrongIds.push(id);
    }
    if (getRecord(id).flagged) flaggedIds.push(id);
  });
  const acc = answeredCnt ? Math.round((correctCnt / answeredCnt) * 100) : 0;
  const avgSec = answeredCnt ? Math.round(totalSec / answeredCnt) : 0;
  return `
    <div class="max-w-3xl mx-auto space-y-5 fade-in">
      <div class="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm text-center space-y-4">
        <div class="text-xs font-semibold uppercase tracking-wider text-indigo-600">本轮练习战绩结算</div>
        <div class="text-4xl font-extrabold ${acc >= 80 ? 'text-emerald-600' : acc >= 60 ? 'text-amber-600' : 'text-rose-600'}">${acc}% <span class="text-base font-medium text-slate-400">正确率</span></div>
        <div class="grid grid-cols-3 gap-2 max-w-md mx-auto text-xs">
          <div class="p-2.5 rounded-xl bg-slate-50"><div class="text-slate-400">本轮已判</div><div class="font-bold text-slate-900 text-sm mt-0.5">${answeredCnt}/${total}</div></div>
          <div class="p-2.5 rounded-xl bg-slate-50"><div class="text-slate-400">答对 / 错题</div><div class="font-bold text-emerald-600 text-sm mt-0.5">${correctCnt} / <span class="text-rose-600">${wrongIds.length}</span></div></div>
          <div class="p-2.5 rounded-xl bg-slate-50"><div class="text-slate-400">平均用时</div><div class="font-bold text-slate-900 text-sm mt-0.5">${avgSec}秒/题</div></div>
        </div>
        <div class="flex flex-wrap justify-center gap-2 pt-2">
          ${wrongIds.length ? `<button type="button" id="btn-sum-redo-wrong" class="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">重刷本轮错题 (${wrongIds.length})</button>` : ''}
          ${flaggedIds.length ? `<button type="button" id="btn-sum-review-flag" class="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold">复查存疑题 (${flaggedIds.length})</button>` : ''}
          <button type="button" id="btn-sum-back-q" class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">返回题目</button>
          <button type="button" id="btn-sum-dash" class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">回课程总览</button>
        </div>
      </div>
    </div>
  `;
}

function renderPractice() {
  if (state.session.isExam && state.session.examFinished) {
    let gradedTotal = 0, correctCnt = 0, pendingSubjCnt = 0;
    const wrongIds = [];
    const chapStats = new Map();
    state.session.queue.forEach(id => {
      const qItem = state.questions.find(x => x.id === id);
      const a = state.session.answers[id] || {};
      const ch = (qItem && qItem.chapter) || '未分章节';
      if (!chapStats.has(ch)) chapStats.set(ch, { name: ch, total: 0, ok: 0 });
      const st = chapStats.get(ch);
      if (a.isCorrect === null) {
        pendingSubjCnt += 1;
      } else {
        gradedTotal += 1;
        st.total += 1;
        if (a.isCorrect) { correctCnt += 1; st.ok += 1; }
        else wrongIds.push(id);
      }
    });
    const score = gradedTotal ? Math.round((correctCnt / gradedTotal) * 100) : 0;
    const usedSec = Math.max(1, state.session.examDurationSec - state.session.examRemainingSec);
    return `
      <div class="max-w-3xl mx-auto space-y-5 fade-in">
        <div class="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm text-center space-y-3">
          <div class="text-xs font-semibold uppercase tracking-wider text-indigo-600">模考诊断报告</div>
          <div class="text-5xl font-extrabold ${score >= 80 ? 'text-emerald-600' : score >= 60 ? 'text-amber-600' : 'text-rose-600'}">${score}<span class="text-lg font-semibold text-slate-400"> 分</span></div>
          <div class="text-sm text-slate-600">客观已判答对 <strong>${correctCnt}</strong> / ${gradedTotal} 题 · 用时 ${formatSec(usedSec)}${pendingSubjCnt ? ` · 另有 <strong>${pendingSubjCnt}</strong> 道主观题待对照自评` : ''}</div>
          <div class="flex flex-wrap justify-center gap-2 pt-2">
            ${wrongIds.length ? `<button type="button" id="btn-exam-review-wrong" class="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">复盘错题 (${wrongIds.length}题)</button>` : ''}
            <button type="button" id="btn-exam-review-all" class="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">${pendingSubjCnt ? '查看整卷解析并自评简答题' : '查看整卷解析'}</button>
            <button type="button" id="btn-exam-back-dash" class="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">返回总览</button>
          </div>
        </div>
        <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h3 class="font-bold text-sm text-slate-900">分章节得分诊断</h3>
          <div class="space-y-2.5">
            ${[...chapStats.values()].filter(st => st.total > 0).map(st => {
              const pct = Math.round((st.ok / st.total) * 100);
              const col = pct < 60 ? 'bg-rose-500' : pct < 85 ? 'bg-amber-500' : 'bg-emerald-500';
              return `<div><div class="flex justify-between text-xs mb-1"><span class="font-medium text-slate-700">${escapeHtml(st.name)}</span><span class="text-slate-500">${st.ok}/${st.total} (${pct}%)</span></div><div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full ${col} rounded-full" style="width:${pct}%"></div></div></div>`;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  if (state.session.sessionCompleted) return renderPracticeSummaryCard();

  if (!state.session.queue.length) {
    return `<div class="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3"><p class="text-slate-600 font-medium">题库为空，请先导入或新增题目</p><button type="button" id="btn-go-bank" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">前往题库</button></div>`;
  }

  const qid = state.session.queue[state.session.index];
  const q = state.questions.find(item => item.id === qid);
  if (!q) {
    return `<div class="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3"><p class="text-slate-600 font-medium">当前队列题目已变更，请重新选择课程刷题</p><button type="button" id="btn-go-bank" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">前往题库</button></div>`;
  }

  // 切换题目时自动绑定本题独立演草板草稿记忆
  setActiveScratchQuestion(q.id);

  const course = getCourseById(q.courseId);
  const rec = getRecord(q.id);
  const ans = ensureSessionAnswer(q.id);
  const typeInfo = TYPE_META[q.type] || TYPE_META.single_choice;
  const isFlashcardHidden = state.session.studyMode && state.prefs.flashcardHideAnswer && !ans.revealedFlashcard;
  const showSolution = !state.session.isExam && ((state.session.studyMode && !isFlashcardHidden) || ans.submitted);
  const progressPct = Math.round(((state.session.index + 1) / state.session.queue.length) * 100);
  const slideAnim = state.session.slideDir === 'next' ? 'slide-next' : state.session.slideDir === 'prev' ? 'slide-prev' : 'fade-in';
  const safeImg = sanitizeImageUrl(q.image);
  const stemImgHtml = safeImg ? `<div class="mb-4"><img src="${escapeHtml(safeImg)}" alt="题目配图" class="max-w-full max-h-72 rounded-xl border border-slate-200 object-contain" /></div>` : '';

  let bodyHtml = '';
  if (q.type === 'single_choice' || q.type === 'multi_choice' || q.type === 'true_false') {
    const order = getOptionOrder(q, ans);
    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
    const optionsHtml = order.map((origIdx, displayIdx) => {
      const optText = q.options[origIdx];
      const isSelected = ans.userChoice.includes(origIdx);
      const isAnswer = q.answer.includes(origIdx);
      const isEliminated = !showSolution && ans.eliminated.includes(origIdx);

      let cls = 'border-slate-200 bg-white hover:border-indigo-300 hover:bg-indigo-50/40';
      let badgeCls = 'bg-slate-100 text-slate-600';
      let statusTag = '';
      let animCls = '';

      if (showSolution) {
        if (isAnswer && isSelected) {
          cls = 'border-emerald-500 bg-emerald-50/70 text-emerald-950';
          badgeCls = 'bg-emerald-600 text-white';
          statusTag = '<span class="text-[11px] font-bold text-emerald-600 shrink-0">✓ 选对</span>';
          if (ans.justGraded) animCls = 'anim-pop';
        } else if (isAnswer && !isSelected) {
          cls = q.type === 'multi_choice' && ans.submitted ? 'border-emerald-500 border-dashed bg-emerald-50/50 text-emerald-950' : 'border-emerald-500 bg-emerald-50/70 text-emerald-950';
          badgeCls = 'bg-emerald-600 text-white';
          if (q.type === 'multi_choice' && ans.submitted) statusTag = '<span class="text-[11px] font-bold text-emerald-600 shrink-0">漏选</span>';
        } else if (isSelected && !isAnswer) {
          cls = 'border-rose-400 bg-rose-50 text-rose-950';
          badgeCls = 'bg-rose-600 text-white';
          statusTag = '<span class="text-[11px] font-bold text-rose-600 shrink-0">✗ 误选</span>';
          if (ans.justGraded) animCls = 'anim-shake';
        }
      } else if (isSelected) {
        cls = 'border-indigo-600 bg-indigo-50/70 text-indigo-950 ring-1 ring-indigo-600';
        badgeCls = 'bg-indigo-600 text-white';
      } else if (isEliminated) {
        cls = 'border-slate-200 bg-slate-50 opacity-45 line-through';
      }

      return `
        <div class="flex items-stretch gap-1.5 ${animCls}">
          <button type="button" data-opt-orig="${origIdx}" ${showSolution ? 'disabled' : ''} class="opt-btn flex-1 text-left p-3.5 rounded-xl border transition flex items-start gap-3 ${cls} ${showSolution ? 'cursor-default' : 'cursor-pointer'}">
            <span class="w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${badgeCls}">
              ${q.type === 'true_false' ? (origIdx === 0 ? 'T' : 'F') : (letters[displayIdx] || displayIdx + 1)}
            </span>
            <span class="rich-content text-sm leading-relaxed flex-1">${renderRichText(optText)}</span>
            ${statusTag}
          </button>
          ${(!showSolution && q.type !== 'true_false') ? `
            <button type="button" data-elim-orig="${origIdx}" title="${isEliminated ? '恢复选项' : '排除该干扰项'}" class="w-10 rounded-xl border border-transparent hover:border-slate-200 text-slate-300 hover:text-slate-500 transition flex items-center justify-center shrink-0">
              <i data-lucide="${isEliminated ? 'rotate-ccw' : 'x'}" class="w-3.5 h-3.5"></i>
            </button>
          ` : ''}
        </div>
      `;
    }).join('');

    bodyHtml = `
      <div class="rich-content q-stem-text text-slate-900 mb-4">${renderRichText(q.stem, true)}</div>
      ${stemImgHtml}
      <div class="space-y-2">${optionsHtml}</div>
      ${isFlashcardHidden ? `
        <div class="mt-4">
          <button type="button" id="btn-reveal-flashcard" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition">点击揭晓答案与解析（主动回忆）</button>
        </div>
      ` : ''}
      ${(!showSolution && !isFlashcardHidden && (q.type === 'multi_choice' || state.session.isExam || !state.prefs.instantGrade)) ? `
        <div class="mt-4 flex items-center justify-between gap-3">
          <span class="text-xs text-slate-400 hidden sm:inline">快捷键：1-4 选答案，Enter 提交</span>
          <button type="button" id="btn-submit-answer" class="ml-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition">
            ${state.session.isExam ? '保存本题' : (q.type === 'multi_choice' ? `提交答案（已选 ${ans.userChoice.length} 项）` : '提交答案')}
          </button>
        </div>
      ` : ''}
    `;
  } else if (q.type === 'fill_blank') {
    // 使用安全管线内嵌挖空，绝不破坏代码块和 LaTeX 公式中的花括号
    const renderedStem = renderRichText(q.stem, true, (i) => {
      const val = ans.userBlanks[i] || '';
      let statusCls = '';
      if (showSolution && !state.session.studyMode) {
        const accepted = (Array.isArray(q.answer[i]) ? q.answer[i] : [q.answer[i] || '']).map(normalizeBlank);
        statusCls = (accepted.includes(normalizeBlank(val)) || ans.isCorrect === true) ? 'correct' : 'wrong';
      }
      const displayVal = (state.session.studyMode && !isFlashcardHidden)
        ? ((Array.isArray(q.answer[i]) ? q.answer[i][0] : q.answer[i]) || '')
        : val;
      return `<input type="text" data-blank-idx="${i}" value="${escapeHtml(displayVal)}" ${showSolution ? 'readonly' : ''} placeholder="空 ${i + 1}" class="blank-input ${statusCls}" />`;
    });
    bodyHtml = `
      <div class="rich-content q-stem-text text-slate-900 leading-loose mb-4">${renderedStem}</div>
      ${stemImgHtml}
      ${isFlashcardHidden ? `
        <button type="button" id="btn-reveal-flashcard" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition">点击揭晓答案与解析</button>
      ` : (!showSolution ? `
        <div class="mt-4 flex items-center justify-between gap-3">
          <span class="text-xs text-slate-400">自动兼容中英文标点与空格 · 回车跳下一空</span>
          <button type="button" id="btn-submit-answer" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition shrink-0">
            ${state.session.isExam ? '保存本题' : '提交核对'}
          </button>
        </div>
      ` : '')}
    `;
  } else if (q.type === 'short_answer') {
    bodyHtml = `
      <div class="rich-content q-stem-text text-slate-900 mb-4">${renderRichText(q.stem, true)}</div>
      ${stemImgHtml}
      ${!state.session.studyMode ? `<textarea id="short-answer-input" rows="3" ${(!state.session.isExam && ans.submitted) ? 'readonly' : ''} placeholder="写下你的思路关键词，或在草稿纸完成后点击查看参考答案..." class="w-full p-3 rounded-xl border border-slate-200 text-sm bg-slate-50 focus:bg-white focus:border-indigo-500 outline-none resize-y">${escapeHtml(ans.userText)}</textarea>` : ''}
      ${isFlashcardHidden ? `
        <button type="button" id="btn-reveal-flashcard" class="mt-3 w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition">点击揭晓参考答案与采分点</button>
      ` : (!showSolution ? `
        <div class="mt-4 flex justify-end">
          <button type="button" id="${state.session.isExam ? 'btn-submit-answer' : 'btn-reveal-short'}" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition">
            ${state.session.isExam ? '保存主观题作答' : '查看参考答案与采分点'}
          </button>
        </div>
      ` : '')}
    `;
  }

  let solutionHtml = '';
  if (showSolution) {
    let statusBanner = '';
    const needShortSelfGrade = q.type === 'short_answer' && !ans.selfGrade && (!state.session.studyMode || ans.submitted);
    if (needShortSelfGrade) {
      const kps = q.keyPoints || [];
      const hitRatio = kps.length ? ans.checkedKeyPoints.length / kps.length : null;
      statusBanner = `
        <div class="p-4 rounded-xl bg-indigo-50 border border-indigo-200 mb-4 space-y-2.5">
          <div class="text-xs font-semibold text-indigo-900">
            ${kps.length ? `勾选下方你想到的采分点（已命中 ${ans.checkedKeyPoints.length}/${kps.length}），确认掌握度：` : '对照参考答案评估你的掌握度：'}
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="button" data-self-grade="mastered" class="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold ${hitRatio !== null && hitRatio >= 0.8 ? 'ring-2 ring-offset-1 ring-emerald-400' : ''}">完全掌握</button>
            <button type="button" data-self-grade="partial" class="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold ${hitRatio !== null && hitRatio > 0 && hitRatio < 0.8 ? 'ring-2 ring-offset-1 ring-amber-400' : ''}">漏了要点（入错题）</button>
            <button type="button" data-self-grade="missed" class="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold ${hitRatio === 0 ? 'ring-2 ring-offset-1 ring-rose-400' : ''}">不会（入错题）</button>
          </div>
        </div>
      `;
    } else if (!state.session.studyMode && ans.isCorrect === true) {
      statusBanner = `
        <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex flex-wrap items-center justify-between gap-2 mb-4">
          <span class="flex items-center gap-2"><i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-600"></i> 回答正确！${ans.durationSec ? `<span class="text-xs font-normal opacity-75">(${ans.durationSec}秒)</span>` : ''}</span>
          ${state.session.autoNextPending ? `<button type="button" id="btn-cancel-autonext" class="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-xs font-semibold text-emerald-700 hover:bg-emerald-100">停住看解析</button>` : ''}
        </div>
      `;
    } else if (!state.session.studyMode && ans.isCorrect === false) {
      statusBanner = `
        <div class="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold flex flex-wrap items-center justify-between gap-2 mb-4">
          <span class="flex items-center gap-2"><i data-lucide="x-circle" class="w-4 h-4 text-rose-600"></i> 回答有误，已收入错题本</span>
          ${q.type === 'fill_blank' ? `<button type="button" id="btn-override-correct" class="px-2.5 py-1 rounded-lg bg-white border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-100">等价答案·标为正确</button>` : ''}
        </div>
      `;
    }

    let answerDisplay = '';
    if (q.type === 'fill_blank') {
      const blanksText = q.answer.map((arr, idx) => `空${idx + 1}：${Array.isArray(arr) ? arr.join(' / ') : arr}`).join('； ');
      answerDisplay = `<div class="mb-3"><span class="text-xs font-semibold text-slate-400">参考答案</span><div class="rich-content text-sm font-medium text-emerald-800 mt-1">${renderRichText(blanksText)}</div></div>`;
    } else if (q.type === 'short_answer') {
      const kpHtml = (q.keyPoints && q.keyPoints.length)
        ? `<div class="mb-3"><span class="text-xs font-semibold text-slate-400">核心采分点（可点击勾选自查）</span><div class="flex flex-wrap gap-1.5 mt-1.5">${q.keyPoints.map((kp, ki) => {
            const checked = ans.checkedKeyPoints.includes(ki);
            return `<button type="button" data-kp-idx="${ki}" class="px-2.5 py-1 rounded-lg border text-xs font-medium transition flex items-center gap-1 ${checked ? 'bg-emerald-100 border-emerald-400 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-800'}">${checked ? '✓ ' : '○ '}${escapeHtml(kp)}</button>`;
          }).join('')}</div></div>`
        : '';
      answerDisplay = `${kpHtml}<div class="mb-3"><span class="text-xs font-semibold text-slate-400">参考答案</span><div class="rich-content text-sm text-slate-800 leading-relaxed mt-1">${renderRichText(q.answer[0] || '')}</div></div>`;
    }

    const aiExplainText = state.aiTutor.contentByQid[q.id] || '';
    const isAiOpen = state.aiTutor.openQid === q.id;

    solutionHtml = `
      <div id="solution-panel" class="mt-5 pt-4 border-t border-slate-200 fade-in scroll-mt-16">
        ${statusBanner}
        <div class="bg-slate-50 rounded-xl p-4 border border-slate-200/80 space-y-3">
          ${answerDisplay}
          <div>
            <span class="text-xs font-semibold text-slate-400">题目解析</span>
            <div class="rich-content text-sm text-slate-700 leading-relaxed mt-1">${renderRichText(q.analysis || '暂无解析')}</div>
          </div>
        </div>

        ${!state.session.studyMode && ans.isCorrect === true ? `
          <div class="mt-3 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-100/80 text-xs">
            <span class="text-slate-500 flex flex-wrap items-center gap-1.5">
              <span>下次艾宾浩斯复习：<strong>${formatSrsInterval(rec.intervalDays || 1)}</strong></span>
              ${rec.examCompressed ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold" title="临近考期已自动缩短复习间隔，避免排到考试之后">⚡考前冲刺排期</span>` : ''}
            </span>
            <div class="flex items-center gap-1.5">
              <button type="button" data-srs-rate="5" class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-emerald-700 font-medium">秒杀</button>
              <button type="button" data-srs-rate="4" class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-indigo-700 font-medium">掌握</button>
              <button type="button" data-srs-rate="3" class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-amber-700 font-medium">模糊</button>
            </div>
          </div>
        ` : ''}

        <!-- AI 深度答疑 + Python 独立 Worker 实跑沙箱工具栏 -->
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" id="btn-ask-ai-tutor" class="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition inline-flex items-center gap-1.5">
            <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
            <span>${aiExplainText ? (isAiOpen ? '收起 AI 助教讲解' : '查看 AI 助教讲解') : '✨ AI 深度剖析错因'}</span>
          </button>
          <button type="button" id="btn-copy-ai-tutor-prompt" title="无需 API Key，一键复制本题与你的错选去任意大模型提问" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium transition inline-flex items-center gap-1">
            <i data-lucide="copy" class="w-3.5 h-3.5"></i> 复制答疑提问词
          </button>
          ${isCodingQuestion(q, course) ? `
            <button type="button" id="btn-toggle-pyrunner" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition inline-flex items-center gap-1.5">
              <i data-lucide="terminal" class="w-3.5 h-3.5"></i>
              <span>${state.pyRunner.openQid === q.id ? '收起代码编译器' : '▶ 运行代码 / 编译器'}</span>
            </button>
          ` : ''}
        </div>

        ${isAiOpen ? `
          <div class="ai-tutor-box mt-2.5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2 fade-in">
            <div class="flex items-center justify-between text-xs">
              <span class="font-bold text-indigo-900 flex items-center gap-1.5"><i data-lucide="bot" class="w-4 h-4 text-indigo-600"></i> AI 助教针对性剖析</span>
              <div class="flex items-center gap-2">
                <button type="button" id="btn-ai-tutor-cfg" class="text-indigo-600 hover:underline">切换模型/密钥</button>
                ${!state.aiTutor.loading && aiExplainText ? `<button type="button" id="btn-ai-tutor-regen" class="text-indigo-600 hover:underline">重新生成</button>` : ''}
              </div>
            </div>
            ${state.aiTutor.loading && !aiExplainText ? `<div id="ai-tutor-loading" class="text-xs text-indigo-700 py-2 animate-pulse">AI 助教正在结合你的选项与考点深度推演中...</div>` : ''}
            ${state.aiTutor.error ? `<div class="text-xs text-rose-600 font-medium">${escapeHtml(state.aiTutor.error)}</div>` : ''}
            <div id="ai-tutor-stream-body" class="rich-content text-sm text-slate-800 leading-relaxed ${aiExplainText ? '' : 'hidden'}">${aiExplainText ? renderRichText(aiExplainText) : ''}</div>
          </div>
        ` : ''}

        ${state.pyRunner.openQid === q.id ? `
          <div class="mt-2.5 rounded-xl border border-slate-700 bg-slate-900 text-slate-100 p-3 space-y-2 fade-in">
            <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <div class="flex items-center gap-1">
                <button type="button" data-runner-lang="python" class="px-2 py-0.5 rounded-md font-semibold transition ${state.pyRunner.lang !== 'c' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}">Python 3</button>
                <button type="button" data-runner-lang="c" class="px-2 py-0.5 rounded-md font-semibold transition ${state.pyRunner.lang === 'c' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}">C (GCC)</button>
              </div>
              <div class="flex items-center gap-1.5">
                ${state.pyRunner.running && state.pyRunner.lang !== 'c' ? `<button type="button" id="btn-stop-pycode" class="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold">■ 终止运行</button>` : ''}
                <button type="button" id="btn-run-pycode" ${state.pyRunner.running ? 'disabled' : ''} class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold">${state.pyRunner.running ? '运行中...' : '▶ 运行代码'}</button>
              </div>
            </div>
            <textarea id="pyrunner-code" rows="6" spellcheck="false" class="w-full p-2.5 rounded-lg bg-slate-950 text-emerald-300 font-mono text-xs border border-slate-700 outline-none">${escapeHtml(state.pyRunner.code)}</textarea>
            ${state.pyRunner.output ? `<pre class="p-2.5 rounded-lg bg-black/60 text-slate-200 font-mono text-xs whitespace-pre-wrap overflow-x-auto m-0">${escapeHtml(state.pyRunner.output)}</pre>` : ''}
          </div>
        ` : ''}

        <div class="mt-3.5">
          <label class="text-xs font-semibold text-slate-500 flex items-center gap-1.5 mb-1">
            <i data-lucide="notebook-pen" class="w-3.5 h-3.5"></i> 个人笔记（私有自动保存）
          </label>
          <textarea id="personal-note-input" rows="2" placeholder="记下易错点、口诀或推导..." class="w-full p-2.5 rounded-xl border border-slate-200 text-sm bg-white outline-none resize-y">${escapeHtml(q.note || '')}</textarea>
        </div>
      </div>
    `;
  }

  const navCells = state.session.queue.map((id, idx) => {
    const a = state.session.answers[id];
    const recNav = getRecord(id);
    let cls = 'bg-slate-100 text-slate-600 hover:bg-slate-200';
    if (idx === state.session.index) cls = 'bg-indigo-600 text-white ring-2 ring-indigo-300';
    else if (recNav.flagged) cls = 'bg-amber-100 text-amber-800 border border-amber-300';
    else if (state.session.isExam && !state.session.examFinished) {
      const hasDraft = a && ((a.userChoice && a.userChoice.length) || (a.userBlanks && a.userBlanks.some(Boolean)) || (a.userText && a.userText.trim()));
      if (hasDraft) cls = 'bg-indigo-100 text-indigo-800';
    } else if (a && a.submitted) {
      if (a.isCorrect === true) cls = 'bg-emerald-100 text-emerald-700';
      else if (a.isCorrect === false) cls = 'bg-rose-100 text-rose-700';
      else cls = 'bg-amber-100 text-amber-700';
    } else if (!state.session.isExam && recNav.attempts > 0) {
      cls = recNav.lastResult === 'correct' ? 'bg-emerald-100/80 text-emerald-700' : 'bg-rose-100/80 text-rose-700';
    }
    return `<button type="button" data-jump-idx="${idx}" class="w-8 h-8 rounded-lg text-xs font-semibold transition ${cls}">${idx + 1}</button>`;
  }).join('');

  const isLast = state.session.index >= state.session.queue.length - 1;
  const isSplit = Boolean(state.prefs.splitScratchpad);
  const isOwner = isCourseOwner(q.courseId);

  return `
    <div class="${isSplit ? 'max-w-6xl' : 'max-w-3xl'} mx-auto ${isSplit ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start' : ''}">
      <div class="${isSplit ? 'lg:col-span-7' : ''} space-y-3.5">
        <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div class="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-300" style="width: ${progressPct}%"></div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 shadow-sm space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              ${state.prefs.focusMode ? `<button type="button" id="btn-exit-focus" title="退出专注模式" class="p-1 rounded-lg bg-slate-100 text-slate-600 shrink-0"><i data-lucide="minimize-2" class="w-3.5 h-3.5"></i></button>` : ''}
              <span class="font-semibold text-sm text-slate-900 truncate">${escapeHtml(state.session.title)}</span>
              <span class="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">${state.session.index + 1}/${state.session.queue.length}</span>
              ${state.session.isExam ? `<span class="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0 flex items-center gap-1"><i data-lucide="timer" class="w-3.5 h-3.5"></i><span id="exam-timer-text">${formatSec(state.session.examRemainingSec)}</span></span>` : ''}
            </div>
            <div class="flex items-center gap-1.5 shrink-0 text-xs">
              <button type="button" id="btn-toggle-split-scratch" title="iPad/大屏分屏演草板 (快捷键 D)" class="hidden lg:inline-flex px-2.5 py-1.5 rounded-lg border text-xs font-medium items-center gap-1 transition ${isSplit ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
                <i data-lucide="columns-2" class="w-3.5 h-3.5"></i>
                <span>${isSplit ? '关闭分屏' : '分屏草稿'}</span>
              </button>
              <button type="button" id="btn-open-scratchpad" title="悬浮草稿纸（按题自动记忆草稿）" class="p-2 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 flex items-center gap-1 ${isSplit ? 'lg:hidden' : ''}">
                <i data-lucide="pencil-line" class="w-3.5 h-3.5"></i>
                <span class="hidden sm:inline">草稿纸</span>
              </button>
              ${state.session.isExam ? `
                <button type="button" id="btn-finish-exam" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold">交卷</button>
              ` : `
                <button type="button" id="btn-toggle-settings" title="刷题设置" class="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 ${state.session.showSettings ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
                  <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5"></i>
                  <span class="hidden sm:inline">设置</span>
                </button>
              `}
              <button type="button" id="btn-toggle-nav" class="px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 ${state.session.showNav ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
                <i data-lucide="grid-2x2" class="w-3.5 h-3.5"></i>
                <span>${state.session.showNav ? '收起' : '答题卡'}</span>
              </button>
            </div>
          </div>

          ${(!state.session.isExam && state.session.showSettings) ? `
            <div class="pt-2.5 border-t border-slate-100 space-y-2.5 text-xs fade-in">
              <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                <label class="flex items-center gap-1.5 text-slate-600 cursor-pointer select-none"><input type="checkbox" id="toggle-instant" class="rounded text-indigo-600" ${state.prefs.instantGrade ? 'checked' : ''} /><span>单选即判</span></label>
                <label class="flex items-center gap-1.5 text-slate-600 cursor-pointer select-none"><input type="checkbox" id="toggle-autonext" class="rounded text-indigo-600" ${state.prefs.autoNextOnCorrect ? 'checked' : ''} /><span>答对自动下题</span></label>
                <label class="flex items-center gap-1.5 text-slate-600 cursor-pointer select-none"><input type="checkbox" id="toggle-study-mode" class="rounded text-indigo-600" ${state.session.studyMode ? 'checked' : ''} /><span>背题模式</span></label>
                <label class="flex items-center gap-1.5 text-slate-600 cursor-pointer select-none"><input type="checkbox" id="toggle-flashcard" class="rounded text-indigo-600" ${state.prefs.flashcardHideAnswer ? 'checked' : ''} /><span>背题翻转遮答案</span></label>
                <label class="flex items-center gap-1.5 text-slate-600 cursor-pointer select-none"><input type="checkbox" id="toggle-shuffle" class="rounded text-indigo-600" ${state.session.shuffleOptions ? 'checked' : ''} /><span>选项乱序</span></label>
                <label class="flex items-center gap-1.5 text-slate-600 cursor-pointer select-none"><input type="checkbox" id="toggle-focus" class="rounded text-indigo-600" ${state.prefs.focusMode ? 'checked' : ''} /><span>专注全屏</span></label>
                <label class="flex items-center gap-1.5 text-slate-600 cursor-pointer select-none"><input type="checkbox" id="toggle-sound" class="rounded text-indigo-600" ${state.prefs.soundEnabled ? 'checked' : ''} /><span>提示音</span></label>
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                <div class="flex items-center gap-1.5">
                  <span class="text-slate-500">字号：</span>
                  ${[['sm','小'],['base','标准'],['lg','大']].map(([k,l]) => `<button type="button" data-font-sz="${k}" class="px-2 py-0.5 rounded border ${state.prefs.fontSize === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white border-slate-200 text-slate-600'}">${l}</button>`).join('')}
                </div>
                <button type="button" id="btn-reset-session" class="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 font-medium">重做本套</button>
              </div>
            </div>
          ` : ''}
        </div>

        ${state.session.showNav ? `
          <div class="bg-white rounded-2xl border border-indigo-200 p-4 shadow-sm fade-in">
            <div class="flex items-center justify-between mb-3">
              <div class="flex flex-wrap items-center gap-3">
                <h3 class="font-bold text-sm text-slate-900">答题卡</h3>
                <div class="flex items-center gap-2.5 text-[11px] text-slate-500">
                  <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-emerald-200"></span>对</span>
                  <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-rose-200"></span>错</span>
                  <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded bg-amber-200"></span>存疑</span>
                </div>
              </div>
              <button type="button" id="btn-close-nav" class="text-xs text-slate-400 hover:text-slate-700 flex items-center gap-1"><i data-lucide="x" class="w-4 h-4"></i> 收起</button>
            </div>
            <div class="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto pr-1">${navCells}</div>
          </div>
        ` : ''}

        <div id="question-swipe-card" class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm ${slideAnim}">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-xs font-semibold px-2.5 py-0.5 rounded-full border ${typeInfo.color}">${typeInfo.label}</span>
              <span class="text-xs font-medium text-slate-600">${escapeHtml(course.name)}</span>
              ${q.chapter ? `<span class="text-xs text-slate-400">· ${escapeHtml(q.chapter)}</span>` : ''}
              ${(q.tags || []).map(tg => `<span class="text-[11px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">#${escapeHtml(tg)}</span>`).join('')}
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" id="btn-toggle-flag" title="标记存疑 (M)" class="w-9 h-9 rounded-xl border flex items-center justify-center transition ${rec.flagged ? 'bg-amber-50 border-amber-300 text-amber-600' : 'bg-white border-slate-200 text-slate-400 hover:text-amber-600'}">
                <i data-lucide="flag" class="w-4 h-4"></i>
              </button>
              <button type="button" id="btn-toggle-wrong" title="错题本" class="w-9 h-9 rounded-xl border flex items-center justify-center transition ${rec.inWrongBook ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-200 text-slate-400 hover:text-rose-600'}">
                <i data-lucide="bookmark-x" class="w-4 h-4"></i>
              </button>
              <button type="button" id="btn-toggle-fav" title="收藏 (S)" class="w-9 h-9 rounded-xl border flex items-center justify-center transition ${rec.favorite ? 'bg-amber-50 border-amber-200 text-amber-600' : 'bg-white border-slate-200 text-slate-400 hover:text-amber-500'}">
                <i data-lucide="star" class="w-4 h-4"></i>
              </button>
              <button type="button" id="btn-inline-edit-q" title="${isOwner ? '就地纠错 (E)' : '共享课只读：点击克隆副本或反馈纠错'}" class="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-400 hover:text-indigo-600 flex items-center justify-center transition">
                <i data-lucide="${isOwner ? 'pencil' : 'git-fork'}" class="w-4 h-4"></i>
              </button>
            </div>
          </div>

          ${bodyHtml}
          ${solutionHtml}
        </div>

        <div class="pt-1 pb-6 flex items-center justify-between gap-3">
          <button type="button" id="btn-prev-q" ${state.session.index === 0 ? 'disabled' : ''} class="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-700 disabled:opacity-40 transition flex items-center gap-1 shadow-sm">
            <i data-lucide="chevron-left" class="w-4 h-4"></i> 上一题
          </button>
          <span class="text-[11px] text-slate-400 hidden md:inline">妙控键盘：1-4 选 · Enter 交 · ←/→ 切题 · D 分屏草稿 · M 存疑 · G 答题卡</span>
          ${isLast && !state.session.isExam ? `
            <button type="button" id="btn-complete-session" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition flex items-center gap-1 shadow-sm">
              完成并结算 <i data-lucide="check" class="w-4 h-4"></i>
            </button>
          ` : `
            <button type="button" id="btn-next-q" ${isLast ? 'disabled' : ''} class="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-40 transition flex items-center gap-1 shadow-sm">
              下一题 <i data-lucide="chevron-right" class="w-4 h-4"></i>
            </button>
          `}
        </div>
      </div>

      ${isSplit ? `
        <aside class="hidden lg:flex lg:col-span-5 sticky top-16 flex-col bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden fade-in no-select-pad">
          <div class="px-3.5 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 text-xs font-bold text-slate-900">
              <i data-lucide="pencil-line" class="w-4 h-4 text-indigo-600"></i> Retina 演草板 <span class="text-[10px] font-normal text-slate-400">(本题专属)</span>
              <label class="flex items-center gap-1 text-[11px] font-medium text-slate-500 cursor-pointer select-none" title="开启后忽略手掌触摸，仅支持 Apple Pencil 或鼠标">
                <input type="checkbox" id="split-pencil-only" class="rounded text-indigo-600" ${state.prefs.pencilOnly ? 'checked' : ''} />
                <span>仅笔</span>
              </label>
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" data-split-pen="#1e293b" class="w-5 h-5 rounded-full bg-slate-800 ${!scratchEraser && scratchColor === '#1e293b' ? 'ring-2 ring-offset-1 ring-indigo-500' : ''}" title="黑笔"></button>
              <button type="button" data-split-pen="#4f46e5" class="w-5 h-5 rounded-full bg-indigo-600 ${!scratchEraser && scratchColor === '#4f46e5' ? 'ring-2 ring-offset-1 ring-indigo-500' : ''}" title="蓝笔"></button>
              <button type="button" data-split-pen="#e11d48" class="w-5 h-5 rounded-full bg-rose-600 ${!scratchEraser && scratchColor === '#e11d48' ? 'ring-2 ring-offset-1 ring-indigo-500' : ''}" title="红笔"></button>
              <button type="button" id="btn-split-eraser" class="px-2 py-1 rounded-lg text-[11px] font-medium ${scratchEraser ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}">橡皮</button>
              <button type="button" id="btn-split-undo" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700">撤回</button>
              <button type="button" id="btn-split-clear" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700">清空本题</button>
            </div>
          </div>
          <div class="relative scratch-grid" style="height: calc(100vh - 155px); min-height: 440px;">
            <canvas id="split-scratch-canvas" class="w-full h-full touch-none cursor-crosshair block"></canvas>
          </div>
        </aside>
      ` : ''}
    </div>
  `;
}

function scrollToSolutionPanel() {
  setTimeout(() => {
    const el = document.getElementById('solution-panel');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 60);
}

function goQuestion(delta) {
  cancelAutoNext();
  if (typeof flushPendingSave === 'function') flushPendingSave();
  const nextIdx = state.session.index + delta;
  if (nextIdx >= 0 && nextIdx < state.session.queue.length) {
    state.session.index = nextIdx;
    state.session.slideDir = delta > 0 ? 'next' : 'prev';
    questionShownAt = Date.now();
    saveState();
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function submitCurrentQuestion() {
  if (typeof flushPendingSave === 'function') flushPendingSave();
  const qid = state.session.queue[state.session.index];
  const q = state.questions.find(item => item.id === qid);
  if (!q) return;
  const ans = ensureSessionAnswer(qid);
  if (!state.session.isExam && ans.submitted) return;

  ans.durationSec = Math.max(1, Math.round((Date.now() - questionShownAt) / 1000));

  if (q.type === 'single_choice' || q.type === 'multi_choice' || q.type === 'true_false') {
    if (!ans.userChoice.length) { showToast('请先选择一个选项', 'error'); return; }
    if (state.session.isExam) {
      saveState();
      showToast('本题已保存', 'info');
      if (state.session.index < state.session.queue.length - 1) goQuestion(1);
      return;
    }
    const sortedUser = [...ans.userChoice].sort((a, b) => a - b);
    const sortedAns = [...q.answer].sort((a, b) => a - b);
    ans.isCorrect = sortedUser.length === sortedAns.length && sortedUser.every((v, i) => v === sortedAns[i]);
    ans.submitted = true;
    ans.justGraded = true;
    playFeedbackSound(ans.isCorrect);
    recordOutcome(qid, ans.isCorrect);

    if (ans.isCorrect && state.prefs.autoNextOnCorrect && state.session.index < state.session.queue.length - 1) {
      state.session.autoNextPending = true;
      render();
      ans.justGraded = false;
      if (autoNextTimer) clearTimeout(autoNextTimer);
      autoNextTimer = setTimeout(() => {
        if (state.activeView === 'practice' && state.session.autoNextPending && state.session.index < state.session.queue.length - 1) {
          state.session.autoNextPending = false;
          goQuestion(1);
        }
      }, 800);
    } else {
      render();
      ans.justGraded = false;
      scrollToSolutionPanel();
    }
  } else if (q.type === 'fill_blank') {
    const inputs = document.querySelectorAll('[data-blank-idx]');
    ans.userBlanks = Array.from(inputs).map(inp => inp.value);
    if (state.session.isExam) {
      saveState();
      showToast('本题已保存', 'info');
      if (state.session.index < state.session.queue.length - 1) goQuestion(1);
      return;
    }
    let allCorrect = true;
    for (let i = 0; i < q.answer.length; i++) {
      const accepted = (Array.isArray(q.answer[i]) ? q.answer[i] : [q.answer[i]]).map(normalizeBlank);
      if (!accepted.includes(normalizeBlank(ans.userBlanks[i]))) { allCorrect = false; break; }
    }
    ans.isCorrect = allCorrect;
    ans.submitted = true;
    playFeedbackSound(allCorrect);
    recordOutcome(qid, allCorrect);
    render();
    scrollToSolutionPanel();
  } else if (q.type === 'short_answer' && state.session.isExam) {
    saveState();
    showToast('主观题作答已保存', 'info');
    if (state.session.index < state.session.queue.length - 1) goQuestion(1);
  }
}

async function triggerAiTutorExplain(q, ans, forceRegen = false) {
  if (!hasAiConfig()) {
    openAiConfigModal(() => triggerAiTutorExplain(q, ans, true));
    return;
  }
  state.aiTutor.openQid = q.id;
  if (!forceRegen && state.aiTutor.contentByQid[q.id]) {
    render();
    return;
  }
  state.aiTutor.loading = true;
  state.aiTutor.error = '';
  state.aiTutor.contentByQid[q.id] = '';
  render();
  let lastPaint = 0;
  try {
    const prompt = buildTutorPromptForQuestion(q, ans);
    const reply = await callAiChat([
      { role: 'system', content: '你是一位擅长一针见血讲透大学期末考点的金牌助教。' },
      { role: 'user', content: prompt }
    ], 0.3, partial => {
      state.aiTutor.contentByQid[q.id] = partial;
      const now = Date.now();
      if (now - lastPaint > 60) {
        lastPaint = now;
        const bodyEl = document.getElementById('ai-tutor-stream-body');
        const loadEl = document.getElementById('ai-tutor-loading');
        if (loadEl) loadEl.classList.add('hidden');
        if (bodyEl) {
          bodyEl.classList.remove('hidden');
          bodyEl.innerHTML = renderRichText(partial);
        }
      }
    });
    state.aiTutor.contentByQid[q.id] = reply;
  } catch (e) {
    state.aiTutor.error = 'AI 助教请求失败：' + e.message;
  } finally {
    state.aiTutor.loading = false;
    render();
  }
}

function bindPracticeEvents() {
  if (state.session.isExam && state.session.examFinished) {
    document.getElementById('btn-exam-review-wrong')?.addEventListener('click', () => {
      const wrongIds = state.session.queue.filter(id => state.session.answers[id] && state.session.answers[id].isCorrect === false);
      startSession(wrongIds, '模考错题复盘', true, 'exam_review_wrong', true);
    });
    document.getElementById('btn-exam-review-all')?.addEventListener('click', () => {
      state.session.isExam = false;
      state.session.studyMode = false;
      state.session.index = 0;
      render();
    });
    document.getElementById('btn-exam-back-dash')?.addEventListener('click', () => { state.activeView = 'dashboard'; render(); });
    return;
  }

  if (state.session.sessionCompleted) {
    document.getElementById('btn-sum-redo-wrong')?.addEventListener('click', () => {
      const wrongIds = state.session.queue.filter(id => state.session.answers[id] && state.session.answers[id].isCorrect === false);
      startSession(wrongIds, '本轮错题专项重刷', false, 'redo_round_wrong', true);
    });
    document.getElementById('btn-sum-review-flag')?.addEventListener('click', () => {
      const fIds = state.session.queue.filter(id => getRecord(id).flagged);
      startSession(fIds, '存疑题复查', false, 'review_flagged', true);
    });
    document.getElementById('btn-sum-back-q')?.addEventListener('click', () => { state.session.sessionCompleted = false; render(); });
    document.getElementById('btn-sum-dash')?.addEventListener('click', () => { state.session.sessionCompleted = false; state.activeView = 'dashboard'; render(); });
    return;
  }

  const goBank = document.getElementById('btn-go-bank');
  if (goBank) { goBank.addEventListener('click', () => { state.activeView = 'bank'; render(); }); return; }

  const qid = state.session.queue[state.session.index];
  const q = state.questions.find(item => item.id === qid);
  if (!q) return;
  const ans = ensureSessionAnswer(qid);

  document.getElementById('btn-exit-focus')?.addEventListener('click', () => { state.prefs.focusMode = false; if (typeof touchPrefs === 'function') touchPrefs(); saveState(); render(); });
  document.getElementById('btn-open-scratchpad')?.addEventListener('click', openScratchpad);
  document.getElementById('btn-toggle-split-scratch')?.addEventListener('click', () => {
    state.prefs.splitScratchpad = !state.prefs.splitScratchpad;
    if (typeof touchPrefs === 'function') touchPrefs();
    saveState();
    render();
  });

  const splitCanvas = document.getElementById('split-scratch-canvas');
  if (splitCanvas) {
    bindPointerCanvas(splitCanvas, () => state.prefs.pencilOnly);
    redrawScratchCanvas(splitCanvas);
    document.getElementById('split-pencil-only')?.addEventListener('change', e => { state.prefs.pencilOnly = e.target.checked; if (typeof touchPrefs === 'function') touchPrefs(); saveState(); });
    const syncSplitToolUI = () => {
      document.querySelectorAll('[data-split-pen]').forEach(b => {
        const active = !scratchEraser && scratchColor === b.dataset.splitPen;
        b.classList.toggle('ring-2', active);
        b.classList.toggle('ring-offset-1', active);
        b.classList.toggle('ring-indigo-500', active);
      });
      const eb = document.getElementById('btn-split-eraser');
      if (eb) {
        eb.classList.toggle('bg-indigo-600', scratchEraser);
        eb.classList.toggle('text-white', scratchEraser);
        eb.classList.toggle('bg-slate-100', !scratchEraser);
        eb.classList.toggle('text-slate-700', !scratchEraser);
      }
    };
    document.querySelectorAll('[data-split-pen]').forEach(btn => {
      btn.addEventListener('click', () => { scratchEraser = false; scratchColor = btn.dataset.splitPen; syncSplitToolUI(); });
    });
    document.getElementById('btn-split-eraser')?.addEventListener('click', () => { scratchEraser = !scratchEraser; syncSplitToolUI(); });
    document.getElementById('btn-split-undo')?.addEventListener('click', undoScratchStroke);
    document.getElementById('btn-split-clear')?.addEventListener('click', clearScratchStrokes);
  }

  document.getElementById('btn-cancel-autonext')?.addEventListener('click', () => { cancelAutoNext(); scrollToSolutionPanel(); });
  document.getElementById('btn-reveal-flashcard')?.addEventListener('click', () => { ans.revealedFlashcard = true; render(); scrollToSolutionPanel(); });
  document.getElementById('btn-toggle-settings')?.addEventListener('click', () => {
    state.session.showSettings = !state.session.showSettings;
    if (state.session.showSettings) state.session.showNav = false;
    render();
  });
  document.getElementById('btn-toggle-nav')?.addEventListener('click', () => {
    state.session.showNav = !state.session.showNav;
    if (state.session.showNav) state.session.showSettings = false;
    render();
  });
  document.getElementById('btn-close-nav')?.addEventListener('click', () => { state.session.showNav = false; render(); });

  const bindChk = (id, fn, isPref = true) => { document.getElementById(id)?.addEventListener('change', e => { fn(e.target.checked); if (isPref && typeof touchPrefs === 'function') touchPrefs(); saveState(); render(); }); };
  bindChk('toggle-instant', v => { state.prefs.instantGrade = v; });
  bindChk('toggle-autonext', v => { state.prefs.autoNextOnCorrect = v; });
  bindChk('toggle-study-mode', v => { state.session.studyMode = v; }, false);
  bindChk('toggle-flashcard', v => { state.prefs.flashcardHideAnswer = v; });
  bindChk('toggle-focus', v => { state.prefs.focusMode = v; });
  bindChk('toggle-sound', v => { state.prefs.soundEnabled = v; });
  document.getElementById('toggle-shuffle')?.addEventListener('change', e => {
    state.session.shuffleOptions = e.target.checked;
    Object.keys(state.session.answers).forEach(id => { if (!state.session.answers[id].submitted) state.session.answers[id].optionOrder = null; });
    render();
  });
  document.querySelectorAll('[data-font-sz]').forEach(b => {
    b.addEventListener('click', () => { state.prefs.fontSize = b.dataset.fontSz; if (typeof touchPrefs === 'function') touchPrefs(); saveState(); render(); });
  });

  document.getElementById('btn-finish-exam')?.addEventListener('click', () => {
    if (typeof flushPendingSave === 'function') flushPendingSave();
    openConfirmModal('确认交卷？', '交卷后立即计算客观题得分并生成章节诊断报告。', finishMockExam);
  });
  document.getElementById('btn-reset-session')?.addEventListener('click', () => openConfirmModal('重新开始本套练习？', '将清空当前这组题的已选答案并回到第 1 题（错题本与笔记不受影响）。', () => {
    cancelAutoNext();
    state.session.index = 0; state.session.answers = {}; state.session.showSettings = false;
    questionShownAt = Date.now();
    saveState(); showToast('已重置到第 1 题', 'info'); render();
  }));

  document.querySelectorAll('.opt-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      if ((!state.session.isExam && ans.submitted) || state.session.studyMode) return;
      const origIdx = Number(btn.dataset.optOrig);
      ans.eliminated = ans.eliminated.filter(x => x !== origIdx);
      if (q.type === 'multi_choice') {
        ans.userChoice = ans.userChoice.includes(origIdx) ? ans.userChoice.filter(x => x !== origIdx) : [...ans.userChoice, origIdx];
        saveState(); render();
      } else {
        ans.userChoice = [origIdx];
        saveState();
        if (!state.session.isExam && state.prefs.instantGrade) submitCurrentQuestion();
        else render();
      }
    });
  });

  document.querySelectorAll('[data-elim-orig]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.elimOrig);
      if (ans.eliminated.includes(idx)) ans.eliminated = ans.eliminated.filter(x => x !== idx);
      else { ans.eliminated.push(idx); ans.userChoice = ans.userChoice.filter(x => x !== idx); }
      render();
    });
  });

  const blankInputs = Array.from(document.querySelectorAll('[data-blank-idx]'));
  blankInputs.forEach((inp, bi) => {
    inp.addEventListener('input', e => { ans.userBlanks[Number(inp.dataset.blankIdx)] = e.target.value; debouncedSaveProgress(); });
    inp.addEventListener('keydown', e => {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        if (bi < blankInputs.length - 1) blankInputs[bi + 1].focus({ preventScroll: true });
        else submitCurrentQuestion();
      }
    });
  });

  document.getElementById('short-answer-input')?.addEventListener('input', e => { ans.userText = e.target.value; debouncedSaveProgress(); });
  document.getElementById('btn-submit-answer')?.addEventListener('click', submitCurrentQuestion);
  document.getElementById('btn-reveal-short')?.addEventListener('click', () => { if (typeof flushPendingSave === 'function') flushPendingSave(); ans.submitted = true; saveState(); render(); scrollToSolutionPanel(); });

  document.querySelectorAll('[data-kp-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      const ki = Number(btn.dataset.kpIdx);
      ans.checkedKeyPoints = ans.checkedKeyPoints.includes(ki) ? ans.checkedKeyPoints.filter(x => x !== ki) : [...ans.checkedKeyPoints, ki];
      render();
    });
  });

  document.querySelectorAll('[data-self-grade]').forEach(btn => {
    btn.addEventListener('click', () => {
      const g = btn.dataset.selfGrade;
      ans.selfGrade = g;
      ans.isCorrect = g === 'mastered';
      playFeedbackSound(ans.isCorrect);
      recordOutcome(qid, ans.isCorrect, g === 'mastered' ? 4 : g === 'partial' ? 2 : 1);
      render();
    });
  });

  document.getElementById('btn-override-correct')?.addEventListener('click', () => {
    ans.isCorrect = true;
    const r = getRecord(qid);
    r.correctCount += 1; r.wrongCount = Math.max(0, r.wrongCount - 1); r.inWrongBook = false; r.lastResult = 'correct';
    applySrsUpdate(r, 4, q.courseId);
    state.records[qid] = r;
    saveState(); showToast('已更正为正确', 'success'); render();
  });

  document.querySelectorAll('[data-srs-rate]').forEach(btn => {
    btn.addEventListener('click', () => {
      cancelAutoNext();
      const r = getRecord(qid);
      applySrsUpdate(r, Number(btn.dataset.srsRate), q.courseId);
      state.records[qid] = r;
      saveState(); showToast(`已调整复习计划：${formatSrsInterval(r.intervalDays)}`, 'success'); render();
    });
  });

  // AI 助教深度讲解绑定
  document.getElementById('btn-ask-ai-tutor')?.addEventListener('click', () => {
    cancelAutoNext();
    if (state.aiTutor.openQid === q.id && state.aiTutor.contentByQid[q.id]) {
      state.aiTutor.openQid = null;
      render();
    } else {
      triggerAiTutorExplain(q, ans, false);
    }
  });
  document.getElementById('btn-copy-ai-tutor-prompt')?.addEventListener('click', () => {
    cancelAutoNext();
    copyText(buildTutorPromptForQuestion(q, ans));
  });
  document.getElementById('btn-ai-tutor-cfg')?.addEventListener('click', () => openAiConfigModal());
  document.getElementById('btn-ai-tutor-regen')?.addEventListener('click', () => triggerAiTutorExplain(q, ans, true));

  // Python 3 / C (GCC) 代码编译器绑定
  document.getElementById('btn-toggle-pyrunner')?.addEventListener('click', () => {
    cancelAutoNext();
    if (state.pyRunner.openQid === q.id) {
      state.pyRunner.openQid = null;
    } else {
      const lang = detectQuestionCodeLang(q, getCourseById(q.courseId));
      state.pyRunner.openQid = q.id;
      state.pyRunner.lang = lang;
      state.pyRunner.code = extractCodeFromQuestion(q, lang);
      state.pyRunner.output = '';
    }
    render();
  });
  document.querySelectorAll('[data-runner-lang]').forEach(btn => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.runnerLang;
      state.pyRunner.lang = lang;
      state.pyRunner.code = extractCodeFromQuestion(q, lang);
      state.pyRunner.output = '';
      render();
    });
  });
  document.getElementById('pyrunner-code')?.addEventListener('input', e => { state.pyRunner.code = e.target.value; });
  document.getElementById('btn-run-pycode')?.addEventListener('click', () => {
    const onPatch = (patch) => {
      state.pyRunner.running = patch.running;
      state.pyRunner.output = patch.output;
      render();
    };
    if (state.pyRunner.lang === 'c') runCCodeOnline(state.pyRunner.code, onPatch);
    else PySandbox.run(state.pyRunner.code, onPatch);
  });
  document.getElementById('btn-stop-pycode')?.addEventListener('click', () => {
    PySandbox.terminate();
    state.pyRunner.running = false;
    state.pyRunner.output = '⏹ 已强制终止 Python 沙箱线程。';
    render();
  });

  document.getElementById('personal-note-input')?.addEventListener('input', e => {
    cancelAutoNext();
    setQuestionNote(q, e.target.value);
    debouncedSaveProgress();
  });

  document.getElementById('btn-toggle-flag')?.addEventListener('click', () => {
    const r = getRecord(qid); r.flagged = !r.flagged; r.updatedAt = Date.now();
    state.records[qid] = r; saveState(); showToast(r.flagged ? '已标记为存疑' : '已取消存疑', 'info'); render();
  });
  document.getElementById('btn-toggle-wrong')?.addEventListener('click', () => {
    const r = getRecord(qid); r.inWrongBook = !r.inWrongBook; if (r.inWrongBook && !r.nextReviewAt) r.nextReviewAt = Date.now(); r.updatedAt = Date.now();
    state.records[qid] = r; saveState(); showToast(r.inWrongBook ? '已加入错题本' : '已移出错题本', 'info'); render();
  });
  document.getElementById('btn-toggle-fav')?.addEventListener('click', () => {
    const r = getRecord(qid); r.favorite = !r.favorite; r.updatedAt = Date.now();
    state.records[qid] = r; saveState(); showToast(r.favorite ? '已收藏' : '已取消收藏', 'info'); render();
  });
  document.getElementById('btn-inline-edit-q')?.addEventListener('click', () => { cancelAutoNext(); openQuestionModal(q); });

  document.getElementById('btn-prev-q')?.addEventListener('click', () => goQuestion(-1));
  document.getElementById('btn-next-q')?.addEventListener('click', () => goQuestion(1));
  document.getElementById('btn-complete-session')?.addEventListener('click', () => { cancelAutoNext(); if (typeof flushPendingSave === 'function') flushPendingSave(); state.session.sessionCompleted = true; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });

  document.querySelectorAll('[data-jump-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      cancelAutoNext();
      if (typeof flushPendingSave === 'function') flushPendingSave();
      state.session.index = Number(btn.dataset.jumpIdx);
      state.session.showNav = false;
      questionShownAt = Date.now();
      saveState(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  const swipeCard = document.getElementById('question-swipe-card');
  if (swipeCard) {
    let swipeLock = null; // null | 'h' | 'v'
    let swipeStartTime = 0;
    let curDx = 0;
    let swipeIgnored = false;

    swipeCard.addEventListener('touchstart', e => {
      if (!e.touches || e.touches.length !== 1) return;
      const tgt = e.target;
      if (tgt && tgt.closest && tgt.closest('input, textarea, select, pre, code, .katex-display, #scratchpad-root')) {
        swipeIgnored = true;
        return;
      }
      swipeIgnored = false;
      swipeLock = null;
      curDx = 0;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      swipeStartTime = Date.now();
      swipeCard.style.transition = 'none';
    }, { passive: true });

    swipeCard.addEventListener('touchmove', e => {
      if (swipeIgnored || !e.touches || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;
      if (swipeLock === null) {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        swipeLock = Math.abs(dx) > Math.abs(dy) * 1.15 ? 'h' : 'v';
      }
      if (swipeLock !== 'h') return;
      e.preventDefault();

      const atFirst = state.session.index === 0 && dx > 0;
      const atLast = state.session.index >= state.session.queue.length - 1 && dx < 0;
      curDx = (atFirst || atLast) ? dx * 0.24 : dx;
      const op = Math.max(0.62, 1 - Math.abs(curDx) / 520);
      swipeCard.style.transform = `translate3d(${curDx}px, 0, 0)`;
      swipeCard.style.opacity = String(op);
    }, { passive: false });

    const endSwipe = () => {
      if (swipeIgnored || swipeLock !== 'h') {
        swipeLock = null;
        return;
      }
      swipeLock = null;
      const dt = Date.now() - swipeStartTime;
      const canNext = curDx < 0 && state.session.index < state.session.queue.length - 1;
      const canPrev = curDx > 0 && state.session.index > 0;
      const trigger = (Math.abs(curDx) > 72 || (Math.abs(curDx) > 36 && dt < 220)) && (canNext || canPrev);

      if (trigger) {
        const dir = curDx < 0 ? 1 : -1;
        const exitX = dir > 0 ? '-42%' : '42%';
        swipeCard.style.transition = 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1), opacity 160ms ease';
        swipeCard.style.transform = `translate3d(${exitX}, 0, 0)`;
        swipeCard.style.opacity = '0';
        setTimeout(() => {
          goQuestion(dir);
        }, 155);
      } else {
        swipeCard.style.transition = 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1), opacity 220ms ease';
        swipeCard.style.transform = 'translate3d(0px, 0, 0)';
        swipeCard.style.opacity = '1';
      }
    };

    swipeCard.addEventListener('touchend', endSwipe, { passive: true });
    swipeCard.addEventListener('touchcancel', endSwipe, { passive: true });
  }
}
