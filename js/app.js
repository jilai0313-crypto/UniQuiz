// ==================== 错题本、分科题库（含防吞字搜索与 AI 导题）及全局启动入口 ====================

// ==================== 视图 3：错题本 / 存疑题 / 收藏夹 ====================
function renderWrongBook() {
  const list = state.questions.filter(q => {
    const rec = getRecord(q.id);
    if (state.wbTab === 'wrong' && !rec.inWrongBook) return false;
    if (state.wbTab === 'favorite' && !rec.favorite) return false;
    if (state.wbTab === 'flagged' && !rec.flagged) return false;
    if (state.wbCourse !== 'all' && q.courseId !== state.wbCourse) return false;
    if (state.wbType !== 'all' && q.type !== state.wbType) return false;
    return true;
  });

  const wbLimit = Math.max(30, Number(state.wbLimit || 30));
  const visibleList = list.slice(0, wbLimit);
  const remainingWb = Math.max(0, list.length - visibleList.length);
  const itemsHtml = visibleList.map(q => {
    const c = getCourseById(q.courseId);
    const rec = getRecord(q.id);
    const t = TYPE_META[q.type] || TYPE_META.single_choice;
    return `
      <div data-wb-card="${q.id}" class="wrong-item-card bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5 min-w-0">
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full border ${t.color}">${t.label}</span>
            <span class="text-xs font-medium text-slate-600 truncate">${escapeHtml(c.name)}</span>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            ${rec.wrongCount > 0 ? `<span class="text-[11px] px-2 py-0.5 rounded-full bg-rose-50 text-rose-600 font-medium">错 ${rec.wrongCount} 次</span>` : ''}
            ${state.wbTab === 'wrong' && rec.repetitions > 0 ? `<span class="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium">连对 ${rec.repetitions}</span>` : ''}
          </div>
        </div>
        <div class="rich-content text-[14px] leading-relaxed text-slate-800 line-clamp-3">${renderRichText(q.stem)}</div>
        ${q.note ? `<div class="text-xs text-indigo-700 bg-indigo-50/70 px-3 py-2 rounded-xl">笔记：${escapeHtml(q.note)}</div>` : ''}
        <div class="flex items-center justify-between pt-2 border-t border-slate-100">
          <button type="button" data-wb-remove="${q.id}" class="text-xs font-medium text-slate-400 hover:text-rose-600 px-1.5 py-1 rounded-lg transition">
            ${state.wbTab === 'wrong' ? '移出错题本' : state.wbTab === 'favorite' ? '取消收藏' : '取消存疑'}
          </button>
          <button type="button" data-wb-redo="${q.id}" class="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm">重做此题</button>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="space-y-4">
      <div class="flex items-center justify-between gap-2 px-0.5">
        <div class="min-w-0">
          <h2 class="font-bold text-lg text-slate-900 tracking-tight">错题与收藏</h2>
          <p class="text-xs text-slate-500">当前筛选共 ${list.length} 题</p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button type="button" id="btn-redo-all-wb" ${list.length ? '' : 'disabled'} class="px-3.5 py-2 rounded-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold shadow-sm">
            一键重做 (${list.length})
          </button>
          <button type="button" id="btn-wb-more-actions" title="更多操作" class="uq-icon-square-btn">
            <i data-lucide="more-horizontal" stroke-width="1.75" class="w-4 h-4"></i>
          </button>
        </div>
      </div>

      <div class="uq-ios-seg uq-ios-seg-3">
        <button type="button" data-wb-tab="wrong" class="uq-ios-seg-btn ${state.wbTab === 'wrong' ? 'active' : ''}">错题本</button>
        <button type="button" data-wb-tab="flagged" class="uq-ios-seg-btn ${state.wbTab === 'flagged' ? 'active' : ''}">存疑题</button>
        <button type="button" data-wb-tab="favorite" class="uq-ios-seg-btn ${state.wbTab === 'favorite' ? 'active' : ''}">收藏夹</button>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <select id="wb-course-filter" class="uq-filter-pill">
          <option value="all">全部课程</option>
          ${state.courses.map(c => `<option value="${c.id}" ${state.wbCourse === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
        </select>
        <select id="wb-type-filter" class="uq-filter-pill">
          <option value="all">全部题型</option>
          ${Object.entries(TYPE_META).map(([k, v]) => `<option value="${k}" ${state.wbType === k ? 'selected' : ''}>${v.label}</option>`).join('')}
        </select>
      </div>

      <div id="wb-list-wrap" class="space-y-3">
        ${itemsHtml || `<div class="bg-white rounded-2xl border border-dashed border-slate-300 py-14 text-center text-slate-500 text-sm">当前列表为空</div>`}
        ${remainingWb > 0 ? `
          <button type="button" id="btn-wb-load-more" class="w-full py-3 rounded-2xl bg-white border border-slate-200 text-indigo-600 text-xs font-semibold shadow-sm hover:bg-slate-50">
            加载更多（还有 ${remainingWb} 题）
          </button>
        ` : ''}
      </div>
    </div>
  `;
}

function bindWrongBookEvents() {
  const getList = () => state.questions.filter(q => {
    const rec = getRecord(q.id);
    if (state.wbTab === 'wrong' && !rec.inWrongBook) return false;
    if (state.wbTab === 'favorite' && !rec.favorite) return false;
    if (state.wbTab === 'flagged' && !rec.flagged) return false;
    if (state.wbCourse !== 'all' && q.courseId !== state.wbCourse) return false;
    if (state.wbType !== 'all' && q.type !== state.wbType) return false;
    return true;
  });

  document.querySelectorAll('[data-wb-tab]').forEach(btn => btn.addEventListener('click', () => { state.wbTab = btn.dataset.wbTab; state.wbLimit = 30; render(); }));
  document.getElementById('wb-course-filter')?.addEventListener('change', e => { state.wbCourse = e.target.value; state.wbLimit = 30; render(); });
  document.getElementById('wb-type-filter')?.addEventListener('change', e => { state.wbType = e.target.value; state.wbLimit = 30; render(); });
  document.getElementById('btn-wb-load-more')?.addEventListener('click', () => { state.wbLimit = Math.max(30, Number(state.wbLimit || 30)) + 30; render(); });
  document.getElementById('select-wrong-clear-streak')?.addEventListener('change', e => {
    const val = Number(e.target.value);
    state.prefs.wrongClearStreak = Number.isFinite(val) ? val : 2;
    state.prefs.removeWrongOnCorrect = val === 1;
    if (typeof touchPrefs === 'function') touchPrefs();
    saveState();
    showToast(val === 0 ? '已切换为手动移出错题' : `已设为连续答对 ${val} 次自动移出错题本`, 'info');
  });

  document.getElementById('btn-redo-all-wb')?.addEventListener('click', () => {
    const ids = getList().map(q => q.id);
    const title = state.wbTab === 'wrong' ? '错题本专项重做' : state.wbTab === 'flagged' ? '存疑题复查' : '收藏夹复习';
    startSession(ids, title, false, 'wb:' + state.wbTab, true);
  });

  const openWrongBookPrintModal = () => {
    const items = getList();
    if (!items.length) { showToast('当前列表为空', 'info'); return; }
    const title = state.wbTab === 'wrong' ? '个人错题集' : state.wbTab === 'flagged' ? '存疑题目汇总' : '个人收藏题集';
    openModal(`
      <div class="uq-ios-sheet">
        <div class="uq-ios-header">
          <div></div>
          <div class="uq-ios-title">打印 / 导出 PDF</div>
          <button type="button" id="modal-cancel-x" class="uq-ios-close-btn" aria-label="关闭"><i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i></button>
        </div>
        <div class="uq-ios-body space-y-3">
          <p class="text-[13px] text-slate-500 px-1">当前共 ${items.length} 题，选择排版版本后调起打印窗口，选「另存为 PDF」即可保存。</p>
          <div class="uq-ios-group">
            <button type="button" id="btn-print-with-ans" class="uq-action-sheet-btn"><i data-lucide="book-open-check" class="w-4 h-4 text-indigo-600"></i><span>含答案解析速背版</span></button>
            <button type="button" id="btn-print-blank" class="uq-action-sheet-btn border-t border-slate-100"><i data-lucide="file-text" class="w-4 h-4 text-slate-600"></i><span>纯题目空白重做卷</span></button>
          </div>
        </div>
      </div>
    `);
    document.getElementById('modal-cancel-x')?.addEventListener('click', closeModal);
    document.getElementById('btn-print-with-ans')?.addEventListener('click', () => { closeModal(); printQuestionSheet(items, title, true); });
    document.getElementById('btn-print-blank')?.addEventListener('click', () => { closeModal(); printQuestionSheet(items, title, false); });
  };

  document.getElementById('btn-wb-more-actions')?.addEventListener('click', () => {
    const curStreak = typeof state.prefs.wrongClearStreak === 'number'
      ? state.prefs.wrongClearStreak
      : (state.prefs.removeWrongOnCorrect ? 1 : 2);
    const streakText = curStreak === 0 ? '仅手动移出' : curStreak === 1 ? '答对 1 次移出' : `连对 ${curStreak} 次移出`;
    openModal(`
      <div class="uq-ios-sheet">
        <div class="uq-ios-header">
          <div></div>
          <div class="uq-ios-title">错题本选项</div>
          <button type="button" id="modal-cancel-x" class="uq-ios-close-btn" aria-label="关闭"><i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i></button>
        </div>
        <div class="uq-ios-body space-y-4">
          <div class="uq-ios-group">
            <button type="button" id="wb-sheet-print" class="uq-action-sheet-btn">
              <i data-lucide="printer" class="w-4 h-4 text-indigo-600"></i>
              <span>打印 / 导出 PDF</span>
            </button>
          </div>
          <div>
            <div class="uq-ios-section-head">
              <span class="uq-ios-section-label">自动消错策略（当前：${streakText}）</span>
            </div>
            <div class="uq-ios-group">
              ${[[1, '答对 1 次自动移出'], [2, '连对 2 次自动移出（推荐）'], [3, '连对 3 次自动移出'], [0, '仅手动移出']].map(([v, label]) => `
                <button type="button" data-wb-streak="${v}" class="uq-ios-row w-full flex items-center justify-between text-left text-[14px]">
                  <span class="${curStreak === v ? 'font-semibold text-indigo-600' : ''}">${label}</span>
                  <span class="uq-ios-check ${curStreak === v ? 'active' : ''}">${curStreak === v ? '<i data-lucide="check" class="w-3 h-3"></i>' : ''}</span>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    `);
    document.getElementById('modal-cancel-x')?.addEventListener('click', closeModal);
    document.getElementById('wb-sheet-print')?.addEventListener('click', () => { closeModal(); setTimeout(openWrongBookPrintModal, 260); });
    document.querySelectorAll('[data-wb-streak]').forEach(b => b.addEventListener('click', () => {
      const val = Number(b.dataset.wbStreak);
      state.prefs.wrongClearStreak = val;
      state.prefs.removeWrongOnCorrect = val === 1;
      if (typeof touchPrefs === 'function') touchPrefs();
      saveState();
      closeModal();
      showToast(val === 0 ? '已设为仅手动移出错题' : `已设为连对 ${val} 次自动移出`, 'info');
    }));
  });

  document.getElementById('btn-print-wb')?.addEventListener('click', () => {
    const items = getList();
    const title = state.wbTab === 'wrong' ? '个人错题集' : state.wbTab === 'flagged' ? '存疑题目汇总' : '个人收藏题集';
    openModal(`
      <div class="p-6 space-y-4">
        <h3 class="font-bold text-slate-900 text-base">打印 / 导出 PDF（共 ${items.length} 题）</h3>
        <p class="text-xs text-slate-500">选择排版版本后将调起浏览器打印窗口，选择「另存为 PDF」即可保存。</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" id="btn-print-with-ans" class="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">含答案解析速背版</button>
          <button type="button" id="btn-print-blank" class="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold">纯题目空白重做卷</button>
        </div>
        <div class="text-right"><button type="button" id="modal-cancel" class="px-3 py-1.5 text-xs text-slate-500">取消</button></div>
      </div>
    `);
    document.getElementById('modal-cancel').addEventListener('click', closeModal);
    document.getElementById('btn-print-with-ans').addEventListener('click', () => { closeModal(); printQuestionSheet(items, title, true); });
    document.getElementById('btn-print-blank').addEventListener('click', () => { closeModal(); printQuestionSheet(items, title, false); });
  });

  document.querySelectorAll('[data-wb-redo]').forEach(btn => btn.addEventListener('click', () => startSession([btn.dataset.wbRedo], '单题重做', false, 'single:' + btn.dataset.wbRedo, true)));
  document.querySelectorAll('[data-wb-remove]').forEach(btn => {
    btn.addEventListener('click', () => {
      const qid = btn.dataset.wbRemove;
      const r = getRecord(qid);
      if (state.wbTab === 'wrong') r.inWrongBook = false;
      else if (state.wbTab === 'favorite') r.favorite = false;
      else r.flagged = false;
      r.updatedAt = Date.now();
      state.records[qid] = r;
      saveState();
      if (typeof updateNavBadges === 'function') updateNavBadges();
      const card = btn.closest('[data-wb-card]');
      const remainCnt = getList().length;
      const redoBtn = document.getElementById('btn-redo-all-wb');
      if (redoBtn) {
        redoBtn.textContent = `一键重做 (${remainCnt})`;
        redoBtn.disabled = remainCnt === 0;
      }
      if (card) {
        card.style.transition = 'opacity 160ms ease, transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
        card.style.opacity = '0';
        card.style.transform = 'translate3d(-18px, 0, 0) scale(0.98)';
        setTimeout(() => {
          card.remove();
          if (remainCnt === 0) render();
        }, 170);
      } else {
        render();
      }
      showToast('已移出列表', 'success');
    });
  });
}

// ==================== 视图 4：分科题库与局部防断词搜索 ====================
function deleteCourseBankWithConfirm(courseId) {
  const course = getCourseById(courseId);
  if (!course) return;
  if (!isCourseOwner(courseId)) {
    openConfirmModal(`退订共享课程「${course.name}」？`, '退订后将从本机与当前账号移除该共享题库（不影响原分享者）。', () => {
      if (state.bankSelectedCourse === courseId) state.bankSelectedCourse = null;
      state.bankBatchMode = false;
      state.bankSelectedIds = [];
      unsubscribeSharedBank(courseId);
    });
    return;
  }
  const qCount = state.questions.filter(q => q.courseId === courseId).length;
  openConfirmModal(
    `删除整门题库「${course.name}」？`,
    `将同时删除该课程及其下的 ${qCount} 道题目与做题记录，并同步从云端移除，不可撤销。`,
    () => {
      const removedIds = new Set(state.questions.filter(q => q.courseId === courseId).map(q => q.id));
      state.courses = state.courses.filter(x => x.id !== courseId);
      state.questions = state.questions.filter(q => q.courseId !== courseId);
      removedIds.forEach(id => { delete state.records[id]; });
      delete state.bankMetaMap[courseId];
      if (state.bankSelectedCourse === courseId) state.bankSelectedCourse = null;
      state.bankBatchMode = false;
      state.bankSelectedIds = [];
      markBankDeleted(courseId);
      saveState();
      showToast(`已删除题库「${course.name}」并同步云端`, 'info');
      render();
    }
  );
}

function getBankFilteredQuestions() {
  const isSearching = Boolean(state.bankSearch && state.bankSearch.trim());
  const curCourse = state.bankSelectedCourse ? getCourseById(state.bankSelectedCourse) : null;
  const baseBankQs = state.questions.filter(q => {
    if (curCourse && q.courseId !== curCourse.id) return false;
    if (curCourse && state.bankSelectedChapter !== 'all' && q.chapter !== state.bankSelectedChapter) return false;
    if (isSearching) {
      const kw = state.bankSearch.trim().toLowerCase().replace(/^#/, '');
      const hay = (q.stem + ' ' + (q.chapter || '') + ' ' + (q.tags || []).join(' ')).toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
  const filtered = baseBankQs.filter(q => {
    if (!matchesModule(q, state.bankModule)) return false;
    if (state.bankType !== 'all' && q.type !== state.bankType) return false;
    return true;
  });
  return { isSearching, curCourse, baseBankQs, filtered };
}

function renderBankResultsInner() {
  const { isSearching, curCourse, baseBankQs, filtered } = getBankFilteredQuestions();
  const showSubjectFolders = !state.bankSelectedCourse && !isSearching;

  if (showSubjectFolders) {
    const catMap = new Map();
    state.courses.forEach(c => {
      const cat = c.category || '其他课程';
      if (!catMap.has(cat)) catMap.set(cat, []);
      catMap.get(cat).push(c);
    });
    const foldersHtml = [...catMap.entries()].map(([cat, list]) => `
      <div class="space-y-2.5">
        <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400 px-1">${escapeHtml(cat)}</h3>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          ${list.map(c => {
            const cnt = state.questions.filter(q => q.courseId === c.id).length;
            const chCnt = new Set(state.questions.filter(q => q.courseId === c.id).map(q => q.chapter).filter(Boolean)).size;
            const ro = !isCourseOwner(c.id);
            return `
              <div class="bg-slate-50/70 hover:bg-indigo-50/50 border border-slate-200 hover:border-indigo-300 rounded-2xl p-4 transition flex items-center justify-between gap-2">
                <button type="button" data-bank-open-course="${c.id}" class="text-left min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <span class="font-bold text-sm text-slate-900 truncate">${escapeHtml(c.name)}</span>
                    ${ro ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">只读</span>` : ''}
                  </div>
                  <div class="text-xs text-slate-500 mt-1">${cnt} 道题 · ${chCnt} 个章节</div>
                </button>
                <div class="flex items-center gap-1 shrink-0">
                  ${!ro ? `<button type="button" data-bank-edit-course="${c.id}" title="编辑课程" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition"><i data-lucide="pencil" class="w-3.5 h-3.5"></i></button>` : ''}
                  <button type="button" data-bank-del-course="${c.id}" title="${ro ? '退订共享课程' : '删除整门题库'}" class="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                  <button type="button" data-bank-open-course="${c.id}" title="进入题库" class="p-1 rounded-lg text-slate-400 hover:text-indigo-600 transition"><i data-lucide="chevron-right" class="w-4 h-4"></i></button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `).join('');

    return `
      <div class="text-xs text-slate-500">选择一个科目进入管理，可点右侧垃圾桶直接删除整门题库，或在上方搜索框实时检索：</div>
      <div class="space-y-5">${foldersHtml || `<div class="py-10 text-center text-slate-400 text-sm">暂无科目，请前往「JSON 导入」或「AI 智能导题」添加</div>`}</div>
    `;
  }

  const courseChapters = curCourse
    ? [...new Set(state.questions.filter(q => q.courseId === curCourse.id).map(q => q.chapter).filter(Boolean))]
    : [];

  const bankChoiceCount = baseBankQs.filter(q => getQuestionModule(q) === 'choice').length;
  const bankOtherCount = baseBankQs.length - bankChoiceCount;

  const pageSize = 20;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  if (state.bankPage > totalPages) state.bankPage = totalPages;
  const pageItems = filtered.slice((state.bankPage - 1) * pageSize, state.bankPage * pageSize);

  const ownedFiltered = filtered.filter(q => isCourseOwner(q.courseId));
  const ownedPageItems = pageItems.filter(q => isCourseOwner(q.courseId));
  const selectedSet = new Set(state.bankSelectedIds || []);
  const ownedSelectedIds = [...selectedSet].filter(id => {
    const q = (typeof StoreIndex !== 'undefined' ? StoreIndex.getQuestionById(id) : state.questions.find(x => x.id === id));
    return q && isCourseOwner(q.courseId);
  });
  const allPageSelected = ownedPageItems.length > 0 && ownedPageItems.every(q => selectedSet.has(q.id));
  const ownedCourses = state.courses.filter(c => isCourseOwner(c.id));
  const moveTargets = ownedCourses.filter(c => !curCourse || c.id !== curCourse.id);
  const canEditCurCourse = curCourse ? isCourseOwner(curCourse.id) : ownedFiltered.length > 0;

  return `
    <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
      <div class="flex items-center gap-2">
        <button type="button" id="btn-bank-back" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1">
          <i data-lucide="arrow-left" class="w-3.5 h-3.5"></i> 返回科目
        </button>
        <span class="font-bold text-sm text-slate-900">${curCourse ? escapeHtml(curCourse.name) : '全局搜索结果'} <span class="text-xs font-normal text-slate-400">(${filtered.length}题)</span></span>
      </div>
      <div class="flex flex-wrap items-center gap-1.5">
        ${canEditCurCourse ? `
          <button type="button" id="btn-bank-toggle-batch" class="px-3 py-1.5 rounded-xl border text-xs font-semibold transition flex items-center gap-1 ${state.bankBatchMode ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'}">
            <i data-lucide="check-square" class="w-3.5 h-3.5"></i> ${state.bankBatchMode ? '退出批量' : '批量清理'}
          </button>
        ` : ''}
        ${curCourse ? `
          <button type="button" id="btn-bank-delete-current-course" class="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold transition flex items-center gap-1">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i> ${isCourseOwner(curCourse.id) ? '删除整库' : '退订课程'}
          </button>
        ` : ''}
        <button type="button" id="btn-bank-practice-filtered" ${filtered.length ? '' : 'disabled'} class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold transition flex items-center gap-1">
          <i data-lucide="play" class="w-3.5 h-3.5"></i> 刷当前筛选 (${filtered.length})
        </button>
      </div>
    </div>

    ${state.bankBatchMode && canEditCurCourse ? `
      <div class="p-3 rounded-xl bg-rose-50/70 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="btn-bank-select-page" class="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-semibold">
            ${allPageSelected ? '取消全选本页' : '全选本页'}
          </button>
          <span class="text-slate-600 font-medium">已选 <span class="font-bold text-rose-700">${ownedSelectedIds.length}</span> 题</span>
          <button type="button" id="btn-bank-batch-delete" ${ownedSelectedIds.length ? '' : 'disabled'} class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white font-semibold">
            删除已选 (${ownedSelectedIds.length})
          </button>
          ${moveTargets.length ? `
            <div class="flex items-center gap-1.5">
              <select id="bank-move-target" class="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-700">
                ${moveTargets.map(c => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join('')}
              </select>
              <button type="button" id="btn-bank-batch-move" ${ownedSelectedIds.length ? '' : 'disabled'} class="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white font-semibold">
                移至该科目
              </button>
            </div>
          ` : ''}
        </div>
        ${ownedFiltered.length ? `
          <button type="button" id="btn-bank-delete-filtered" class="px-3 py-1.5 rounded-lg bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 font-semibold">
            一键删除当前筛选全部 (${ownedFiltered.length}题)
          </button>
        ` : ''}
      </div>
    ` : ''}

    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex flex-wrap items-center gap-1.5">
        <button type="button" data-bank-module="all" class="px-3 py-1 rounded-xl text-xs font-semibold border transition ${state.bankModule === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}">全部 (${baseBankQs.length})</button>
        <button type="button" data-bank-module="choice" class="px-3 py-1 rounded-xl text-xs font-semibold border transition ${state.bankModule === 'choice' ? 'bg-blue-600 text-white border-blue-600' : 'bg-blue-50/70 text-blue-700 border-blue-200 hover:bg-blue-100'}">选择题 (${bankChoiceCount})</button>
        <button type="button" data-bank-module="other" class="px-3 py-1 rounded-xl text-xs font-semibold border transition ${state.bankModule === 'other' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-emerald-50/70 text-emerald-700 border-emerald-200 hover:bg-emerald-100'}">其他题 (${bankOtherCount})</button>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        ${curCourse ? `
          <select id="bank-chapter-filter" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
            <option value="all">全部章节</option>
            ${courseChapters.map(ch => `<option value="${escapeHtml(ch)}" ${state.bankSelectedChapter === ch ? 'selected' : ''}>${escapeHtml(ch)}</option>`).join('')}
          </select>
        ` : ''}
        <select id="bank-type-filter" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
          <option value="all">全部题型</option>
          ${Object.entries(TYPE_META).map(([k, v]) => `<option value="${k}" ${state.bankType === k ? 'selected' : ''}>${v.label}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="divide-y divide-slate-100">
      ${pageItems.map(q => {
        const c = getCourseById(q.courseId);
        const t = TYPE_META[q.type] || TYPE_META.single_choice;
        const owned = isCourseOwner(q.courseId);
        const checked = selectedSet.has(q.id);
        return `
          <div class="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div class="min-w-0 flex-1 flex items-start gap-2.5">
              ${state.bankBatchMode && owned ? `
                <input type="checkbox" data-q-select="${q.id}" ${checked ? 'checked' : ''} class="mt-1 w-4 h-4 rounded text-indigo-600 shrink-0 cursor-pointer" />
              ` : ''}
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5 mb-1">
                  <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full border ${t.color}">${t.label}</span>
                  ${!curCourse ? `<span class="text-xs font-medium text-slate-600">${escapeHtml(c.name)}</span>` : ''}
                  ${q.chapter ? `<span class="text-xs text-slate-400">${escapeHtml(q.chapter)}</span>` : ''}
                  ${(q.tags || []).map(tg => `<span class="text-[11px] px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700">#${escapeHtml(tg)}</span>`).join('')}
                </div>
                <div class="rich-content text-sm text-slate-800 line-clamp-2">${renderRichText(q.stem)}</div>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${owned
                ? `<button type="button" data-q-edit="${q.id}" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium">编辑</button>
                   <button type="button" data-q-del="${q.id}" class="px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 text-xs font-medium">删除</button>`
                : `<button type="button" data-q-edit="${q.id}" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-700 text-xs font-medium">克隆/反馈</button>`}
            </div>
          </div>
        `;
      }).join('') || `<div class="py-10 text-center text-slate-400 text-sm">没有匹配的题目</div>`}
    </div>

    ${totalPages > 1 ? `
      <div class="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
        <button type="button" id="btn-bank-prev-page" ${state.bankPage <= 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 font-medium">上一页</button>
        <span class="text-slate-500">第 ${state.bankPage} / ${totalPages} 页</span>
        <button type="button" id="btn-bank-next-page" ${state.bankPage >= totalPages ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 font-medium">下一页</button>
      </div>
    ` : ''}
  `;
}

function renderImportPreviewBox() {
  if (!state.importPreview.length) return '';
  const maxShow = 20;
  const shown = state.importPreview.slice(0, maxShow);
  const rest = state.importPreview.length - shown.length;
  return `
    <div class="mt-3 pt-3 border-t border-slate-200 space-y-2">
      <div class="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-700">
        <span>准备导入 ${state.importPreview.length} 道新题</span>
        ${state.importSkippedDup > 0 ? `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-medium">已自动跳过 ${state.importSkippedDup} 道重复题</span>` : ''}
        ${state.importPendingCourses.length ? `<span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-medium">将自动新建 ${state.importPendingCourses.length} 门课程：${escapeHtml(state.importPendingCourses.map(c => c.name).join('、'))}</span>` : ''}
      </div>
      ${shown.map((q, i) => `<div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"><span class="font-bold text-slate-400 mr-1">#${i + 1}</span><span class="text-slate-400 mr-1">[${TYPE_META[q.type]?.label || '题目'}]</span><span class="rich-content text-slate-800">${renderRichText(q.stem)}</span></div>`).join('')}
      ${rest > 0 ? `<div class="text-[11px] text-slate-400 text-center py-1">…… 其余 ${rest} 道题已解析就绪，点击上方「确认导入」即可全部入库</div>` : ''}
    </div>
  `;
}

function renderBank() {
  const tabBtn = (id, label) => `<button type="button" data-bank-tab="${id}" class="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition ${state.bankTab === id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}">${label}</button>`;
  const ownedCourses = state.courses.filter(c => isCourseOwner(c.id));
  const isCloudActive = state.auth.mode === 'cloud' && hasCloudConfig();
  let contentHtml = '';

  if (state.bankTab === 'list') {
    contentHtml = `
      <div class="space-y-4">
        <div class="flex items-center gap-2">
          <div class="relative flex-1 min-w-0">
            <i data-lucide="search" class="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"></i>
            <input type="text" id="bank-search-input" value="${escapeHtml(state.bankSearch)}" placeholder="搜索题干、章节或 #标签…" class="w-full pl-9 pr-8 py-2.5 rounded-2xl border border-slate-200 text-sm bg-white outline-none focus:border-indigo-400 shadow-sm" />
            <button type="button" id="btn-clear-bank-search" class="${state.bankSearch ? '' : 'hidden'} absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
          </div>
          <button type="button" id="btn-new-question" class="px-3.5 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center gap-1 shrink-0 shadow-sm"><i data-lucide="plus" class="w-3.5 h-3.5"></i> 新增</button>
          <button type="button" id="btn-bank-more-actions" title="备份与加入" class="uq-icon-square-btn shrink-0"><i data-lucide="more-horizontal" stroke-width="1.75" class="w-4 h-4"></i></button>
          <input type="file" id="restore-json-file" accept=".json" class="hidden" />
        </div>
        <div id="bank-results-region" class="space-y-4">
          ${renderBankResultsInner()}
        </div>
      </div>
    `;
  } else if (state.bankTab === 'import_ai') {
    const aiReady = hasAiConfig();
    const curAi = loadAiConfig();
    contentHtml = `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-bold text-slate-900 text-sm flex items-center gap-1.5"><i data-lucide="sparkles" class="w-4 h-4 text-indigo-600"></i> AI 智能一键导题</h3>
            <p class="text-xs text-slate-500 mt-0.5">直接把 Word / PDF / 课件 / 微信群里的凌乱复习题复制粘贴进来，AI 自动提取题型、公式与解析并入库</p>
          </div>
          <button type="button" id="btn-cfg-ai-import" class="px-3 py-1.5 rounded-xl ${aiReady ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-indigo-600 text-white'} text-xs font-semibold flex items-center gap-1.5">
            <i data-lucide="key-round" class="w-3.5 h-3.5"></i>
            <span>${aiReady ? `已连接 ${escapeHtml(curAi.model)}（点击修改）` : '配置 AI 接口密钥'}</span>
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <label class="text-xs font-medium text-slate-600">导入到自有科目：</label>
          ${ownedCourses.length ? `
            <select id="import-target-course" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
              ${ownedCourses.map(c => `<option value="${c.id}" ${c.id === state.bankSelectedCourse ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
          ` : `<button type="button" id="btn-import-create-course" class="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold">+ 先新建一门课程</button>`}
          <input type="text" id="import-ai-chapter" value="AI 智能导入" placeholder="默认章节名称" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50" />
        </div>
        <textarea id="import-ai-raw" rows="8" placeholder="在此粘贴任意格式的复习题原文（支持单选、多选、判断、填空、简答题混排，单次建议粘贴 5～25 道题效果最佳）..." class="w-full p-3 rounded-xl border border-slate-200 text-xs bg-slate-50 outline-none">${escapeHtml(state.importAiRawText)}</textarea>
        ${state.importError ? `<div class="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">${escapeHtml(state.importError)}</div>` : ''}
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="btn-run-ai-extract" ${state.importAiLoading ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5">
            <i data-lucide="wand-sparkles" class="w-3.5 h-3.5"></i>
            <span>${state.importAiLoading ? 'AI 正在结构化提取题目（约 10–25 秒）...' : '✨ AI 一键提取并预览'}</span>
          </button>
          <button type="button" id="btn-copy-ai-prompt" class="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium">或复制 Prompt 去网页聊天转换</button>
          ${state.importPreview.length ? `<button type="button" id="btn-confirm-import" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5"><i data-lucide="cloud-upload" class="w-3.5 h-3.5"></i> 确认入库 ${state.importPreview.length} 道新题${isCloudActive ? '并云同步' : ''}</button>` : ''}
        </div>
        ${renderImportPreviewBox()}
      </div>
    `;
  } else if (state.bankTab === 'import_json') {
    const sampleJson = JSON.stringify([{
      "chapter": "第四章 不定积分", "type": "single_choice", "source": "2025作业",
      "stem": "不定积分 $\\int \\frac{1}{x} dx = $（ ）。",
      "options": ["$\\ln x + C$", "$\\ln |x| + C$", "$-\\frac{1}{x^2} + C$", "$e^x + C$"],
      "answer": [1], "analysis": "注意定义域为 $x \\neq 0$，原函数必须带绝对值 $\\ln |x| + C$。"
    }], null, 2);

    contentHtml = `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-bold text-slate-900 text-sm">JSON 批量导入</h3>
            <p class="text-xs text-slate-500 mt-0.5">支持上传 .json 题库文件或粘贴 JSON，自动清洗配图、去重${isCloudActive ? '并同步到所有设备' : ''}</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" id="btn-bank-load-presets" class="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold">载入预置 5 门课程库</button>
            <button type="button" id="btn-view-json-template" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">查看示例模板</button>
          </div>
        </div>
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-2">
            <label class="text-xs font-medium text-slate-600">导入目标：</label>
            <select id="import-target-course" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50 max-w-full">
              <option value="__auto__" ${state.importTargetMode === '__auto__' ? 'selected' : ''}>✨ 自动识别 / 按文件名新建课程（防串课推荐）</option>
              <option value="__new__" ${state.importTargetMode === '__new__' ? 'selected' : ''}>➕ 手动新建一门新课程</option>
              ${ownedCourses.length ? `<optgroup label="追加到已有课程">${ownedCourses.map(c => `<option value="${c.id}" ${state.importTargetMode === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}</optgroup>` : ''}
            </select>
          </div>
          ${state.importTargetMode === '__new__' ? `
            <div class="flex items-center gap-2">
              <input type="text" id="import-new-course-name" value="${escapeHtml(state.importNewCourseName || '')}" placeholder="输入新课程名称（例如：计算机网络）" class="flex-1 px-3 py-1.5 rounded-xl border border-indigo-200 text-xs bg-slate-50 outline-none focus:border-indigo-500" />
            </div>
          ` : ''}
          ${state.importTargetSummary && state.importPreview.length ? `
            <div class="px-3 py-2 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-semibold flex items-center gap-1.5">
              <i data-lucide="folder-check" class="w-3.5 h-3.5 shrink-0"></i>
              <span>${escapeHtml(state.importTargetSummary)}</span>
            </div>
          ` : ''}
        </div>
        <div id="json-drop-zone" class="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-4 text-center transition-colors hover:border-indigo-400 hover:bg-indigo-50/30 cursor-pointer">
          <input type="file" id="import-json-file" accept=".json,application/json" class="hidden" />
          <div class="flex flex-col items-center gap-1.5">
            <div class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold shadow-sm">
              <i data-lucide="upload" class="w-3.5 h-3.5"></i> 选择 .json 题库文件上传
            </div>
            <div class="text-[11px] text-slate-500">
              ${state.importFileName ? `已加载：<span class="font-semibold text-indigo-600">${escapeHtml(state.importFileName)}</span>` : '支持点击选择或拖拽 .json 文件到此处'}
            </div>
          </div>
        </div>
        <details ${state.importFileName ? '' : 'open'}>
          <summary class="text-xs font-medium text-slate-500 cursor-pointer select-none">或手动粘贴 JSON 文本</summary>
          <textarea id="import-json-text" rows="7" class="mt-2 w-full p-3 rounded-xl border border-slate-200 font-mono text-xs bg-slate-50 outline-none">${escapeHtml(state.importJsonText || sampleJson)}</textarea>
        </details>
        ${state.importError ? `<div class="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">${escapeHtml(state.importError)}</div>` : ''}
        ${(!state.importPreview.length && state.importSkippedDup > 0 && !state.importError) ? `<div class="p-3 rounded-xl bg-amber-50 text-amber-800 text-xs font-medium">检测到 ${state.importSkippedDup} 道题均已存在于当前题库，无需重复导入。</div>` : ''}
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" id="btn-parse-json" class="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">解析预览</button>
          ${state.importPreview.length ? `<button type="button" id="btn-confirm-import" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5"><i data-lucide="cloud-upload" class="w-3.5 h-3.5"></i> 确认导入 ${state.importPreview.length} 道新题${isCloudActive ? '并云同步' : ''}</button>` : ''}
        </div>
        ${renderImportPreviewBox()}
      </div>
    `;
  } else if (state.bankTab === 'import_md') {
    const sampleMd = `[单选] 设 $A$ 为 $3$ 阶方阵且 $|A| = 2$，则 $|2A| = $（ ）。\nA. 4\nB. 6\nC. 8\nD. 16\n答案: D\n解析: 由行列式性质 $|kA| = k^n |A|$，得 $|2A| = 2^3 \\times 2 = 16$。`;
    contentHtml = `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <h3 class="font-bold text-slate-900 text-sm">Markdown 快捷录入</h3>
        <div class="flex flex-wrap items-center gap-2">
          ${ownedCourses.length ? `
            <select id="import-target-course" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50">
              ${ownedCourses.map(c => `<option value="${c.id}" ${c.id === state.bankSelectedCourse ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}
            </select>
          ` : `<button type="button" id="btn-import-create-course" class="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold">+ 先新建一门课程</button>`}
          <input type="text" id="import-md-chapter" value="自定义导入章节" class="px-3 py-1.5 rounded-xl border border-slate-200 text-xs bg-slate-50" />
        </div>
        <textarea id="import-md-text" rows="9" class="w-full p-3 rounded-xl border border-slate-200 font-mono text-xs bg-slate-50 outline-none">${escapeHtml(sampleMd)}</textarea>
        ${state.importError ? `<div class="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">${escapeHtml(state.importError)}</div>` : ''}
        <div class="flex items-center gap-2">
          <button type="button" id="btn-parse-md" class="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold">解析预览</button>
          ${state.importPreview.length ? `<button type="button" id="btn-confirm-import" class="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold">确认导入 ${state.importPreview.length} 道题</button>` : ''}
        </div>
        ${renderImportPreviewBox()}
      </div>
    `;
  } else if (state.bankTab === 'import_code') {
    const cloudLoggedIn = state.auth.mode === 'cloud' && Boolean(state.auth.accessToken);
    contentHtml = `
      <div class="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-bold text-slate-900 text-sm flex items-center gap-1.5"><i data-lucide="users" class="w-4 h-4 text-blue-600"></i> 分享码 / 班级码一键添加题库</h3>
            <p class="text-xs text-slate-500 mt-0.5">输入同学或老师分享的 <strong>6 位课程分享码</strong> 或 <strong>班级码</strong>（如 CS2401），即可一键导入题库并自动按版本增量同步；你的做题进度、错题和笔记完全独立。</p>
          </div>
        </div>
        ${!cloudLoggedIn ? `
          <div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs text-amber-800 font-medium">当前尚未登录云端账号，请先登录后再通过分享码添加共享题库。</span>
            <button type="button" id="btn-bank-join-login" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">立即登录</button>
          </div>
        ` : ''}
        <div class="flex flex-col sm:flex-row gap-2">
          <input type="text" id="bank-share-code-input" placeholder="输入 6 位分享码或班级码，例如：MARX26" class="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-mono uppercase tracking-wider bg-slate-50 outline-none focus:border-indigo-400" />
          <button type="button" id="btn-bank-join-code" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0">
            <i data-lucide="download" class="w-4 h-4"></i> 一键添加题库
          </button>
        </div>
        <div id="bank-join-err" class="hidden p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium"></div>
        <div class="text-[11px] text-slate-400 leading-relaxed">
          提示：添加后的共享题库如需单独修改或删减题目，可在「分科题库」或首页课程卡片里一键克隆为个人私有副本。
        </div>
      </div>
    `;
  }

  return `
    <div class="space-y-4 fade-in">
      <div class="inline-flex flex-wrap items-center gap-1 bg-slate-200/70 p-1 rounded-xl">
        ${tabBtn('list', `分科题库 (${state.questions.length})`)}
        ${tabBtn('import_code', '🔑 分享码加入')}
        ${tabBtn('import_ai', '✨ AI 智能导题')}
        ${tabBtn('import_json', 'JSON 导入')}
        ${tabBtn('import_md', 'Markdown 导入')}
      </div>
      ${contentHtml}
    </div>
  `;
}

function parseMarkdownQuestions(rawText, courseId, chapter) {
  if (!courseId) throw new Error('请先新建并选择要导入的目标课程');
  const blocks = rawText.split(/\n---+\n/).map(b => b.trim()).filter(Boolean);
  const result = [];
  const typeMap = { '单选': 'single_choice', '多选': 'multi_choice', '判断': 'true_false', '填空': 'fill_blank', '简答': 'short_answer' };
  for (const block of blocks) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    if (!lines.length) continue;
    const m = lines[0].match(/^\[(单选|多选|判断|填空|简答)\]\s*(.*)$/);
    if (!m) throw new Error('首行需以 [单选]/[多选]/[判断]/[填空]/[简答] 开头：' + lines[0]);
    const type = typeMap[m[1]];
    let stem = m[2], answerRaw = '', analysis = '';
    const options = []; let keyPoints = [];
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (/^[A-F][\.、]\s*/.test(line)) options.push(line.replace(/^[A-F][\.、]\s*/, ''));
      else if (/^答案[:：]\s*/.test(line)) answerRaw = line.replace(/^答案[:：]\s*/, '').trim();
      else if (/^解析[:：]\s*/.test(line)) analysis = line.replace(/^解析[:：]\s*/, '').trim();
      else if (/^采分点[:：]\s*/.test(line)) keyPoints = line.replace(/^采分点[:：]\s*/, '').split(/[|｜]/).map(s => s.trim()).filter(Boolean);
      else stem += '\n' + line;
    }
    let answer = [];
    if (type === 'single_choice' || type === 'multi_choice') answer = answerRaw.toUpperCase().replace(/[^A-F]/g, '').split('').map(ch => ch.charCodeAt(0) - 65);
    else if (type === 'true_false') { answer = [/对|正确|T|true|√/i.test(answerRaw) ? 0 : 1]; if (!options.length) options.push('正确', '错误'); }
    else if (type === 'fill_blank') answer = answerRaw.split(/[;；]/).map(g => g.split(/[|｜]/).map(s => s.trim()).filter(Boolean));
    else answer = [answerRaw];
    result.push({ id: uid('q'), courseId, chapter: chapter || '批量导入', type, source: 'Markdown 导入', stem, options, answer, keyPoints, analysis, note: '' });
  }
  return result;
}

function stageParsedQuestionArray(arr, fallbackCid, pendingCourses = [], defaultChapter = '批量导入') {
  const existingCourseIds = new Set(state.courses.map(c => c.id));
  const validCourseIds = new Set([...existingCourseIds, ...pendingCourses.map(c => c.id)]);
  if (!fallbackCid && !pendingCourses.length) {
    throw new Error('请先新建一门自有课程，或在 JSON 中附带 course 字段');
  }
  const normStem = s => String(s || '').replace(/\s+/g, '').toLowerCase();
  const existingKeys = new Set(state.questions.map(q => `${q.courseId}||${normStem(q.stem)}`));
  const staged = [];
  let skipped = 0;

  arr.forEach(item => {
    const stem = String(item.stem || '').trim();
    if (!stem) return;
    const targetCid = (item.courseId && validCourseIds.has(item.courseId) && isCourseOwner(item.courseId))
      ? item.courseId
      : fallbackCid;
    const dedupKey = `${targetCid}||${normStem(stem)}`;
    if (existingKeys.has(dedupKey)) {
      skipped += 1;
      return;
    }
    existingKeys.add(dedupKey);
    staged.push({
      id: item.id && !state.questions.some(q => q.id === item.id) ? String(item.id) : uid('q'),
      courseId: targetCid,
      chapter: item.chapter || defaultChapter,
      type: TYPE_META[item.type] ? item.type : 'single_choice',
      source: item.source || (state.importFileName ? state.importFileName.replace(/\.json$/i, '') : '批量导入'),
      stem,
      options: Array.isArray(item.options) ? item.options : [],
      answer: Array.isArray(item.answer) ? item.answer : [],
      keyPoints: Array.isArray(item.keyPoints) ? item.keyPoints : [],
      tags: Array.isArray(item.tags) ? item.tags : [],
      image: sanitizeImageUrl(item.image),
      analysis: String(item.analysis || ''),
      note: String(item.note || '')
    });
  });

  state.importPreview = staged;
  state.importPendingCourses = pendingCourses;
  state.importSkippedDup = skipped;
  state.importError = '';
}

// 仅局部刷新题库列表容器，彻底解决搜索框中文输入法断词与丢焦点 Bug
function refreshBankResultsRegionOnly() {
  const region = document.getElementById('bank-results-region');
  if (!region) { render(); return; }
  region.innerHTML = renderBankResultsInner();
  bindBankResultsInnerEvents();
  if (window.lucide) window.lucide.createIcons({ nodes: [region] });
  renderMathIn(region);
  const clr = document.getElementById('btn-clear-bank-search');
  if (clr) clr.classList.toggle('hidden', !state.bankSearch);
}

function bindBankResultsInnerEvents() {
  document.querySelectorAll('[data-bank-open-course]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.bankSelectedCourse = btn.dataset.bankOpenCourse;
      state.bankSelectedChapter = 'all';
      state.bankModule = 'all';
      state.bankType = 'all';
      state.bankPage = 1;
      state.bankBatchMode = false;
      state.bankSelectedIds = [];
      refreshBankResultsRegionOnly();
    });
  });
  document.querySelectorAll('[data-bank-edit-course]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      const c = getCourseById(btn.dataset.bankEditCourse);
      if (c) openCourseModal(c);
    });
  });
  document.querySelectorAll('[data-bank-del-course]').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      deleteCourseBankWithConfirm(btn.dataset.bankDelCourse);
    });
  });
  document.getElementById('btn-bank-delete-current-course')?.addEventListener('click', () => {
    if (state.bankSelectedCourse) deleteCourseBankWithConfirm(state.bankSelectedCourse);
  });
  document.getElementById('btn-bank-toggle-batch')?.addEventListener('click', () => {
    state.bankBatchMode = !state.bankBatchMode;
    if (!state.bankBatchMode) state.bankSelectedIds = [];
    refreshBankResultsRegionOnly();
  });
  document.querySelectorAll('[data-q-select]').forEach(cb => {
    cb.addEventListener('change', () => {
      const qid = cb.dataset.qSelect;
      const set = new Set(state.bankSelectedIds || []);
      if (cb.checked) set.add(qid); else set.delete(qid);
      state.bankSelectedIds = [...set];
      refreshBankResultsRegionOnly();
    });
  });
  document.getElementById('btn-bank-select-page')?.addEventListener('click', () => {
    const { filtered } = getBankFilteredQuestions();
    const pageSize = 20;
    const pageItems = filtered.slice((state.bankPage - 1) * pageSize, state.bankPage * pageSize).filter(q => isCourseOwner(q.courseId));
    const set = new Set(state.bankSelectedIds || []);
    const allSelected = pageItems.length > 0 && pageItems.every(q => set.has(q.id));
    if (allSelected) {
      pageItems.forEach(q => set.delete(q.id));
    } else {
      pageItems.forEach(q => set.add(q.id));
    }
    state.bankSelectedIds = [...set];
    refreshBankResultsRegionOnly();
  });
  document.getElementById('btn-bank-batch-delete')?.addEventListener('click', () => {
    const ids = (state.bankSelectedIds || []).filter(id => {
      const q = (typeof StoreIndex !== 'undefined' ? StoreIndex.getQuestionById(id) : state.questions.find(x => x.id === id));
      return q && isCourseOwner(q.courseId);
    });
    if (!ids.length) return;
    openConfirmModal(`批量删除选中的 ${ids.length} 道题目？`, '删除后将同步更新云端题库，不可撤销。', () => {
      const idSet = new Set(ids);
      const dirtyCourses = new Set();
      state.questions.forEach(q => { if (idSet.has(q.id)) dirtyCourses.add(q.courseId); });
      state.questions = state.questions.filter(q => !idSet.has(q.id));
      idSet.forEach(id => { delete state.records[id]; });
      dirtyCourses.forEach(cid => markBankDirty(cid));
      state.bankSelectedIds = [];
      saveState();
      showToast(`已批量删除 ${ids.length} 道题目`, 'info');
      render();
    });
  });
  document.getElementById('btn-bank-batch-move')?.addEventListener('click', () => {
    const targetCid = document.getElementById('bank-move-target')?.value;
    if (!targetCid || !isCourseOwner(targetCid)) return;
    const targetCourse = getCourseById(targetCid);
    const ids = (state.bankSelectedIds || []).filter(id => {
      const q = (typeof StoreIndex !== 'undefined' ? StoreIndex.getQuestionById(id) : state.questions.find(x => x.id === id));
      return q && isCourseOwner(q.courseId) && q.courseId !== targetCid;
    });
    if (!ids.length) return;
    openConfirmModal(`将选中的 ${ids.length} 道题移至「${targetCourse.name}」？`, '原科目与目标科目都将自动同步到云端，做题记录会自动保留。', () => {
      const idSet = new Set(ids);
      const dirtyCourses = new Set([targetCid]);
      state.questions.forEach(q => {
        if (idSet.has(q.id)) {
          dirtyCourses.add(q.courseId);
          q.courseId = targetCid;
        }
      });
      dirtyCourses.forEach(cid => markBankDirty(cid));
      state.bankSelectedIds = [];
      saveState();
      showToast(`已将 ${ids.length} 道题移至「${targetCourse.name}」`, 'success');
      render();
    });
  });
  document.getElementById('btn-bank-delete-filtered')?.addEventListener('click', () => {
    const { filtered } = getBankFilteredQuestions();
    const ownedTargets = filtered.filter(q => isCourseOwner(q.courseId));
    if (!ownedTargets.length) return;
    openConfirmModal(
      `一键删除当前筛选出的 ${ownedTargets.length} 道题？`,
      '此操作会清空当前筛选条件下的所有自有题目（含对应做题记录）并同步云端，不可撤销。',
      () => {
        const idSet = new Set(ownedTargets.map(q => q.id));
        const dirtyCourses = new Set(ownedTargets.map(q => q.courseId));
        state.questions = state.questions.filter(q => !idSet.has(q.id));
        idSet.forEach(id => { delete state.records[id]; });
        dirtyCourses.forEach(cid => markBankDirty(cid));
        state.bankSelectedIds = [];
        state.bankPage = 1;
        saveState();
        showToast(`已删除筛选出的 ${ownedTargets.length} 道题目`, 'info');
        render();
      }
    );
  });

  document.getElementById('btn-bank-back')?.addEventListener('click', () => {
    state.bankSelectedCourse = null;
    state.bankSearch = '';
    state.bankBatchMode = false;
    state.bankSelectedIds = [];
    const inp = document.getElementById('bank-search-input');
    if (inp) inp.value = '';
    state.bankPage = 1;
    refreshBankResultsRegionOnly();
  });
  document.getElementById('bank-chapter-filter')?.addEventListener('change', e => {
    state.bankSelectedChapter = e.target.value;
    state.bankPage = 1;
    refreshBankResultsRegionOnly();
  });
  document.querySelectorAll('[data-bank-module]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.bankModule = btn.dataset.bankModule;
      if (state.bankType !== 'all') {
        const isChoiceType = state.bankType === 'single_choice' || state.bankType === 'multi_choice';
        if ((state.bankModule === 'choice' && !isChoiceType) || (state.bankModule === 'other' && isChoiceType)) {
          state.bankType = 'all';
        }
      }
      state.bankPage = 1;
      refreshBankResultsRegionOnly();
    });
  });
  document.getElementById('bank-type-filter')?.addEventListener('change', e => {
    state.bankType = e.target.value;
    state.bankPage = 1;
    refreshBankResultsRegionOnly();
  });
  document.getElementById('btn-bank-practice-filtered')?.addEventListener('click', () => {
    const { curCourse, filtered } = getBankFilteredQuestions();
    const ids = filtered.map(q => q.id);
    const mTitle = state.bankModule === 'choice' ? ' · 选择题' : state.bankModule === 'other' ? ' · 其他题' : '';
    startSession(ids, (curCourse ? curCourse.name : '搜索筛选') + mTitle, false, `bank:${state.bankSelectedCourse || 'all'}:${state.bankSelectedChapter}:${state.bankModule}:${state.bankType}`);
  });
  document.getElementById('btn-bank-prev-page')?.addEventListener('click', () => {
    state.bankPage = Math.max(1, state.bankPage - 1);
    refreshBankResultsRegionOnly();
    if (typeof setAppScrollTop === 'function') setAppScrollTop(0, true); else window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  document.getElementById('btn-bank-next-page')?.addEventListener('click', () => {
    state.bankPage += 1;
    refreshBankResultsRegionOnly();
    if (typeof setAppScrollTop === 'function') setAppScrollTop(0, true); else window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  document.querySelectorAll('[data-q-edit]').forEach(btn => btn.addEventListener('click', () => {
    const q = (typeof StoreIndex !== 'undefined' ? StoreIndex.getQuestionById(btn.dataset.qEdit) : state.questions.find(x => x.id === btn.dataset.qEdit));
    if (q) openQuestionModal(q);
  }));
  document.querySelectorAll('[data-q-del]').forEach(btn => btn.addEventListener('click', () => {
    const qid = btn.dataset.qDel;
    const targetQ = (typeof StoreIndex !== 'undefined' ? StoreIndex.getQuestionById(qid) : state.questions.find(x => x.id === qid));
    if (!targetQ || !isCourseOwner(targetQ.courseId)) return;
    openConfirmModal('删除这道题目？', '删除后将同步更新云端题库，无法恢复。', () => {
      state.questions = state.questions.filter(x => x.id !== qid);
      delete state.records[qid];
      state.bankSelectedIds = (state.bankSelectedIds || []).filter(id => id !== qid);
      markBankDirty(targetQ.courseId);
      saveState();
      showToast('题目已删除', 'info');
      render();
    });
  }));
}

function bindBankEvents() {
  document.querySelectorAll('[data-bank-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.bankTab = btn.dataset.bankTab;
      state.importPreview = [];
      state.importPendingCourses = [];
      state.importSkippedDup = 0;
      state.importFileName = '';
      state.importError = '';
      render();
    });
  });

  document.getElementById('btn-import-create-course')?.addEventListener('click', () => openCourseModal(null));

  if (state.bankTab === 'list') {
    const searchInp = document.getElementById('bank-search-input');
    if (searchInp) {
      let composing = false;
      let searchTimer = null;
      const runSearch = () => {
        if (searchTimer) { clearTimeout(searchTimer); searchTimer = null; }
        state.bankPage = 1;
        refreshBankResultsRegionOnly();
      };
      searchInp.addEventListener('compositionstart', () => { composing = true; });
      searchInp.addEventListener('compositionend', e => {
        composing = false;
        state.bankSearch = e.target.value;
        runSearch();
      });
      searchInp.addEventListener('input', e => {
        state.bankSearch = e.target.value;
        if (composing) return;
        if (searchTimer) clearTimeout(searchTimer);
        searchTimer = setTimeout(runSearch, 120);
      });
    }
    document.getElementById('btn-clear-bank-search')?.addEventListener('click', () => {
      state.bankSearch = '';
      state.bankPage = 1;
      const inp = document.getElementById('bank-search-input');
      if (inp) { inp.value = ''; inp.focus(); }
      refreshBankResultsRegionOnly();
    });

    bindBankResultsInnerEvents();

    document.getElementById('btn-open-subscribe-modal')?.addEventListener('click', () => openSubscribeModal());
    document.getElementById('btn-new-question')?.addEventListener('click', () => openQuestionModal(null));
    const doExportBackup = () => {
      const payload = { version: 7, exportedAt: new Date().toISOString(), courses: state.courses, questions: state.questions, records: state.records, dailyStats: state.dailyStats, prefs: state.prefs };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `axiom_backup_${todayKey(0)}.json`; a.click(); URL.revokeObjectURL(url);
      showToast('已导出完整 JSON 备份', 'success');
    };
    document.getElementById('btn-bank-more-actions')?.addEventListener('click', () => {
      openModal(`
        <div class="uq-ios-sheet">
          <div class="uq-ios-header">
            <div></div>
            <div class="uq-ios-title">题库工具</div>
            <button type="button" id="modal-cancel-x" class="uq-ios-close-btn" aria-label="关闭"><i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i></button>
          </div>
          <div class="uq-ios-body space-y-3">
            <div class="uq-ios-group">
              <button type="button" id="bank-sheet-join" class="uq-action-sheet-btn"><i data-lucide="users" class="w-4 h-4 text-indigo-600"></i><span>凭码加入共享课程</span></button>
              <button type="button" id="bank-sheet-export" class="uq-action-sheet-btn border-t border-slate-100"><i data-lucide="download" class="w-4 h-4 text-slate-600"></i><span>导出完整 JSON 备份</span></button>
              <button type="button" id="bank-sheet-restore" class="uq-action-sheet-btn border-t border-slate-100"><i data-lucide="upload" class="w-4 h-4 text-slate-600"></i><span>从 JSON 备份恢复</span></button>
            </div>
          </div>
        </div>
      `);
      document.getElementById('modal-cancel-x')?.addEventListener('click', closeModal);
      document.getElementById('bank-sheet-join')?.addEventListener('click', () => { closeModal(); setTimeout(() => openSubscribeCourseModal(), 250); });
      document.getElementById('bank-sheet-export')?.addEventListener('click', () => { closeModal(); doExportBackup(); });
      document.getElementById('bank-sheet-restore')?.addEventListener('click', () => { closeModal(); document.getElementById('restore-json-file')?.click(); });
    });
    document.getElementById('btn-export-json')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ version: 5, exportedAt: new Date().toISOString(), ...buildSyncPayload() }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = `axiom_backup_${todayKey(0)}.json`; a.click(); URL.revokeObjectURL(url);
      showToast('已导出完整备份 JSON', 'success');
    });

    const resBtn = document.getElementById('btn-restore-json');
    const resFile = document.getElementById('restore-json-file');
    if (resBtn && resFile) {
      resBtn.addEventListener('click', () => resFile.click());
      resFile.addEventListener('change', e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = ev => {
          try {
            const parsed = JSON.parse(ev.target.result);
            if (parsed.records || parsed.courses || parsed.customQuestions) {
              applyCloudPayload(parsed, true);
              state.courses.forEach(c => { if (isCourseOwner(c.id)) markBankDirty(c.id); });
              saveState();
              showToast('完整备份已成功恢复并加入同步队列！', 'success');
              render();
            } else {
              showToast('备份文件格式不正确', 'error');
            }
          } catch (err) {
            showToast('解析失败：' + err.message, 'error');
          }
        };
        reader.readAsText(f);
      });
    }
  } else if (state.bankTab === 'import_code') {
    document.getElementById('btn-bank-join-login')?.addEventListener('click', () => openAuthModal('login'));
    const joinBtn = document.getElementById('btn-bank-join-code');
    const joinInp = document.getElementById('bank-share-code-input');
    const errBox = document.getElementById('bank-join-err');
    const handleJoin = async () => {
      const code = (joinInp?.value || '').trim().toUpperCase();
      if (!code || code.length < 3) {
        if (errBox) { errBox.textContent = '请输入至少 3 位的有效分享码或班级码'; errBox.classList.remove('hidden'); }
        return;
      }
      if (state.auth.mode !== 'cloud' || !state.auth.accessToken) {
        try { localStorage.setItem('uniquiz_pending_share_code', code); } catch (_) {}
        showToast('请先登录云端账号，登录后将自动为你添加该题库', 'info');
        openAuthModal('login');
        return;
      }
      if (errBox) errBox.classList.add('hidden');
      if (joinBtn) { joinBtn.disabled = true; joinBtn.textContent = '正在同步添加...'; }
      try {
        const matched = await subscribeByShareCode(code);
        if (joinInp) joinInp.value = '';
        showToast(`成功添加 ${matched.length} 门题库：${matched.map(x => x.course_name).join('、')}`, 'success');
        state.bankTab = 'list';
        render();
      } catch (e) {
        if (errBox) { errBox.textContent = e.message || '添加失败，请检查分享码是否正确'; errBox.classList.remove('hidden'); }
      } finally {
        if (joinBtn) { joinBtn.disabled = false; joinBtn.innerHTML = '<i data-lucide="download" class="w-4 h-4"></i> 一键添加题库'; if (window.lucide) window.lucide.createIcons({ nodes: [joinBtn] }); }
      }
    };
    joinBtn?.addEventListener('click', handleJoin);
    joinInp?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); handleJoin(); } });
  } else if (state.bankTab === 'import_ai') {
    document.getElementById('btn-cfg-ai-import')?.addEventListener('click', () => openAiConfigModal());
    document.getElementById('import-ai-raw')?.addEventListener('input', e => { state.importAiRawText = e.target.value; });
    document.getElementById('btn-copy-ai-prompt')?.addEventListener('click', () => {
      const raw = document.getElementById('import-ai-raw')?.value || '';
      copyText(buildImportSystemPrompt() + '\n\n原始题目文本如下：\n' + raw);
    });
    document.getElementById('btn-run-ai-extract')?.addEventListener('click', async () => {
      const raw = (document.getElementById('import-ai-raw')?.value || '').trim();
      state.importAiRawText = raw;
      if (!raw) { showToast('请先粘贴需要提取的原始题目文本', 'error'); return; }
      const targetCid = document.getElementById('import-target-course')?.value;
      if (!targetCid) { showToast('请先新建一门课程作为导入目标', 'error'); openCourseModal(null); return; }
      if (!hasAiConfig()) {
        openAiConfigModal();
        return;
      }
      const defChap = (document.getElementById('import-ai-chapter')?.value || '').trim() || 'AI 智能导入';
      state.importAiLoading = true;
      state.importError = '';
      render();
      try {
        const reply = await callAiChat([
          { role: 'system', content: buildImportSystemPrompt() },
          { role: 'user', content: `默认章节名：${defChap}\n\n请提取以下题目文本为 JSON 数组：\n${raw}` }
        ], 0.1);
        const arr = extractJsonArrayFromText(reply);
        if (!Array.isArray(arr) || !arr.length) throw new Error('未提取到有效题目');
        stageParsedQuestionArray(arr, targetCid, [], defChap);
      } catch (err) {
        state.importPreview = [];
        state.importError = 'AI 提取失败：' + err.message;
      } finally {
        state.importAiLoading = false;
        render();
      }
    });
  } else if (state.bankTab === 'import_json') {
    document.getElementById('btn-bank-load-presets')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = '载入中...';
      try {
        const { addedCourses, addedQuestions } = await importPresetDataBanks();
        state.bankTab = 'list';
        showToast(`已导入 ${addedCourses} 门预置课程、${addedQuestions} 道题目`, 'success');
        render();
      } catch (err) {
        showToast(err.message || '载入失败', 'error');
        btn.disabled = false;
        btn.textContent = '载入预置 5 门课程库';
      }
    });

    const parseAndStageJson = (rawText, selectedCid) => {
      state.importJsonText = rawText;
      try {
        const parsed = JSON.parse(rawText);
        let arr = [];
        const pendingCourses = [];
        const existingCourseIds = new Set(state.courses.map(c => c.id));
        const registerCourse = (cObj) => {
          if (!cObj || !cObj.name) return null;
          let id = cObj.id || uid('c');
          if (existingCourseIds.has(id) && !isCourseOwner(id)) id = uid('c');
          if (!existingCourseIds.has(id) && !pendingCourses.some(x => x.id === id)) {
            pendingCourses.push({
              id,
              name: String(cObj.name),
              category: cObj.category || '专业必修课',
              color: cObj.color || 'indigo',
              examDate: cObj.examDate || ''
            });
          }
          return id;
        };

        let fallbackCid = selectedCid;
        if (Array.isArray(parsed)) {
          arr = parsed;
        } else if (parsed && typeof parsed === 'object') {
          if (parsed.course && typeof parsed.course === 'object') {
            const newCid = registerCourse(parsed.course);
            if (newCid) fallbackCid = newCid;
          }
          if (Array.isArray(parsed.courses)) {
            parsed.courses.forEach(c => registerCourse(c));
            if (pendingCourses[0]?.id) fallbackCid = pendingCourses[0].id;
          }
          if (Array.isArray(parsed.questions)) arr = parsed.questions;
          else throw new Error('JSON 必须是题目数组，或包含 questions 数组的对象');
        } else {
          throw new Error('JSON 必须是非空数组或题库对象');
        }
        if (!arr.length) throw new Error('JSON 中没有可导入的题目');

        // 防串课目标课程解析：未明确指定已有课程时，绝不静默塞进其他科目
        if (selectedCid === '__new__') {
          const nm = (state.importNewCourseName || '').trim();
          if (!nm) throw new Error('请先在上方输入框填写要新建的课程名称');
          fallbackCid = registerCourse({ id: uid('c'), name: nm, category: '专业必修课', color: 'indigo', examDate: '' });
        } else if (!selectedCid || selectedCid === '__auto__') {
          const hasExplicitCourse = pendingCourses.length > 0 || (fallbackCid && fallbackCid !== '__auto__' && existingCourseIds.has(fallbackCid));
          if (!hasExplicitCourse) {
            if (state.importFileName) {
              const derived = state.importFileName.replace(/\.json$/i, '').replace(/题库$/i, '').trim() || state.importFileName.replace(/\.json$/i, '');
              const existedOwned = state.courses.find(c => c.name === derived && isCourseOwner(c.id));
              if (existedOwned) {
                fallbackCid = existedOwned.id;
              } else {
                fallbackCid = registerCourse({ id: uid('c'), name: derived, category: '专业必修课', color: 'indigo', examDate: '' });
              }
            } else {
              throw new Error('该 JSON 未包含课程信息：请切到「手动新建一门新课程」填写课名，或在下拉框中选择要追加的已有课程（已拦截，防止误导入到其他科目）');
            }
          }
        }

        stageParsedQuestionArray(arr, fallbackCid, pendingCourses, 'JSON 导入');
        const primaryCid = state.importPreview[0]?.courseId || fallbackCid;
        const pendingObj = pendingCourses.find(c => c.id === primaryCid);
        const existingObj = state.courses.find(c => c.id === primaryCid);
        if (pendingObj) state.importTargetSummary = `将自动新建课程：《${pendingObj.name}》（共 ${state.importPreview.length} 道新题）`;
        else if (existingObj) state.importTargetSummary = `将追加到已有课程：《${existingObj.name}》（共 ${state.importPreview.length} 道新题）`;
        else state.importTargetSummary = '';
      } catch (e) {
        state.importPreview = [];
        state.importPendingCourses = [];
        state.importSkippedDup = 0;
        state.importError = '解析失败：' + e.message;
      }
      render();
    };

    document.getElementById('import-target-course')?.addEventListener('change', e => {
      state.importTargetMode = e.target.value;
      state.importPreview = [];
      state.importPendingCourses = [];
      state.importTargetSummary = '';
      state.importError = '';
      render();
    });
    document.getElementById('import-new-course-name')?.addEventListener('input', e => {
      state.importNewCourseName = e.target.value;
    });
    document.getElementById('btn-view-json-template')?.addEventListener('click', () => openTemplateModal());
    const fileInput = document.getElementById('import-json-file');
    const dropZone = document.getElementById('json-drop-zone');
    const handleJsonFile = (file) => {
      if (!file) return;
      const cid = document.getElementById('import-target-course')?.value || '';
      state.importFileName = file.name;
      const reader = new FileReader();
      reader.onload = () => parseAndStageJson(String(reader.result || ''), cid);
      reader.onerror = () => { state.importError = '读取文件失败，请重试'; render(); };
      reader.readAsText(file, 'utf-8');
    };
    if (dropZone && fileInput) {
      dropZone.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', e => {
        if (e.target.files && e.target.files[0]) handleJsonFile(e.target.files[0]);
        e.target.value = '';
      });
      dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('border-indigo-500', 'bg-indigo-50/50'); });
      dropZone.addEventListener('dragleave', () => { dropZone.classList.remove('border-indigo-500', 'bg-indigo-50/50'); });
      dropZone.addEventListener('drop', e => {
        e.preventDefault();
        dropZone.classList.remove('border-indigo-500', 'bg-indigo-50/50');
        const f = e.dataTransfer?.files?.[0];
        if (f) handleJsonFile(f);
      });
    }
    document.getElementById('btn-parse-json')?.addEventListener('click', () => {
      const cid = document.getElementById('import-target-course')?.value || '';
      state.importFileName = '';
      parseAndStageJson(document.getElementById('import-json-text').value, cid);
    });
  } else if (state.bankTab === 'import_md') {
    document.getElementById('btn-parse-md')?.addEventListener('click', () => {
      try {
        const cid = document.getElementById('import-target-course')?.value || '';
        state.importPreview = parseMarkdownQuestions(document.getElementById('import-md-text').value, cid, document.getElementById('import-md-chapter').value.trim());
        if (!state.importPreview.length) throw new Error('未识别到有效题目');
        state.importPendingCourses = [];
        state.importSkippedDup = 0;
        state.importError = '';
      } catch (e) {
        state.importPreview = [];
        state.importError = '解析失败：' + e.message;
      }
      render();
    });
  }

  document.getElementById('btn-confirm-import')?.addEventListener('click', async () => {
    const count = state.importPreview.length;
    const skipped = state.importSkippedDup;
    const targetCid = state.importPreview[0]?.courseId || null;
    const affectedCids = new Set();
    if (state.importPendingCourses.length) {
      state.courses = [...state.courses, ...state.importPendingCourses];
      state.importPendingCourses.forEach(c => {
        state.bankMetaMap[c.id] = { isOwner: true, ownerEmail: state.auth.email || '', visibility: 'private', shareCode: '', classCode: '', version: 0 };
        affectedCids.add(c.id);
      });
    }
    state.importPreview.forEach(q => affectedCids.add(q.courseId));
    affectedCids.forEach(cid => markBankDirty(cid)); // JSON / AI / Markdown 导入统一标脏上云
    state.questions = [...state.importPreview, ...state.questions];
    state.importPreview = [];
    state.importPendingCourses = [];
    state.importSkippedDup = 0;
    state.importFileName = '';
    state.importTargetSummary = '';
    state.importNewCourseName = '';
    state.importTargetMode = '__auto__';
    state.importJsonText = '';
    state.importAiRawText = '';
    state.bankTab = 'list';
    state.bankSelectedCourse = targetCid;
    saveState();
    render();
    const skipMsg = skipped > 0 ? `（跳过 ${skipped} 道重复题）` : '';
    if (state.auth.mode === 'cloud' && hasCloudConfig()) {
      clearTimeout(cloudSyncTimer);
      showToast(`已导入 ${count} 道新题${skipMsg}，正在同步到云端…`, 'info');
      await pushToCloud(false);
    } else {
      showToast(`成功导入 ${count} 道新题${skipMsg}`, 'success');
    }
  });
}

// ==================== 悬浮演草板打开与全局渲染入口 ====================
function openScratchpad() {
  const root = document.getElementById('scratchpad-root');
  root.classList.remove('hidden');
  root.classList.add('flex');
  const chk = document.getElementById('modal-pencil-only');
  if (chk) chk.checked = Boolean(state.prefs.pencilOnly);
  const canvas = document.getElementById('scratchpad-canvas');
  bindPointerCanvas(canvas, () => state.prefs.pencilOnly);
  redrawScratchCanvas(canvas);
  if (window.lucide) window.lucide.createIcons({ nodes: [root] });
}

function initScratchpadEvents() {
  const canvas = document.getElementById('scratchpad-canvas');
  bindPointerCanvas(canvas, () => state.prefs.pencilOnly);

  document.getElementById('modal-pencil-only')?.addEventListener('change', e => {
    state.prefs.pencilOnly = e.target.checked;
    if (typeof touchPrefs === 'function') touchPrefs();
    saveState();
  });
  document.querySelectorAll('#scratchpad-root [data-pen-color]').forEach(btn => {
    btn.addEventListener('click', () => {
      scratchEraser = false;
      scratchColor = btn.dataset.penColor;
      document.querySelectorAll('#scratchpad-root [data-pen-color]').forEach(b => b.classList.remove('ring-2', 'ring-offset-1', 'ring-indigo-500'));
      btn.classList.add('ring-2', 'ring-offset-1', 'ring-indigo-500');
      document.getElementById('btn-scratch-eraser')?.classList.remove('bg-indigo-600', 'text-white');
    });
  });
  document.getElementById('btn-scratch-eraser')?.addEventListener('click', () => {
    scratchEraser = !scratchEraser;
    const eb = document.getElementById('btn-scratch-eraser');
    if (eb) {
      eb.classList.toggle('bg-indigo-600', scratchEraser);
      eb.classList.toggle('text-white', scratchEraser);
    }
  });
  document.getElementById('btn-scratch-undo')?.addEventListener('click', undoScratchStroke);
  document.getElementById('btn-scratch-clear')?.addEventListener('click', clearScratchStrokes);
  document.getElementById('btn-scratch-close')?.addEventListener('click', () => {
    const root = document.getElementById('scratchpad-root');
    root.classList.add('hidden');
    root.classList.remove('flex');
  });
}

function render() {
  const prevScrollY = typeof getAppScrollTop === 'function' ? getAppScrollTop() : window.scrollY;
  applyTheme();
  updateNavBadges();
  const root = document.getElementById('app-root');
  if (!root) return;
  root.classList.remove('font-sz-sm', 'font-sz-base', 'font-sz-lg');
  root.classList.add('font-sz-' + (state.prefs.fontSize || 'base'));

  const isLoggedIn = Boolean(state.auth && state.auth.email);
  if (!isLoggedIn && !state.demoMode) {
    root.innerHTML = renderWelcomeGate();
    bindWelcomeEvents();
    if (window.lucide) window.lucide.createIcons({ nodes: [root] });
    return;
  }

  if (state.activeView === 'dashboard') {
    root.innerHTML = (state.demoMode && !isLoggedIn ? renderDemoBanner() : '') + renderDashboard();
    bindDashboardEvents();
    bindDemoBannerEvents();
  } else if (state.activeView === 'practice') {
    if (typeof ensurePracticeQueueReady === 'function') ensurePracticeQueueReady();
    const sameQuestion = !state.session.slideDir;
    if (sameQuestion && document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('opt-btn')) {
      try { document.activeElement.blur(); } catch (_) {}
    }
    const lockH = sameQuestion && root.offsetHeight > 0 ? root.offsetHeight : 0;
    if (lockH) root.style.minHeight = lockH + 'px';
    root.innerHTML = renderPractice();
    bindPracticeEvents();
    const renderTouchSeq = window.__uqUserTouchSeq || 0;
    if (lockH) {
      requestAnimationFrame(() => {
        root.style.minHeight = '';
        const userMoved = window.__uqUserTouchActive || (window.__uqUserTouchSeq || 0) !== renderTouchSeq || (Date.now() - (window.__uqLastUserScrollAt || 0) < 280);
        if (!window.__uqPendingSolutionScroll && !userMoved) {
          const curY = typeof getAppScrollTop === 'function' ? getAppScrollTop() : window.scrollY;
          if (Math.abs(curY - prevScrollY) > 2) {
            if (typeof setAppScrollTop === 'function') setAppScrollTop(prevScrollY, false);
            else window.scrollTo(0, prevScrollY);
          }
        }
      });
    }
  } else if (state.activeView === 'concepts') {
    root.innerHTML = typeof renderConceptsView === 'function' ? renderConceptsView() : '';
    if (typeof bindConceptsEvents === 'function') bindConceptsEvents();
  } else if (state.activeView === 'wrongbook') {
    root.innerHTML = renderWrongBook();
    bindWrongBookEvents();
  } else if (state.activeView === 'bank') {
    root.innerHTML = renderBank();
    bindBankEvents();
  }
  if (typeof renderIconsFast === 'function') renderIconsFast(root);
  else if (window.lucide) window.lucide.createIcons({ nodes: [root] });
  if (typeof renderMathSmart === 'function') renderMathSmart(root);
  else renderMathIn(root);
  if (state.activeView === 'practice' && typeof annotateConceptsInElement === 'function') {
    const curQid = state.session && state.session.queue ? state.session.queue[state.session.index] : null;
    const curQ = curQid ? state.questions.find(item => item.id === curQid) : null;
    annotateConceptsInElement(root, curQ ? curQ.courseId : null);
  }
  const userScrollingNow = window.__uqUserTouchActive || (Date.now() - (window.__uqLastUserScrollAt || 0) < 280);
  if (state.activeView === 'practice' && !state.session.slideDir && !window.__uqPendingSolutionScroll && !userScrollingNow) {
    const curY = typeof getAppScrollTop === 'function' ? getAppScrollTop() : window.scrollY;
    if (Math.abs(curY - prevScrollY) > 2) {
      if (typeof setAppScrollTop === 'function') setAppScrollTop(prevScrollY, false);
      else window.scrollTo(0, prevScrollY);
    }
  }
  state.session.slideDir = '';
}

// ==================== V7.6.3 全局用户手势/滚动追踪（禁止代码抢占惯性滚动） ====================
(function setupUserTouchScrollTracker() {
  if (typeof window === 'undefined' || window.__uqTouchTrackerBound) return;
  window.__uqTouchTrackerBound = true;
  window.__uqUserTouchActive = false;
  window.__uqUserTouchSeq = 0;
  window.__uqLastUserScrollAt = 0;
  window.addEventListener('touchstart', () => {
    window.__uqUserTouchActive = true;
    window.__uqUserTouchSeq += 1;
  }, { passive: true, capture: true });
  window.addEventListener('touchmove', () => {
    window.__uqUserTouchActive = true;
    window.__uqLastUserScrollAt = Date.now();
  }, { passive: true, capture: true });
  const onTouchRelease = () => {
    window.__uqUserTouchActive = false;
    window.__uqLastUserScrollAt = Date.now();
  };
  window.addEventListener('touchend', onTouchRelease, { passive: true, capture: true });
  window.addEventListener('touchcancel', onTouchRelease, { passive: true, capture: true });
  window.addEventListener('wheel', () => {
    window.__uqLastUserScrollAt = Date.now();
  }, { passive: true, capture: true });
})();

// ==================== iPadOS 妙控键盘输入滚动防抖保护（严格限定 iPad，绝不干扰 iPhone 惯性滚动） ====================
(function setupIpadKeyboardScrollGuard() {
  const isIPhone = /iPhone|iPod/.test(navigator.userAgent);
  const isIpad = !isIPhone && (/iPad/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  if (!isIpad) return;

  let lockedScrollY = null;
  let activeField = null;
  let restoreTimer = null;

  function isHardwareKeyboardLikely() {
    if (!window.visualViewport) return true;
    return window.visualViewport.height >= window.innerHeight * 0.75;
  }

  function scheduleRestore() {
    if (lockedScrollY === null || !activeField || !isHardwareKeyboardLikely()) return;
    clearTimeout(restoreTimer);
    const targetY = lockedScrollY;
    const restore = () => {
      if (lockedScrollY === null || !isHardwareKeyboardLikely()) return;
      if (Math.abs(window.scrollY - targetY) > 40) {
        window.scrollTo({ top: targetY, behavior: 'instant' });
      }
    };
    requestAnimationFrame(restore);
    restoreTimer = setTimeout(restore, 80);
  }

  document.addEventListener('focusin', (e) => {
    const el = e.target;
    if (!el || !['INPUT', 'TEXTAREA'].includes(el.tagName)) return;
    const rect = el.getBoundingClientRect();
    if (rect.top >= 48 && rect.bottom <= window.innerHeight - 60) {
      activeField = el;
      lockedScrollY = window.scrollY;
      scheduleRestore();
    } else {
      activeField = null;
      lockedScrollY = null;
    }
  }, true);

  document.addEventListener('focusout', () => {
    activeField = null;
    lockedScrollY = null;
  }, true);

  window.addEventListener('touchmove', () => { if (activeField) lockedScrollY = window.scrollY; }, { passive: true });
  window.addEventListener('wheel', () => { if (activeField) lockedScrollY = window.scrollY; }, { passive: true });
  ['input', 'compositionstart', 'compositionupdate', 'compositionend'].forEach(evt => {
    document.addEventListener(evt, (e) => { if (activeField && e.target === activeField) scheduleRestore(); }, true);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('scroll', scheduleRestore);
    window.visualViewport.addEventListener('resize', scheduleRestore);
  }
})();

// ==================== 键盘快捷键（v6.2 平板/妙控键盘全能模式）、导航绑定与启动生命周期 ====================
document.addEventListener('keydown', e => {
  if (e.isComposing || e.keyCode === 229) return;
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
  const isEditing = (tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable));
  const code = e.code || '';
  const lk = (e.key || '').toLowerCase();

  // 1. 输入框内的便捷控制：Esc 瞬间退出焦点回到键盘流；⌘/Ctrl+Enter 提交/运行/保存
  if (isEditing) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.target.blur();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      const tid = e.target.id || '';
      if (tid === 'pyrunner-code') {
        e.preventDefault();
        document.getElementById('btn-run-pycode')?.click();
      } else if (tid === 'short-answer-input') {
        e.preventDefault();
        document.getElementById('btn-submit-answer')?.click() || document.getElementById('btn-reveal-short')?.click();
      } else if (tid === 'personal-note-input') {
        e.preventDefault();
        e.target.blur();
        if (typeof showToast === 'function') showToast('笔记已保存', 'success');
      }
    }
    return;
  }

  // 1.5 全局 ⌘/Ctrl + K：随时呼出概念速查抽屉
  if ((e.metaKey || e.ctrlKey) && !e.altKey && lk === 'k') {
    e.preventDefault();
    if (typeof openConceptDrawer === 'function') {
      openConceptDrawer({ resetStack: false });
      setTimeout(() => document.getElementById('input-drawer-term')?.focus(), 50);
    }
    return;
  }

  // 2. 全局 Esc：依次关闭概念抽屉 -> 底部抽屉 -> 弹窗 -> 悬浮草稿 -> 答题卡/设置 -> 暂停自动跳下题
  if (e.key === 'Escape') {
    if (typeof conceptState !== 'undefined' && conceptState.ui.drawerOpen && typeof closeConceptDrawer === 'function') {
      e.preventDefault();
      closeConceptDrawer();
      return;
    }
    const sheet = document.getElementById('uq-course-type-sheet');
    if (sheet && sheet.classList.contains('open')) {
      e.preventDefault();
      if (typeof closeCourseTypeSheet === 'function') closeCourseTypeSheet();
      else sheet.querySelector('[data-close-sheet]')?.click();
      return;
    }
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && !modalRoot.classList.contains('hidden')) {
      e.preventDefault();
      if (typeof closeModal === 'function') closeModal();
      return;
    }
    const scratchOverlay = document.getElementById('scratchpad-overlay');
    if (scratchOverlay && !scratchOverlay.classList.contains('hidden')) {
      e.preventDefault();
      if (typeof closeScratchpad === 'function') closeScratchpad();
      return;
    }
    if (state.activeView === 'practice') {
      if (state.session.showNav || state.session.showSettings) {
        e.preventDefault();
        state.session.showNav = false;
        state.session.showSettings = false;
        render();
        return;
      }
      if (state.session.autoNextPending) {
        e.preventDefault();
        document.getElementById('btn-cancel-autonext')?.click();
        return;
      }
    }
    return;
  }

  // 3. 全局快捷键速查表：? 或 ⌘/Ctrl + /
  if ((e.key === '?' && !e.metaKey && !e.ctrlKey && !e.altKey) || ((e.metaKey || e.ctrlKey) && (e.key === '/' || code === 'Slash'))) {
    e.preventDefault();
    if (typeof openShortcutsModal === 'function') openShortcutsModal();
    return;
  }

  // 4. 全局页面与主题切换（Option/Alt 组合，使用 e.code 兼容 macOS/iPadOS 特殊字符）
  if (e.altKey && !e.metaKey && !e.ctrlKey) {
    const navMap = { Digit1: 'dashboard', Digit2: 'practice', Digit3: 'concepts', Digit4: 'wrongbook', Digit5: 'bank' };
    if (navMap[code]) {
      e.preventDefault();
      const targetBtn = document.querySelector(`[data-nav="${navMap[code]}"]`);
      if (targetBtn) targetBtn.click();
      return;
    }
    if (code === 'KeyT') {
      e.preventDefault();
      document.getElementById('btn-theme-toggle')?.click();
      return;
    }
  }

  // 若有弹窗或底部抽屉打开，拦截刷题区单键快捷键
  const modalRoot = document.getElementById('modal-root');
  if (modalRoot && !modalRoot.classList.contains('hidden')) return;
  const sheet = document.getElementById('uq-course-type-sheet');
  if (sheet && sheet.classList.contains('open')) return;

  // 5. 刷题页专属快捷键
  if (state.activeView !== 'practice' || state.session.sessionCompleted || state.session.examFinished) return;
  const qid = state.session.queue[state.session.index];
  const q = state.questions.find(item => item.id === qid);
  if (!q) return;
  const ans = ensureSessionAnswer(qid);
  const showSolution = state.session.studyMode ? (!state.prefs.flashcardHideAnswer || ans.revealedFlashcard) : (!state.session.isExam && ans.submitted);

  // 苹果标准 Command 组合键（⌘Z 撤回、⌘⌫ 清空草稿、⌘S 收藏、⌘I AI剖析、⌘E 纠错、⌘, 设置）
  if ((e.metaKey || e.ctrlKey) && !e.altKey) {
    if (lk === 'z') { e.preventDefault(); undoScratchStroke(); return; }
    if (e.key === 'Backspace' && state.prefs.splitScratchpad) { e.preventDefault(); clearScratchStrokes(); showToast('已清空本题演草板', 'info'); return; }
    if (lk === 's') { e.preventDefault(); document.getElementById('btn-toggle-fav')?.click(); return; }
    if (lk === 'i') { const btn = document.getElementById('btn-ask-ai-tutor'); if (btn) { e.preventDefault(); btn.click(); } return; }
    if (lk === 'e') { e.preventDefault(); document.getElementById('btn-inline-edit-q')?.click(); return; }
    if (e.key === ',' && !state.session.isExam) { e.preventDefault(); state.session.showSettings = !state.session.showSettings; if (state.session.showSettings) state.session.showNav = false; render(); return; }
  }

  // 切题：←/→ 或 J/K
  if (e.key === 'ArrowRight' || (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && lk === 'j')) { goQuestion(1); return; }
  if (e.key === 'ArrowLeft' || (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && lk === 'k')) { goQuestion(-1); return; }

  // 题型筛选栏左右切换：[ / ]
  if (!e.metaKey && !e.ctrlKey && !e.altKey && (code === 'BracketLeft' || code === 'BracketRight')) {
    const chips = Array.from(document.querySelectorAll('[data-practice-switch-type]'));
    if (chips.length > 1) {
      e.preventDefault();
      const curIdx = Math.max(0, chips.findIndex(c => c.classList.contains('active')));
      const nextIdx = code === 'BracketRight' ? (curIdx + 1) % chips.length : (curIdx - 1 + chips.length) % chips.length;
      chips[nextIdx].click();
    }
    return;
  }

  // Shift + 1~6：排除 / 恢复干扰项（使用 e.code 兼容 Shift 后的符号）
  if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && /^Digit[1-6]$/.test(code)) {
    const num = Number(code.slice(5));
    const order = getOptionOrder(q, ans);
    if (!showSolution && q.type !== 'true_false' && num >= 1 && num <= order.length) {
      e.preventDefault();
      const origIdx = order[num - 1];
      document.querySelector(`[data-elim-orig="${origIdx}"]`)?.click();
    }
    return;
  }

  // 单键功能（无修饰键）
  if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
    if (lk === 'd') {
      if (window.innerWidth >= 1024) { state.prefs.splitScratchpad = !state.prefs.splitScratchpad; if (typeof touchPrefs === 'function') touchPrefs(); saveState(); render(); }
      else openScratchpad();
      return;
    }
    if (lk === 'g') { state.session.showNav = !state.session.showNav; if (state.session.showNav) state.session.showSettings = false; render(); return; }
    if (lk === 'b') { if (!state.session.isExam) { state.session.showSettings = !state.session.showSettings; if (state.session.showSettings) state.session.showNav = false; render(); } return; }
    if (lk === 'm') { document.getElementById('btn-toggle-flag')?.click(); return; }
    if (lk === 'w') { document.getElementById('btn-toggle-wrong')?.click(); return; }
    if (lk === 's') { document.getElementById('btn-toggle-fav')?.click(); return; }
    if (lk === 'e') { document.getElementById('btn-inline-edit-q')?.click(); return; }
    if (lk === 'i') { const btn = document.getElementById('btn-ask-ai-tutor'); if (btn) { e.preventDefault(); btn.click(); } return; }
    if (lk === 'y') { const btn = document.getElementById('btn-copy-ai-tutor-prompt'); if (btn) { e.preventDefault(); btn.click(); } return; }
    if (lk === 'x') { const btn = document.getElementById('btn-toggle-pyrunner'); if (btn) { e.preventDefault(); btn.click(); } return; }
    if (lk === 'p') { const btn = document.getElementById('btn-cancel-autonext'); if (btn) { e.preventDefault(); btn.click(); } return; }
    if (lk === 'n') {
      const noteEl = document.getElementById('personal-note-input');
      if (noteEl) {
        e.preventDefault();
        noteEl.focus();
        noteEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }
    if (lk === 'c' && state.prefs.splitScratchpad) { clearScratchStrokes(); showToast('已清空本题演草板', 'info'); return; }
  }

  // Enter / Space：闪卡揭晓 / 提交 / 下一题
  if (e.key === 'Enter' || e.key === ' ') {
    if (state.session.studyMode && state.prefs.flashcardHideAnswer && !ans.revealedFlashcard) {
      e.preventDefault(); ans.revealedFlashcard = true; render(); return;
    }
    if (e.key === ' ') {
      if (showSolution) {
        e.preventDefault();
        goQuestion(1);
      }
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!ans.submitted && !state.session.studyMode) {
        if (q.type === 'short_answer' && !state.session.isExam) { ans.submitted = true; saveState(); render(); }
        else submitCurrentQuestion();
      } else goQuestion(1);
    }
    return;
  }

  // 数字键 1~3 在解析已展示时：直接触发主观题自评或艾宾浩斯掌握度评分（Anki 式流畅闭环）
  if (showSolution && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && ['1', '2', '3'].includes(e.key)) {
    const sgMap = { '1': 'mastered', '2': 'partial', '3': 'missed' };
    const sgBtn = document.querySelector(`[data-self-grade="${sgMap[e.key]}"]`);
    if (sgBtn) { e.preventDefault(); sgBtn.click(); return; }
    const srsMap = { '1': '5', '2': '4', '3': '3' };
    const srsBtn = document.querySelector(`[data-srs-rate="${srsMap[e.key]}"]`);
    if (srsBtn) { e.preventDefault(); srsBtn.click(); return; }
  }

  // 未交卷/作答中：1~6 选答案，T/F 判断题
  if ((!ans.submitted || state.session.isExam) && !state.session.studyMode && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
    const order = getOptionOrder(q, ans);
    if (q.type === 'true_false') {
      if (e.key === '1' || lk === 't') { ans.userChoice = [0]; if (!state.session.isExam && state.prefs.instantGrade) submitCurrentQuestion(); else render(); }
      if (e.key === '2' || lk === 'f') { ans.userChoice = [1]; if (!state.session.isExam && state.prefs.instantGrade) submitCurrentQuestion(); else render(); }
    } else if (q.type === 'single_choice' || q.type === 'multi_choice') {
      const num = parseInt(e.key, 10);
      if (num >= 1 && num <= order.length) {
        const origIdx = order[num - 1];
        if (q.type === 'multi_choice') {
          ans.userChoice = ans.userChoice.includes(origIdx) ? ans.userChoice.filter(x => x !== origIdx) : [...ans.userChoice, origIdx];
          render();
        } else {
          ans.userChoice = [origIdx];
          if (!state.session.isExam && state.prefs.instantGrade) submitCurrentQuestion();
          else render();
        }
      }
    }
  }
});

const _tabScrollPositions = Object.create(null);
function triggerMicroHaptic(ms = 6) {
  try {
    if (navigator && typeof navigator.vibrate === 'function' && document.documentElement.classList.contains('uq-android')) {
      navigator.vibrate(ms);
    }
  } catch (_) {}
}
function switchTabSmoothly(targetView) {
  if (!targetView) return;
  triggerMicroHaptic(6);
  const curY = typeof getAppScrollTop === 'function' ? getAppScrollTop() : window.scrollY;
  if (state.activeView === targetView) {
    if (curY > 8) {
      if (typeof setAppScrollTop === 'function') setAppScrollTop(0, true);
      else window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    return;
  }
  _tabScrollPositions[state.activeView] = curY;
  cancelAutoNext();
  if (typeof flushPendingSave === 'function') flushPendingSave();
  state.activeView = targetView;
  render();
  const rootEl = document.getElementById('app-root');
  if (rootEl) {
    rootEl.classList.remove('uq-view-enter');
    void rootEl.offsetWidth;
    rootEl.classList.add('uq-view-enter');
  }
  const savedY = Number(_tabScrollPositions[targetView] || 0);
  if (typeof setAppScrollTop === 'function') setAppScrollTop(savedY, false);
  else window.scrollTo(0, savedY);
}

document.querySelectorAll('[data-nav]').forEach(btn => {
  btn.addEventListener('click', () => switchTabSmoothly(btn.dataset.nav));
});

document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
  const order = ['system', 'light', 'dark'];
  const cur = state.prefs.theme || 'system';
  state.prefs.theme = order[(order.indexOf(cur) + 1) % order.length];
  if (typeof touchPrefs === 'function') touchPrefs();
  applyTheme();
  saveState();
  const names = { system: '跟随系统主题', light: '浅色模式', dark: '深色模式' };
  showToast('已切换为：' + names[state.prefs.theme], 'info');
});

document.getElementById('btn-account-entry')?.addEventListener('click', () => openAuthModal('login'));
document.getElementById('modal-root')?.addEventListener('click', e => { if (e.target.id === 'modal-root') closeModal(); });

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    if (typeof flushPendingSave === 'function') flushPendingSave();
  }
  if (state.auth.mode !== 'cloud' || !hasCloudConfig()) return;
  if (document.visibilityState === 'hidden') {
    clearTimeout(cloudSyncTimer);
    pushToCloud(true, false, true);
  } else if (document.visibilityState === 'visible' && Date.now() - lastCloudPullAt > 5000) {
    pullFromCloud();
  }
});

window.addEventListener('online', async () => {
  if (typeof flushPendingSave === 'function') flushPendingSave();
  if (typeof updateAccountBadge === 'function') updateAccountBadge();
  if (state.auth.mode === 'cloud' && hasCloudConfig()) {
    showToast('网络已恢复，正在自动同步云端进度…', 'info');
    await pushToCloud(true);
    await pullFromCloud();
  }
});

window.addEventListener('offline', () => {
  if (typeof updateAccountBadge === 'function') updateAccountBadge();
  showToast('当前已离线，刷题进度将暂存本机，联网后自动同步', 'info');
});

window.addEventListener('pagehide', () => {
  if (typeof flushPendingSave === 'function') flushPendingSave();
  if (state.auth.mode === 'cloud' && hasCloudConfig()) {
    clearTimeout(cloudSyncTimer);
    pushToCloud(true, false, true);
  }
});

window.addEventListener('load', async () => {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
  initScratchpadEvents();
  await initStorageEngine();

  // 支持分享码直达链接 (?code=XXXXXX)
  try {
    const urlParams = new URLSearchParams(window.location.search);
    const linkCode = (urlParams.get('code') || '').trim().toUpperCase();
    if (linkCode.length >= 3) {
      localStorage.setItem('uniquiz_pending_share_code', linkCode);
      urlParams.delete('code');
      const cleanQuery = urlParams.toString();
      history.replaceState(null, '', window.location.pathname + (cleanQuery ? '?' + cleanQuery : '') + window.location.hash);
    }
  } catch (e) {}

  // 支持新设备一键配置链接 (#cfg=base64)
  if (window.location.hash && window.location.hash.startsWith('#cfg=')) {
    try {
      const parsed = JSON.parse(atob(window.location.hash.slice(5)));
      if (parsed.u && parsed.k) {
        saveCloudConfig(parsed.u, parsed.k);
        history.replaceState(null, '', window.location.pathname);
        showToast('已自动导入云端同步配置，直接登录即可！', 'success');
      }
    } catch (e) {}
  }

  loadCloudConfig();
  loadAuthSession();
  loadState();
  if (typeof initConceptsEngine === 'function') await initConceptsEngine();
  applyTheme();
  render();
  if (window.lucide) window.lucide.createIcons();
  if (state.auth.mode === 'cloud' && hasCloudConfig()) {
    await pullFromCloud();
  } else {
    try {
      const pendingCode = localStorage.getItem('uniquiz_pending_share_code');
      if (pendingCode) showToast(`已识别分享码 ${pendingCode}，登录后将自动为你添加题库`, 'info');
    } catch (_) {}
  }
});
