// ==================== 弹窗交互、打印排版与账号/AI配置管理 ====================

let _modalCloseTimer = null;
let _modalHistoryPushed = false;
let _suppressPopClose = false;

function _pushOverlayHistory() {
  if (_modalHistoryPushed) return;
  try {
    if (window.history && window.history.pushState) {
      window.history.pushState({ uqOverlay: 'modal' }, '');
      _modalHistoryPushed = true;
    }
  } catch (_) {}
}

function _popOverlayHistoryIfNeeded() {
  if (!_modalHistoryPushed) return;
  _modalHistoryPushed = false;
  try {
    if (window.history && window.history.state && window.history.state.uqOverlay === 'modal') {
      _suppressPopClose = true;
      window.history.back();
      setTimeout(() => { _suppressPopClose = false; }, 120);
    }
  } catch (_) {
    _suppressPopClose = false;
  }
}

if (typeof window !== 'undefined') {
  window.AxiomHandleBack = window.UniQuizHandleBack = () => {
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && !modalRoot.classList.contains('hidden')) {
      closeModal(true);
      return true;
    }
    const sheetRoot = document.getElementById('sheet-root');
    if (sheetRoot && !sheetRoot.classList.contains('hidden') && typeof closeCourseTypeSheet === 'function') {
      closeCourseTypeSheet();
      return true;
    }
    const conceptRoot = document.getElementById('concept-drawer-root');
    if (conceptRoot && !conceptRoot.classList.contains('hidden') && typeof closeConceptDrawer === 'function') {
      closeConceptDrawer();
      return true;
    }
    return false;
  };
}

if (typeof window !== 'undefined' && !window._uqBackHandlerBound) {
  window._uqBackHandlerBound = true;
  window.addEventListener('popstate', () => {
    if (_suppressPopClose) return;
    _modalHistoryPushed = false;
    const modalRoot = document.getElementById('modal-root');
    if (modalRoot && !modalRoot.classList.contains('hidden')) {
      closeModal(true);
      return;
    }
    const sheetRoot = document.getElementById('sheet-root');
    if (sheetRoot && !sheetRoot.classList.contains('hidden') && typeof closeCourseTypeSheet === 'function') {
      closeCourseTypeSheet();
    }
  });
}

let _scrollLockCount = 0;
let _lockedScrollY = 0;

function lockPageScroll() {
  _scrollLockCount += 1;
  if (_scrollLockCount > 1) return;
  const html = document.documentElement;
  const body = document.body;
  html.classList.add('uq-scroll-locked');
  if (!html.classList.contains('uq-android')) {
    _lockedScrollY = window.scrollY || window.pageYOffset || 0;
    body.style.position = 'fixed';
    body.style.top = `-${_lockedScrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
  }
}

function unlockPageScroll() {
  if (_scrollLockCount <= 0) return;
  _scrollLockCount -= 1;
  if (_scrollLockCount > 0) return;
  const html = document.documentElement;
  const body = document.body;
  html.classList.remove('uq-scroll-locked');
  if (!html.classList.contains('uq-android')) {
    body.style.position = '';
    body.style.top = '';
    body.style.left = '';
    body.style.right = '';
    body.style.width = '';
    body.style.overflow = '';
    window.scrollTo(0, _lockedScrollY);
  }
}

function bindOverlayTouchGuard(overlayEl) {
  if (!overlayEl || overlayEl._uqTouchGuarded) return;
  overlayEl._uqTouchGuarded = true;
  let startY = 0;
  overlayEl.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) startY = e.touches[0].clientY;
  }, { passive: true });
  overlayEl.addEventListener('touchmove', (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    let node = e.target;
    let scrollable = null;
    while (node && node !== overlayEl && node !== document.body) {
      const cs = window.getComputedStyle(node);
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
        scrollable = node;
        break;
      }
      node = node.parentElement;
    }
    if (!scrollable) {
      e.preventDefault();
      return;
    }
    const curY = e.touches[0].clientY;
    const dy = curY - startY;
    const atTop = scrollable.scrollTop <= 0 && dy > 0;
    const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1 && dy < 0;
    if (atTop || atBottom) e.preventDefault();
  }, { passive: false });
}

function openModal(html) {
  const root = document.getElementById('modal-root');
  const panel = document.getElementById('modal-panel');
  if (!root || !panel) return;
  bindOverlayTouchGuard(root);
  if (_modalCloseTimer) { clearTimeout(_modalCloseTimer); _modalCloseTimer = null; }
  const wasHidden = root.classList.contains('hidden');
  panel.innerHTML = html;
  root.classList.remove('hidden', 'uq-modal-open');
  root.classList.add('flex');
  if (wasHidden) {
    lockPageScroll();
    _pushOverlayHistory();
  }
  if (typeof renderIconsFast === 'function') renderIconsFast(panel);
  else if (window.lucide) window.lucide.createIcons({ nodes: [panel] });
  requestAnimationFrame(() => {
    requestAnimationFrame(() => root.classList.add('uq-modal-open'));
  });
}

function closeModal(fromPopState = false) {
  const root = document.getElementById('modal-root');
  if (!root || root.classList.contains('hidden')) return;
  root.classList.remove('uq-modal-open');
  if (!fromPopState) _popOverlayHistoryIfNeeded();
  if (_modalCloseTimer) clearTimeout(_modalCloseTimer);
  _modalCloseTimer = setTimeout(() => {
    root.classList.add('hidden');
    root.classList.remove('flex');
    _modalCloseTimer = null;
    unlockPageScroll();
  }, 240);
}

function openConfirmModal(title, desc, onConfirm) {
  openModal(`
    <div class="uq-ios-sheet">
      <div class="uq-ios-header">
        <div></div>
        <div class="uq-ios-title">确认操作</div>
        <button type="button" id="modal-cancel-x" class="uq-ios-close-btn" aria-label="关闭">
          <i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i>
        </button>
      </div>
      <div class="uq-ios-body space-y-2 text-center py-5">
        <h3 class="font-semibold text-[16px] leading-snug">${escapeHtml(title)}</h3>
        <p class="text-[13px] text-slate-500 dark:text-slate-400 leading-relaxed">${escapeHtml(desc)}</p>
      </div>
      <div class="uq-ios-footer">
        <button type="button" id="modal-cancel" class="uq-ios-btn-secondary flex-1">取消</button>
        <button type="button" id="modal-ok" class="uq-ios-btn-primary !bg-rose-600">确认</button>
      </div>
    </div>
  `);
  document.getElementById('modal-cancel-x')?.addEventListener('click', closeModal);
  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  document.getElementById('modal-ok').addEventListener('click', () => { closeModal(); onConfirm(); });
}

// 打印 / 导出 PDF 试卷（含安全图片白名单与公式保护渲染）
function printQuestionSheet(questionList, title, includeAnswers = true) {
  if (!questionList.length) {
    showToast('当前没有可打印的题目', 'error');
    return;
  }
  const container = document.getElementById('print-sheet-root');
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  container.innerHTML = `
    <div style="border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px;">
      <h1 style="font-size: 20px; font-weight: 700; margin: 0;">${escapeHtml(title)}</h1>
      <div style="font-size: 12px; color: #475569; margin-top: 4px;">共 ${questionList.length} 题 · ${includeAnswers ? '含答案解析速背版' : '空白刷题卷'} · 生成日期 ${todayKey(0)}</div>
    </div>
    ${questionList.map((q, idx) => {
      const t = (TYPE_META[q.type] || TYPE_META.single_choice).label;
      const safeImg = sanitizeImageUrl(q.image);
      const imgHtml = safeImg ? `<div style="margin: 8px 0;"><img src="${escapeHtml(safeImg)}" alt="配图" style="max-width: 320px; max-height: 200px; object-fit: contain;" /></div>` : '';
      const opts = (q.options || []).length && q.type !== 'true_false'
        ? `<div style="margin: 6px 0 6px 16px;">${q.options.map((o, i) => `<div>${letters[i]}. ${renderRichText(o)}</div>`).join('')}</div>`
        : '';
      let ansText = '';
      if (q.type === 'single_choice' || q.type === 'multi_choice') ansText = q.answer.map(i => letters[i]).join('');
      else if (q.type === 'true_false') ansText = q.answer[0] === 0 ? '正确' : '错误';
      else if (q.type === 'fill_blank') ansText = q.answer.map(a => Array.isArray(a) ? a[0] : a).join('；');
      else ansText = q.answer[0] || '';
      const stemHtml = renderRichText(q.stem, false, () => '______');
      return `
        <div style="margin-bottom: 18px; page-break-inside: avoid; font-size: 13px; line-height: 1.65;">
          <div><strong>${idx + 1}. [${t}]</strong> ${stemHtml}</div>
          ${imgHtml}
          ${opts}
          ${includeAnswers ? `
            <div style="margin-top: 6px; padding: 6px 10px; background: #f8fafc; border-left: 3px solid #4f46e5; font-size: 12px;">
              <div><strong>答案：</strong>${escapeHtml(ansText)}</div>
              ${q.analysis ? `<div style="margin-top: 2px;"><strong>解析：</strong>${renderRichText(q.analysis)}</div>` : ''}
              ${q.note ? `<div style="margin-top: 2px; color: #4338ca;"><strong>个人笔记：</strong>${escapeHtml(q.note)}</div>` : ''}
            </div>
          ` : ''}
        </div>
      `;
    }).join('')}
  `;
  renderMathIn(container);
  setTimeout(() => window.print(), 120);
}

function openTemplateModal() {
  const jsonStr = JSON.stringify(SAMPLE_TEMPLATE_BUNDLE, null, 2);
  openModal(`
    <div class="p-6 space-y-4 overflow-y-auto">
      <div class="flex items-center justify-between">
        <h3 class="font-bold text-slate-900 text-base">如何添加题库（标准 JSON 示例）</h3>
        <button type="button" id="modal-close-x" class="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"><i data-lucide="x" class="w-4 h-4"></i></button>
      </div>
      <p class="text-xs text-slate-600 leading-relaxed">登录后进入 <strong>题库 → JSON 导入 / AI 智能导题</strong>，上传 .json 或粘贴原始题目文本即可自动建课并同步到所有设备：</p>
      <pre class="p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-72 overflow-y-auto">${escapeHtml(jsonStr)}</pre>
      <div class="flex flex-wrap justify-end gap-2">
        <button type="button" id="btn-tpl-copy" class="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold">复制示例 JSON</button>
        <button type="button" id="btn-tpl-download" class="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">下载示例 .json 文件</button>
      </div>
    </div>
  `);
  document.getElementById('modal-close-x').addEventListener('click', closeModal);
  document.getElementById('btn-tpl-copy').addEventListener('click', () => copyText(jsonStr));
  document.getElementById('btn-tpl-download').addEventListener('click', () => {
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Axiom_示例题库模板.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('已下载示例模板 .json', 'success');
  });
}

function openSubscribeModal() {
  if (state.auth.mode !== 'cloud' || !state.auth.accessToken) {
    showToast('请先登录云端账号后再加入共享课程', 'error');
    openAuthModal('login');
    return;
  }
  openModal(`
    <div class="uq-ios-sheet">
      <div class="uq-ios-header">
        <div></div>
        <div class="uq-ios-title">凭码加入课程</div>
        <button type="button" id="modal-close-x" class="uq-ios-close-btn" aria-label="关闭"><i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i></button>
      </div>
      <div class="uq-ios-body space-y-3">
        <div class="uq-ios-group">
          <div class="uq-ios-row">
            <label for="sub-code-input" class="block text-[12px] text-slate-400">分享码 / 班级码</label>
            <input type="text" id="sub-code-input" placeholder="如 MARX26 或 CS2401" autocomplete="off" class="uq-ios-input uq-ios-input-mono uppercase tracking-wider" />
          </div>
        </div>
        <div id="sub-code-err" class="hidden px-3 py-2 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-[12.5px] font-medium"></div>
        <p class="uq-ios-footnote">输入 6 位课程分享码或班级码即可同步题库，你的做题进度与错题完全独立。</p>
      </div>
      <div class="uq-ios-footer">
        <button type="button" id="sub-cancel" class="uq-ios-btn-secondary">取消</button>
        <button type="button" id="sub-submit" class="uq-ios-btn-primary">立即加入并同步</button>
      </div>
    </div>
  `);
  document.getElementById('modal-close-x').addEventListener('click', closeModal);
  document.getElementById('sub-cancel').addEventListener('click', closeModal);
  const submitBtn = document.getElementById('sub-submit');
  submitBtn.addEventListener('click', async () => {
    const code = document.getElementById('sub-code-input').value.trim();
    const errBox = document.getElementById('sub-code-err');
    errBox.classList.add('hidden');
    submitBtn.disabled = true;
    submitBtn.textContent = '同步中...';
    try {
      const matched = await subscribeByShareCode(code);
      closeModal();
      showToast(`成功加入 ${matched.length} 门共享课：${matched.map(x => x.course_name).join('、')}`, 'success');
    } catch (e) {
      errBox.textContent = e.message || '加入失败';
      errBox.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = '立即加入并同步';
    }
  });
}

function openShareCourseModal(course) {
  if (state.auth.mode !== 'cloud' || !state.auth.accessToken) {
    showToast('请先登录云端账号后再设置共享', 'error');
    openAuthModal('login');
    return;
  }
  const meta = state.bankMetaMap[course.id] || { isOwner: true, visibility: 'private', shareCode: '', classCode: '', version: 1 };
  const initShare = meta.shareCode || genShareCode();
  const chevSvg = `<svg class="uq-ios-select-chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8l3-3 3 3M7 12l3 3 3-3"/></svg>`;
  openModal(`
    <div class="uq-ios-sheet">
      <div class="uq-ios-header">
        <div></div>
        <div class="uq-ios-title">共享设置</div>
        <button type="button" id="modal-close-x" class="uq-ios-close-btn" aria-label="关闭"><i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i></button>
      </div>
      <div class="uq-ios-body space-y-3.5">
        <div class="uq-ios-group">
          <div class="uq-ios-row uq-ios-field-row">
            <label for="share-vis" class="uq-ios-field-label">可见范围</label>
            <div class="uq-ios-select-wrap">
              <select id="share-vis" class="uq-ios-select">
                <option value="private" ${meta.visibility === 'private' ? 'selected' : ''}>仅自己私密</option>
                <option value="code" ${meta.visibility === 'code' ? 'selected' : ''}>凭分享码共享</option>
              </select>
              ${chevSvg}
            </div>
          </div>
          <div class="uq-ios-row">
            <div class="flex items-center justify-between gap-2">
              <label for="share-code-val" class="text-[12px] text-slate-400">6 位课程分享码</label>
              <div class="flex items-center gap-2.5">
                <button type="button" id="btn-regen-code" class="uq-ios-link-btn text-[12px]">换一个</button>
                <button type="button" id="btn-copy-share-code" class="uq-ios-link-btn text-[12px]">复制码</button>
                <button type="button" id="btn-copy-share-link" class="uq-ios-link-btn text-[12px]">复制链接</button>
              </div>
            </div>
            <input type="text" id="share-code-val" value="${escapeHtml(initShare)}" class="uq-ios-input uq-ios-input-mono uppercase" />
          </div>
          <div class="uq-ios-row">
            <label for="share-class-code" class="block text-[12px] text-slate-400">统一班级码（可选）</label>
            <input type="text" id="share-class-code" value="${escapeHtml(meta.classCode || '')}" placeholder="如 CS2401（多门课填同码一键加入）" class="uq-ios-input uq-ios-input-mono uppercase" />
          </div>
        </div>
        <p class="uq-ios-footnote">开启后同学可凭码只读订阅《${escapeHtml(course.name)}》，你更新题目时全班自动同步。</p>
      </div>
      <div class="uq-ios-footer">
        <button type="button" id="share-cancel" class="uq-ios-btn-secondary">取消</button>
        <button type="button" id="share-save" class="uq-ios-btn-primary">保存并同步</button>
      </div>
    </div>
  `);
  document.getElementById('modal-close-x').addEventListener('click', closeModal);
  document.getElementById('share-cancel').addEventListener('click', closeModal);
  document.getElementById('btn-regen-code').addEventListener('click', () => {
    document.getElementById('share-code-val').value = genShareCode();
  });
  document.getElementById('btn-copy-share-code').addEventListener('click', () => {
    copyText(document.getElementById('share-code-val').value.trim().toUpperCase());
  });
  document.getElementById('btn-copy-share-link').addEventListener('click', () => {
    const code = document.getElementById('share-code-val').value.trim().toUpperCase();
    const link = `${window.location.origin}${window.location.pathname}?code=${encodeURIComponent(code)}`;
    copyText(link);
  });
  document.getElementById('share-save').addEventListener('click', async () => {
    const vis = document.getElementById('share-vis').value;
    const sc = document.getElementById('share-code-val').value.trim().toUpperCase();
    const cc = document.getElementById('share-class-code').value.trim().toUpperCase();
    state.bankMetaMap[course.id] = {
      ...meta,
      isOwner: true,
      visibility: vis,
      shareCode: vis === 'code' ? (sc || genShareCode()) : '',
      classCode: vis === 'code' ? cc : ''
    };
    markBankDirty(course.id);
    saveState();
    closeModal();
    render();
    await pushToCloud(false);
  });
}

// 课程新建/编辑/删除（已修复漏标 markBankDirty 与 markBankDeleted 的致命 Bug）
function openCourseModal(existing) {
  if (existing && !isCourseOwner(existing.id)) {
    showToast('共享订阅课程为只读，请先克隆为个人副本再编辑', 'error');
    return;
  }
  const c = existing || { id: null, name: '', category: '专业必修课', discipline: '通用综合', examDate: '' };
  const presets = (typeof COURSE_CATEGORIES !== 'undefined') ? COURSE_CATEGORIES : ['公共基础课','专业必修课','专业选修课','通识思政课'];
  const isCustomCat = Boolean(c.category && !presets.includes(c.category));
  const disciplines = (typeof COURSE_DISCIPLINES !== 'undefined') ? COURSE_DISCIPLINES : ['通用综合'];
  const initProf = typeof inferCourseProfile === 'function' ? inferCourseProfile(c.name) : { hint: '' };

  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="font-bold text-slate-900 text-base">${existing ? '编辑课程' : '新建大学课程'}</h3>
        <button type="button" id="modal-close-x" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="space-y-3">
        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">课程名称 *</label>
          <input type="text" id="cm-name" value="${escapeHtml(c.name)}" placeholder="例如：计算机网络 / 线性代数 / 马克思主义基本原理" class="w-full px-3 py-2 apple-inner border border-slate-200 text-sm" />
          <div id="cm-smart-hint" class="mt-1.5 text-[11px] text-indigo-600 font-medium ${initProf.hint ? '' : 'hidden'}">✨ 智能识别：${escapeHtml(initProf.hint || '')}</div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">课程类别（输入课名自动识别）</label>
            <select id="cm-cat" class="w-full px-3 py-2 apple-inner border border-slate-200 text-sm bg-white">
              ${presets.map(k => `<option value="${k}" ${!isCustomCat && c.category === k ? 'selected' : ''}>${k}</option>`).join('')}
              <option value="__custom__" ${isCustomCat ? 'selected' : ''}>+ 自定义分类...</option>
            </select>
            <input type="text" id="cm-cat-custom" value="${isCustomCat ? escapeHtml(c.category) : ''}" placeholder="输入自定义分类名称" class="mt-2 w-full px-3 py-2 apple-inner border border-slate-200 text-xs ${isCustomCat ? '' : 'hidden'}" />
          </div>
          <div>
            <label class="block text-xs font-medium text-slate-600 mb-1">学科领域（联动刷题工具）</label>
            <select id="cm-disc" class="w-full px-3 py-2 apple-inner border border-slate-200 text-sm bg-white">
              ${disciplines.map(d => `<option value="${d}" ${(c.discipline || initProf.discipline || '通用综合') === d ? 'selected' : ''}>${d}</option>`).join('')}
            </select>
          </div>
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">考试日期（可选，首页显示倒计时）</label>
          <input type="date" id="cm-date" value="${escapeHtml(c.examDate || '')}" class="w-full px-3 py-2 apple-inner border border-slate-200 text-sm" />
        </div>
      </div>
      <div class="flex items-center justify-between pt-2">
        ${existing ? `<button type="button" id="modal-del-course" class="px-3 py-2 apple-pill text-rose-600 hover:bg-rose-50 text-xs font-semibold">删除课程</button>` : '<span></span>'}
        <div class="flex gap-2">
          <button type="button" id="modal-cancel" class="px-4 py-2 apple-pill bg-slate-100 text-slate-700 text-sm font-medium">取消</button>
          <button type="button" id="modal-save-course" class="px-4 py-2 apple-pill bg-indigo-600 text-white text-sm font-semibold">${existing ? '保存修改' : '创建课程'}</button>
        </div>
      </div>
    </div>
  `);
  document.getElementById('modal-close-x').addEventListener('click', closeModal);
  document.getElementById('modal-cancel').addEventListener('click', closeModal);

  const nameEl = document.getElementById('cm-name');
  const catEl = document.getElementById('cm-cat');
  const customCatEl = document.getElementById('cm-cat-custom');
  const discEl = document.getElementById('cm-disc');
  const hintEl = document.getElementById('cm-smart-hint');
  let userTouchedCat = Boolean(existing);

  catEl.addEventListener('change', () => {
    userTouchedCat = true;
    customCatEl.classList.toggle('hidden', catEl.value !== '__custom__');
    if (catEl.value === '__custom__') customCatEl.focus();
  });
  discEl.addEventListener('change', () => { userTouchedCat = true; });

  nameEl.addEventListener('input', () => {
    if (typeof inferCourseProfile !== 'function') return;
    const prof = inferCourseProfile(nameEl.value);
    if (!userTouchedCat && nameEl.value.trim()) {
      catEl.value = prof.category;
      discEl.value = prof.discipline;
      customCatEl.classList.add('hidden');
    }
    if (prof.hint) {
      hintEl.textContent = `✨ 智能识别：${prof.category} · ${prof.hint}`;
      hintEl.classList.remove('hidden');
    } else {
      hintEl.classList.add('hidden');
    }
  });

  const delBtn = document.getElementById('modal-del-course');
  if (delBtn) {
    delBtn.addEventListener('click', () => {
      openConfirmModal(`删除课程「${existing.name}」？`, '该课程下的所有题目将同时从本机与云端移除，不可撤销。', () => {
        const delId = existing.id;
        state.courses = state.courses.filter(x => x.id !== delId);
        state.questions = state.questions.filter(q => q.courseId !== delId);
        if (typeof StoreIndex !== 'undefined') StoreIndex.invalidate();
        delete state.bankMetaMap[delId];
        if (state.bankSelectedCourse === delId) state.bankSelectedCourse = null;
        markBankDeleted(delId);
        saveState();
        showToast('课程已删除并同步队列', 'info');
        render();
      });
    });
  }
  document.getElementById('modal-save-course').addEventListener('click', () => {
    const name = nameEl.value.trim();
    if (!name) {
      showToast('请输入课程名称', 'error');
      return;
    }
    const cat = catEl.value === '__custom__' ? (customCatEl.value.trim() || '自定义课程') : catEl.value;
    const discipline = discEl.value || '通用综合';
    const prof = typeof inferCourseProfile === 'function' ? inferCourseProfile(name) : { toolPreset: 'general' };
    const toolPreset = discipline === '计算机与编程' ? 'code' : discipline === '数理与工程' ? 'math' : prof.toolPreset;
    const examDate = document.getElementById('cm-date').value;
    if (existing) {
      existing.name = name;
      existing.category = cat;
      existing.discipline = discipline;
      existing.toolPreset = toolPreset;
      existing.examDate = examDate;
      markBankDirty(existing.id);
    } else {
      const newId = uid('c');
      state.courses.unshift({ id: newId, name, category: cat, discipline, toolPreset, examDate, color: 'indigo' });
      state.bankMetaMap[newId] = { isOwner: true, ownerEmail: state.auth.email || '', visibility: 'private', shareCode: '', classCode: '', version: 0 };
      markBankDirty(newId);
    }
    saveState();
    closeModal();
    showToast(existing ? '课程已更新' : '课程已创建', 'success');
    render();
  });
}

function openSharedReadonlyModal(q) {
  const course = getCourseById(q.courseId);
  const meta = state.bankMetaMap[q.courseId] || {};
  openModal(`
    <div class="p-6 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="font-bold text-slate-900 text-base">共享订阅题库只读保护</h3>
        <button type="button" id="modal-close-x" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <p class="text-xs text-slate-600 leading-relaxed">
        《<strong>${escapeHtml(course.name)}</strong>》是由 ${meta.ownerEmail ? `<code>${escapeHtml(meta.ownerEmail)}</code>` : '创建者'} 维护的班级共享课程。为保证全班版本一致，订阅者不能直接覆盖原题库，但你可以：
      </p>
      <div class="space-y-2.5">
        <button type="button" id="btn-fork-and-edit" class="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold flex items-center justify-center gap-2">
          <i data-lucide="copy-plus" class="w-4 h-4"></i> 一键克隆整门课为「我的私有副本」并自由编辑
        </button>
        <button type="button" id="btn-copy-err-report" class="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2">
          <i data-lucide="clipboard-pen" class="w-4 h-4"></i> 复制本题纠错信息发给班长/创建者
        </button>
      </div>
    </div>
  `);
  document.getElementById('modal-close-x').addEventListener('click', closeModal);
  document.getElementById('btn-fork-and-edit').addEventListener('click', () => {
    const res = cloneSharedCourseToPrivate(q.courseId);
    closeModal();
    if (res) {
      showToast(`已创建私有副本《${res.course.name}》`, 'success');
      const newQid = res.idMap.get(q.id);
      const clonedQ = state.questions.find(x => x.id === newQid);
      render();
      if (clonedQ) openQuestionModal(clonedQ);
    }
  });
  document.getElementById('btn-copy-err-report').addEventListener('click', () => {
    copyText(`【题库纠错反馈】课程：《${course.name}》\n章节：${q.chapter || '未分章节'}\n题干：${q.stem}\n当前答案：${JSON.stringify(q.answer)}\n建议修改说明：`);
    closeModal();
  });
}

// 题目新增 / 就地纠错（已补齐只读校验、XSS 图片清洗与双课程 markBankDirty）
function openQuestionModal(existing) {
  if (existing && !isCourseOwner(existing.courseId)) {
    openSharedReadonlyModal(existing);
    return;
  }
  const ownedCourses = state.courses.filter(c => isCourseOwner(c.id));
  if (!ownedCourses.length) {
    showToast('你当前还没有自有可编辑课程，请先新建一门课程', 'error');
    openCourseModal(null);
    return;
  }

  const defaultCid = (state.bankSelectedCourse && isCourseOwner(state.bankSelectedCourse))
    ? state.bankSelectedCourse
    : ownedCourses[0].id;

  const q = existing || {
    id: null, courseId: defaultCid, chapter: '',
    type: 'single_choice', source: '', stem: '', options: ['', '', '', ''],
    answer: [0], keyPoints: [], tags: [], image: '', analysis: '', note: ''
  };
  let draftImg = sanitizeImageUrl(q.image || '');
  const answerStr = q.type === 'single_choice' || q.type === 'multi_choice'
    ? q.answer.map(i => String.fromCharCode(65 + i)).join('')
    : q.type === 'true_false' ? (q.answer[0] === 0 ? '正确' : '错误')
    : q.type === 'fill_blank' ? q.answer.map(arr => Array.isArray(arr) ? arr.join(' | ') : arr).join(' ; ')
    : (q.answer[0] || '');

  openModal(`
    <div class="p-6 overflow-y-auto space-y-3.5">
      <div class="flex items-center justify-between">
        <h3 class="font-bold text-slate-900 text-base">${existing ? '纠错 / 编辑题目' : '新增单题'}</h3>
        <button type="button" id="modal-close-x" class="text-slate-400 hover:text-slate-600"><i data-lucide="x" class="w-5 h-5"></i></button>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <select id="qm-course" class="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">${ownedCourses.map(c => `<option value="${c.id}" ${q.courseId === c.id ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}</select>
        <select id="qm-type" class="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white">${Object.entries(TYPE_META).map(([k, v]) => `<option value="${k}" ${q.type === k ? 'selected' : ''}>判题引擎：${v.label}</option>`).join('')}</select>
        <input type="text" id="qm-subtype" list="qm-subtype-list" value="${escapeHtml(q.subType || '')}" placeholder="细分题型（可选：如 论述题 / 图形分析题 / 思考题）" class="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
        <datalist id="qm-subtype-list">${((typeof SUBTYPE_SUGGESTIONS !== 'undefined') ? SUBTYPE_SUGGESTIONS : []).map(st => `<option value="${st}"></option>`).join('')}</datalist>
        <input type="text" id="qm-chapter" value="${escapeHtml(q.chapter)}" placeholder="章节名" class="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">题干（支持 $LaTeX$、代码块、填空占位 {{blank_1}}、直接 Ctrl+V 贴图）</label>
        <textarea id="qm-stem" rows="3" class="w-full p-2.5 rounded-xl border border-slate-200 text-sm">${escapeHtml(q.stem)}</textarea>
      </div>
      <div class="space-y-2">
        <div class="flex flex-wrap items-center gap-2 text-xs">
          <button type="button" id="qm-pick-img" class="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium flex items-center gap-1"><i data-lucide="image-plus" class="w-3.5 h-3.5"></i> 上传配图</button>
          <input type="file" id="qm-img-file" accept="image/*" class="hidden" />
          <span id="qm-img-status" class="text-slate-400">${draftImg ? '已附带安全配图 ✓' : '无配图（也可在题干框 Ctrl+V 贴图）'}</span>
          <button type="button" id="qm-clear-img" class="${draftImg ? '' : 'hidden'} text-rose-600 underline">移除配图</button>
        </div>
        <img id="qm-img-preview" src="${draftImg || ''}" alt="配图预览" class="${draftImg ? '' : 'hidden'} max-h-40 rounded-xl border border-slate-200 object-contain bg-slate-50 p-1" />
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">选项（每行一个，选择题必填）</label>
        <textarea id="qm-options" rows="4" class="w-full p-2.5 rounded-xl border border-slate-200 text-xs">${escapeHtml((q.options || []).join('\n'))}</textarea>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">答案（A / AC / 正确 / 填空用 ; 分隔多空、| 分隔等价答案）</label>
          <input type="text" id="qm-answer" value="${escapeHtml(answerStr)}" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
        </div>
        <div>
          <label class="block text-xs font-medium text-slate-600 mb-1">知识点标签（空格分隔，如 切片 易错）</label>
          <input type="text" id="qm-tags" value="${escapeHtml((q.tags || []).join(' '))}" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
        </div>
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">简答题采分点（可选，用 | 分隔）</label>
        <input type="text" id="qm-kp" value="${escapeHtml((q.keyPoints || []).join(' | '))}" class="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
      </div>
      <div>
        <label class="block text-xs font-medium text-slate-600 mb-1">完整解析</label>
        <textarea id="qm-analysis" rows="2" class="w-full p-2.5 rounded-xl border border-slate-200 text-xs">${escapeHtml(q.analysis)}</textarea>
      </div>
      <div class="flex justify-end gap-2 pt-2">
        <button type="button" id="modal-cancel" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-medium">取消</button>
        <button type="button" id="modal-save-q" class="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">保存题目</button>
      </div>
    </div>
  `);

  document.getElementById('modal-close-x').addEventListener('click', closeModal);
  document.getElementById('modal-cancel').addEventListener('click', closeModal);
  const imgFile = document.getElementById('qm-img-file');
  document.getElementById('qm-pick-img').addEventListener('click', () => imgFile.click());
  imgFile.addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      draftImg = sanitizeImageUrl(await compressImageFile(f));
      document.getElementById('qm-img-status').textContent = '配图已压缩就绪 ✓';
      const prevEl = document.getElementById('qm-img-preview');
      if (prevEl) { prevEl.src = draftImg; prevEl.classList.remove('hidden'); }
      document.getElementById('qm-clear-img')?.classList.remove('hidden');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
  document.getElementById('qm-stem').addEventListener('paste', async e => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const it of items) {
      if (it.type && it.type.startsWith('image/')) {
        e.preventDefault();
        try {
          draftImg = sanitizeImageUrl(await compressImageFile(it.getAsFile()));
          document.getElementById('qm-img-status').textContent = '已从剪贴板粘贴配图 ✓';
            const prevEl = document.getElementById('qm-img-preview');
            if (prevEl) { prevEl.src = draftImg; prevEl.classList.remove('hidden'); }
            document.getElementById('qm-clear-img')?.classList.remove('hidden');
        } catch (err) {}
      }
    }
  });
  const clrImg = document.getElementById('qm-clear-img');
  if (clrImg) clrImg.addEventListener('click', () => {
    draftImg = '';
    document.getElementById('qm-img-status').textContent = '已移除配图';
    const prevEl = document.getElementById('qm-img-preview');
    if (prevEl) {
      prevEl.removeAttribute('src');
      prevEl.classList.add('hidden');
    }
    clrImg.classList.add('hidden');
    if (imgFile) imgFile.value = '';
  });

  document.getElementById('modal-save-q').addEventListener('click', () => {
    const type = document.getElementById('qm-type').value;
    const stem = document.getElementById('qm-stem').value.trim();
    if (!stem) {
      showToast('题干不能为空', 'error');
      return;
    }
    let options = document.getElementById('qm-options').value.split('\n').map(s => s.trim()).filter(Boolean);
    const ansRaw = document.getElementById('qm-answer').value.trim();
    let answer = [];
    if (type === 'single_choice' || type === 'multi_choice') {
      answer = ansRaw.toUpperCase().replace(/[^A-F]/g, '').split('').map(c => c.charCodeAt(0) - 65);
      if (!options.length || !answer.length) {
        showToast('请填写选项和正确字母（如 A 或 AC）', 'error');
        return;
      }
    } else if (type === 'true_false') {
      options = ['正确', '错误'];
      answer = [/对|正确|T|true|√/i.test(ansRaw) ? 0 : 1];
    } else if (type === 'fill_blank') {
      options = [];
      answer = ansRaw.split(/[;；]/).map(g => g.split(/[|｜]/).map(s => s.trim()).filter(Boolean));
    } else {
      options = [];
      answer = [ansRaw];
    }

    const newCourseId = document.getElementById('qm-course').value;
    const payload = {
      id: existing ? existing.id : uid('q'),
      courseId: newCourseId,
      chapter: document.getElementById('qm-chapter').value.trim() || '未分章节',
      type,
      subType: (document.getElementById('qm-subtype')?.value || '').trim() || undefined,
      source: existing ? existing.source : '手动录入',
      stem,
      options,
      answer,
      tags: document.getElementById('qm-tags').value.split(/[\s,，#]+/).map(s => s.trim()).filter(Boolean),
      keyPoints: document.getElementById('qm-kp').value.split(/[|｜]/).map(s => s.trim()).filter(Boolean),
      image: sanitizeImageUrl(draftImg),
      analysis: document.getElementById('qm-analysis').value.trim(),
      note: existing ? existing.note : '',
      userEdited: true
    };

    if (existing) {
      if (existing.courseId && existing.courseId !== newCourseId) {
        markBankDirty(existing.courseId); // 跨课程移动题目时同步更新原课程
      }
      const idx = state.questions.findIndex(x => x.id === existing.id);
      if (idx >= 0) state.questions[idx] = payload;
    } else {
      state.questions.unshift(payload);
    }
    if (typeof StoreIndex !== 'undefined') StoreIndex.invalidate();
    markBankDirty(newCourseId);
    saveState();
    closeModal();
    showToast(existing ? '题目已更新并加入云同步队列' : '题目已添加并加入云同步队列', 'success');
    render();
  });
}

// AI 助教配置弹窗（支持多组自定义 API 方案、多协议、拉取模型与自定义请求头）
function openAiConfigModal(onSaved) {
  const cur = loadAiConfig();
  // 自动迁移老版本已填配置到本地配置库
  if (cur.baseUrl && cur.model && typeof saveAiCustomProfile === 'function') {
    const ensured = saveAiCustomProfile({
      id: cur.profileId || '',
      provider: cur.provider,
      apiFormat: cur.apiFormat,
      baseUrl: cur.baseUrl,
      model: cur.model,
      apiKey: cur.apiKey,
      customHeaders: cur.customHeaders
    });
    if (cur.profileId !== ensured.id) {
      cur.profileId = ensured.id;
      saveAiConfig(cur);
    }
  }

  let activeProfileId = cur.profileId || '';
  let pendingDeleteId = '';
  let editingProfileId = '';
  let viewMode = (typeof loadAiCustomProfiles === 'function' && loadAiCustomProfiles().length > 0) ? 'list' : 'edit';
  let draft = {
    name: '',
    provider: 'custom',
    apiFormat: 'openai',
    baseUrl: '',
    model: '',
    apiKey: '',
    customHeaders: ''
  };

  const fmtTag = (fmt) => {
    if (fmt === 'anthropic') return 'Claude';
    if (fmt === 'gemini') return 'Gemini';
    return 'OpenAI';
  };

  const shortHost = (url) => {
    try {
      return new URL(String(url || '').replace(/#$/, '')).hostname.replace(/^www\./i, '');
    } catch (_) {
      return String(url || '').slice(0, 24);
    }
  };

  const isAutoName = (pr) => {
    const n = String(pr.name || '').trim();
    if (!n) return true;
    const h = shortHost(pr.baseUrl);
    return n === pr.model || n === `${pr.model} · ${h}` || n === `${pr.model}·${h}`;
  };

  const chevronSvg = `<svg class="uq-ios-select-chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 8l3-3 3 3M7 12l3 3 3-3"/></svg>`;
  const checkSvg = `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.5L6.5 11.5L12.5 4.5"/></svg>`;

  const openEditorFor = (profileObj) => {
    pendingDeleteId = '';
    if (profileObj) {
      editingProfileId = profileObj.id;
      draft = {
        name: isAutoName(profileObj) ? '' : (profileObj.name || ''),
        provider: profileObj.provider || 'custom',
        apiFormat: profileObj.apiFormat || 'openai',
        baseUrl: profileObj.baseUrl || '',
        model: profileObj.model || '',
        apiKey: profileObj.apiKey || '',
        customHeaders: profileObj.customHeaders || ''
      };
    } else {
      editingProfileId = '';
      draft = {
        name: '',
        provider: 'custom',
        apiFormat: 'openai',
        baseUrl: '',
        model: '',
        apiKey: '',
        customHeaders: ''
      };
    }
    viewMode = 'edit';
    renderSheet();
  };

  const buildListHtml = (list) => `
    <div class="uq-ios-sheet" id="ai-config-sheet">
      <div class="uq-ios-header">
        <div></div>
        <div class="uq-ios-title">AI 助教</div>
        <button type="button" id="modal-close-x" class="uq-ios-close-btn" aria-label="关闭">
          <i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i>
        </button>
      </div>

      <div class="uq-ios-body">
        <div class="uq-ios-section-head">
          <span class="uq-ios-section-label">已保存的模型（${list.length}）</span>
          <button type="button" id="btn-ai-add-top" class="uq-ios-link-btn">
            <i data-lucide="plus" stroke-width="2.2" class="w-3.5 h-3.5"></i><span>添加</span>
          </button>
        </div>

        <div class="uq-ios-group">
          ${list.map(pr => {
            const isAct = activeProfileId === pr.id;
            const isDel = pendingDeleteId === pr.id;
            const host = shortHost(pr.baseUrl);
            const maskedKey = typeof maskAiKeyPreview === 'function' ? maskAiKeyPreview(pr.apiKey) : (pr.apiKey ? '已存密钥' : '无密钥');
            const customAlias = !isAutoName(pr);
            const primaryTitle = customAlias ? pr.name : (pr.model || pr.name);
            const subLine = customAlias
              ? `${pr.model} · ${host} · ${maskedKey}`
              : `${host} · ${maskedKey}`;
            return `
              <div class="uq-ios-row flex items-center gap-3">
                <button type="button" data-ai-profile-load="${escapeHtml(pr.id)}" class="flex-1 min-w-0 flex items-center gap-3 text-left">
                  <span class="uq-ios-check ${isAct ? 'active' : ''}">${isAct ? checkSvg : ''}</span>
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="text-[14.5px] font-semibold truncate">${escapeHtml(primaryTitle)}</span>
                      <span class="uq-ios-badge ${isAct ? 'active' : ''}">${fmtTag(pr.apiFormat)}</span>
                    </div>
                    <div class="text-[11.5px] text-slate-400 truncate mt-0.5 tabular-nums">${escapeHtml(subLine)}</div>
                  </div>
                </button>
                <div class="flex items-center gap-1 shrink-0">
                  ${isDel ? `
                    <button type="button" data-ai-profile-del-ok="${escapeHtml(pr.id)}" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold">删除</button>
                    <button type="button" data-ai-profile-del-cancel="${escapeHtml(pr.id)}" class="px-2 py-1 rounded-lg bg-slate-200/70 text-slate-600 text-[11px] font-medium">取消</button>
                  ` : `
                    <button type="button" data-ai-profile-edit="${escapeHtml(pr.id)}" title="编辑" class="p-1.5 rounded-lg text-slate-400 hover:text-indigo-500 transition">
                      <i data-lucide="pencil" stroke-width="1.8" class="w-3.5 h-3.5"></i>
                    </button>
                    <button type="button" data-ai-profile-del="${escapeHtml(pr.id)}" title="删除" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 transition">
                      <i data-lucide="trash-2" stroke-width="1.8" class="w-3.5 h-3.5"></i>
                    </button>
                  `}
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="uq-ios-group mt-3.5">
          <button type="button" id="btn-ai-new-blank" class="uq-ios-row w-full flex items-center justify-center gap-1.5 text-[14.5px] font-medium text-indigo-600 dark:text-indigo-400">
            <i data-lucide="plus-circle" stroke-width="1.9" class="w-4 h-4"></i>
            <span>添加新模型 / 中转站</span>
          </button>
        </div>

        <p class="uq-ios-footnote">配置与密钥仅存本机，点选即切换，仅手动删除。</p>
      </div>
    </div>
  `;

  const buildEditHtml = (hasList) => {
    const showAdvanced = Boolean(draft.name || draft.customHeaders);
    return `
      <div class="uq-ios-sheet" id="ai-config-sheet">
        <div class="uq-ios-header">
          ${hasList ? `
            <button type="button" id="btn-ai-back" class="uq-ios-back-btn">
              <i data-lucide="chevron-left" stroke-width="2.2" class="w-4 h-4 -ml-1"></i><span>返回</span>
            </button>
          ` : `<div></div>`}
          <div class="uq-ios-title">${editingProfileId ? '编辑模型' : '添加模型'}</div>
          <button type="button" id="modal-close-x" class="uq-ios-close-btn" aria-label="关闭">
            <i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i>
          </button>
        </div>

        <div class="uq-ios-body">
          <div class="uq-ios-section-head">
            <span class="uq-ios-section-label">接口与协议</span>
            <button type="button" id="btn-ai-clear" class="uq-ios-link-btn text-[12px]" title="仅清空当前表单，不删除已保存配置">重置表单</button>
          </div>
          <div class="uq-ios-group">
            <div class="uq-ios-row uq-ios-field-row">
              <label for="ai-provider-select" class="uq-ios-field-label">服务商</label>
              <div class="uq-ios-select-wrap">
                <select id="ai-provider-select" class="uq-ios-select">
                  ${Object.entries(AI_PRESETS).map(([k, v]) => `<option value="${k}" ${draft.provider === k ? 'selected' : ''}>${escapeHtml(v.label)}</option>`).join('')}
                </select>
                ${chevronSvg}
              </div>
            </div>
            <div class="uq-ios-row uq-ios-field-row">
              <label for="ai-format-select" class="uq-ios-field-label">协议格式</label>
              <div class="uq-ios-select-wrap">
                <select id="ai-format-select" class="uq-ios-select">
                  <option value="openai" ${(draft.apiFormat || 'openai') === 'openai' ? 'selected' : ''}>OpenAI 兼容</option>
                  <option value="anthropic" ${draft.apiFormat === 'anthropic' ? 'selected' : ''}>Anthropic Claude</option>
                  <option value="gemini" ${draft.apiFormat === 'gemini' ? 'selected' : ''}>Google Gemini</option>
                </select>
                ${chevronSvg}
              </div>
            </div>
          </div>

          <div class="uq-ios-section-head mt-4">
            <span class="uq-ios-section-label">连接信息</span>
            <span class="text-[11px] text-slate-400">地址末尾加 # 可锁定完整路径</span>
          </div>
          <div class="uq-ios-group">
            <div class="uq-ios-row">
              <label for="ai-base-url" class="block text-[12px] text-slate-400">接口地址 (Base URL)</label>
              <input type="text" id="ai-base-url" value="${escapeHtml(draft.baseUrl)}" placeholder="https://你的域名/v1" autocomplete="off" spellcheck="false" class="uq-ios-input uq-ios-input-mono" />
            </div>
            <div class="uq-ios-row">
              <div class="flex items-center justify-between gap-2">
                <label for="ai-model" class="text-[12px] text-slate-400">模型名称 (Model)</label>
                <button type="button" id="btn-ai-fetch-models" class="uq-ios-link-btn text-[12px]">
                  <i data-lucide="refresh-cw" stroke-width="2" class="w-3 h-3"></i><span>拉取模型</span>
                </button>
              </div>
              <input type="text" id="ai-model" value="${escapeHtml(draft.model)}" placeholder="如 claude-sonnet-4 / deepseek-chat" autocomplete="off" spellcheck="false" class="uq-ios-input uq-ios-input-mono" />
              <div id="ai-models-picker" class="hidden mt-2.5 pt-2 border-t border-slate-200/60 dark:border-white/10 max-h-28 overflow-y-auto flex flex-wrap gap-1.5"></div>
            </div>
            <div class="uq-ios-row">
              <div class="flex items-center justify-between gap-2">
                <label for="ai-api-key" class="text-[12px] text-slate-400">API Key</label>
                <button type="button" id="btn-ai-toggle-key" title="显示或隐藏密钥" class="text-slate-400 hover:text-indigo-500 p-0.5">
                  <i data-lucide="eye" stroke-width="1.9" class="w-4 h-4"></i>
                </button>
              </div>
              <input type="password" id="ai-api-key" value="${escapeHtml(draft.apiKey)}" placeholder="sk-...（本地 Ollama 可留空）" autocomplete="off" spellcheck="false" class="uq-ios-input uq-ios-input-mono" />
            </div>
          </div>

          <div class="uq-ios-group mt-3.5">
            <details ${showAdvanced ? 'open' : ''}>
              <summary class="uq-ios-row cursor-pointer list-none flex items-center justify-between text-[13.5px] font-medium select-none">
                <span>备注名与自定义请求头（可选）</span>
                <i data-lucide="chevron-down" stroke-width="2" class="w-4 h-4 text-slate-400"></i>
              </summary>
              <div class="uq-ios-row">
                <label for="ai-profile-name" class="block text-[12px] text-slate-400">自定义备注名（留空自动显示模型名）</label>
                <input type="text" id="ai-profile-name" value="${escapeHtml(draft.name)}" placeholder="如：主力 Claude / 备用 DeepSeek" class="uq-ios-input" />
              </div>
              <div class="uq-ios-row">
                <label for="ai-custom-headers" class="block text-[12px] text-slate-400">自定义请求头 JSON</label>
                <textarea id="ai-custom-headers" rows="2" placeholder='{"HTTP-Referer":"https://quiz.656206.xyz"}' class="uq-ios-input uq-ios-input-mono resize-none">${escapeHtml(draft.customHeaders || '')}</textarea>
              </div>
            </details>
          </div>

          <div id="ai-test-msg" class="hidden mt-3 px-3.5 py-2.5 rounded-xl text-[12.5px] font-medium"></div>
          <p class="uq-ios-footnote">保存后自动留存本机，不会覆盖其他已保存模型。</p>
        </div>

        <div class="uq-ios-footer">
          <button type="button" id="btn-ai-test" class="uq-ios-btn-secondary">测试连接</button>
          <button type="button" id="btn-ai-save" class="uq-ios-btn-primary">保存并启用</button>
        </div>
      </div>
    `;
  };

  const collectForm = () => ({
    name: (document.getElementById('ai-profile-name')?.value || '').trim(),
    provider: document.getElementById('ai-provider-select').value,
    apiFormat: document.getElementById('ai-format-select').value,
    baseUrl: document.getElementById('ai-base-url').value,
    model: document.getElementById('ai-model').value,
    apiKey: document.getElementById('ai-api-key').value,
    customHeaders: document.getElementById('ai-custom-headers')?.value || '',
    profileId: editingProfileId
  });

  const bindListEvents = () => {
    document.getElementById('modal-close-x')?.addEventListener('click', closeModal);
    document.getElementById('btn-ai-add-top')?.addEventListener('click', () => openEditorFor(null));
    document.getElementById('btn-ai-new-blank')?.addEventListener('click', () => openEditorFor(null));

    const rootEl = document.getElementById('ai-config-sheet');
    if (!rootEl) return;

    rootEl.querySelectorAll('[data-ai-profile-load]').forEach(btn => {
      btn.addEventListener('click', () => {
        const list = loadAiCustomProfiles();
        const found = list.find(x => x.id === btn.dataset.aiProfileLoad);
        if (!found) return;
        activeProfileId = found.id;
        pendingDeleteId = '';
        saveAiConfig({ ...found, profileId: found.id });
        renderSheet();
        showToast(`已切换至「${isAutoName(found) ? found.model : found.name}」`, 'success');
      });
    });

    rootEl.querySelectorAll('[data-ai-profile-edit]').forEach(btn => {
      btn.addEventListener('click', () => {
        const list = loadAiCustomProfiles();
        const found = list.find(x => x.id === btn.dataset.aiProfileEdit);
        if (found) openEditorFor(found);
      });
    });

    rootEl.querySelectorAll('[data-ai-profile-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        pendingDeleteId = btn.dataset.aiProfileDel;
        renderSheet();
      });
    });

    rootEl.querySelectorAll('[data-ai-profile-del-cancel]').forEach(btn => {
      btn.addEventListener('click', () => {
        pendingDeleteId = '';
        renderSheet();
      });
    });

    rootEl.querySelectorAll('[data-ai-profile-del-ok]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.aiProfileDelOk;
        const next = deleteAiCustomProfile(id);
        pendingDeleteId = '';
        if (activeProfileId === id) {
          activeProfileId = '';
          if (next.length) {
            const first = next[0];
            activeProfileId = first.id;
            saveAiConfig({ ...first, profileId: first.id });
          } else {
            clearAiConfig();
          }
        }
        if (!next.length) {
          openEditorFor(null);
        } else {
          renderSheet();
        }
        showToast('已删除该配置', 'info');
      });
    });
  };

  const bindEditEvents = () => {
    document.getElementById('modal-close-x')?.addEventListener('click', closeModal);
    document.getElementById('btn-ai-back')?.addEventListener('click', () => {
      viewMode = 'list';
      pendingDeleteId = '';
      renderSheet();
    });

    document.getElementById('ai-provider-select')?.addEventListener('change', e => {
      const key = e.target.value;
      const p = AI_PRESETS[key];
      if (!p) return;
      document.getElementById('ai-format-select').value = p.apiFormat || 'openai';
      if (key === 'custom') {
        const curUrl = document.getElementById('ai-base-url').value.trim();
        const isPresetUrl = Object.values(AI_PRESETS).some(x => x.baseUrl && x.baseUrl === curUrl);
        if (isPresetUrl) {
          document.getElementById('ai-base-url').value = '';
          document.getElementById('ai-model').value = '';
        }
      } else {
        document.getElementById('ai-base-url').value = p.baseUrl;
        document.getElementById('ai-model').value = p.model;
      }
    });

    document.getElementById('btn-ai-clear')?.addEventListener('click', () => {
      editingProfileId = '';
      document.getElementById('ai-provider-select').value = 'custom';
      document.getElementById('ai-format-select').value = 'openai';
      document.getElementById('ai-base-url').value = '';
      document.getElementById('ai-model').value = '';
      document.getElementById('ai-api-key').value = '';
      if (document.getElementById('ai-profile-name')) document.getElementById('ai-profile-name').value = '';
      if (document.getElementById('ai-custom-headers')) document.getElementById('ai-custom-headers').value = '';
      showToast('已重置表单（已保存配置不受影响）', 'info');
    });

    document.getElementById('btn-ai-toggle-key')?.addEventListener('click', () => {
      const inp = document.getElementById('ai-api-key');
      const btn = document.getElementById('btn-ai-toggle-key');
      if (!inp || !btn) return;
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      btn.innerHTML = `<i data-lucide="${show ? 'eye-off' : 'eye'}" stroke-width="1.9" class="w-4 h-4"></i>`;
      if (window.lucide) lucide.createIcons({ nodes: [btn] });
    });

    document.getElementById('btn-ai-fetch-models')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-ai-fetch-models');
      const picker = document.getElementById('ai-models-picker');
      const msgEl = document.getElementById('ai-test-msg');
      btn.disabled = true;
      btn.innerHTML = '<span>拉取中...</span>';
      try {
        const models = await fetchAiModels(collectForm());
        picker.innerHTML = models.slice(0, 60).map(m => `
          <button type="button" data-pick-model="${escapeHtml(m)}" class="px-2 py-1 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-indigo-500 hover:text-white font-mono text-[11px] transition">${escapeHtml(m)}</button>
        `).join('');
        picker.classList.remove('hidden');
        picker.querySelectorAll('[data-pick-model]').forEach(b => {
          b.addEventListener('click', () => {
            document.getElementById('ai-model').value = b.dataset.pickModel;
            picker.classList.add('hidden');
          });
        });
        msgEl.className = 'mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-[12.5px] font-medium';
        msgEl.textContent = `已拉取 ${models.length} 个模型，点选即可填入`;
        msgEl.classList.remove('hidden');
      } catch (e) {
        msgEl.className = 'mt-3 px-3.5 py-2.5 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-[12.5px] font-medium';
        msgEl.textContent = '拉取模型失败：' + e.message;
        msgEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.innerHTML = '<i data-lucide="refresh-cw" stroke-width="2" class="w-3 h-3"></i><span>拉取模型</span>';
        if (window.lucide) lucide.createIcons({ nodes: [btn] });
      }
    });

    document.getElementById('btn-ai-test')?.addEventListener('click', async () => {
      const msgEl = document.getElementById('ai-test-msg');
      const btn = document.getElementById('btn-ai-test');
      const prevCfg = loadAiConfig();
      try {
        const form = collectForm();
        if (form.customHeaders) parseCustomHeaders(form.customHeaders);
        saveAiConfig(form);
      } catch (e) {
        msgEl.className = 'mt-3 px-3.5 py-2.5 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-[12.5px] font-medium';
        msgEl.textContent = e.message;
        msgEl.classList.remove('hidden');
        return;
      }
      btn.disabled = true;
      btn.textContent = '测试中...';
      msgEl.classList.add('hidden');
      try {
        const reply = await callAiChat([{ role: 'user', content: '请只回复 OK 两个字母' }], 0);
        msgEl.className = 'mt-3 px-3.5 py-2.5 rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 text-[12.5px] font-medium';
        msgEl.textContent = '连接成功：' + reply.slice(0, 40);
        msgEl.classList.remove('hidden');
      } catch (e) {
        saveAiConfig(prevCfg);
        msgEl.className = 'mt-3 px-3.5 py-2.5 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-[12.5px] font-medium';
        msgEl.textContent = '连接失败：' + e.message;
        msgEl.classList.remove('hidden');
      } finally {
        btn.disabled = false;
        btn.textContent = '测试连接';
      }
    });

    document.getElementById('btn-ai-save')?.addEventListener('click', () => {
      const form = collectForm();
      if (!form.baseUrl.trim() || !form.model.trim()) {
        showToast('请填写完整的接口地址和模型名称', 'error');
        return;
      }
      try {
        if (form.customHeaders) parseCustomHeaders(form.customHeaders);
      } catch (e) {
        showToast(e.message, 'error');
        return;
      }
      if (!form.apiKey.trim() && !isLocalAiUrl(form.baseUrl) && !form.customHeaders.trim()) {
        showToast('请填写有效的 API Key（本地 Ollama 可留空）', 'error');
        return;
      }
      const savedProfile = saveAiCustomProfile({ ...form, id: editingProfileId });
      activeProfileId = savedProfile.id;
      saveAiConfig({ ...form, profileId: savedProfile.id });
      closeModal();
      showToast(`已保存并启用「${isAutoName(savedProfile) ? savedProfile.model : savedProfile.name}」✓`, 'success');
      render();
      if (typeof onSaved === 'function') onSaved();
    });
  };

  const renderSheet = () => {
    const list = typeof loadAiCustomProfiles === 'function' ? loadAiCustomProfiles() : [];
    const html = (viewMode === 'list' && list.length > 0)
      ? buildListHtml(list)
      : buildEditHtml(list.length > 0);
    const panel = document.getElementById('modal-panel');
    const root = document.getElementById('modal-root');
    if (root && !root.classList.contains('hidden') && panel && panel.querySelector('#ai-config-sheet')) {
      panel.innerHTML = html;
      if (typeof renderIconsFast === 'function') renderIconsFast(panel);
      else if (window.lucide) window.lucide.createIcons({ nodes: [panel] });
    } else {
      openModal(html);
    }
    if (viewMode === 'list' && list.length > 0) bindListEvents();
    else bindEditEvents();
  };

  renderSheet();
}

function getLocalAccounts() {
  try { return JSON.parse(kvGet(LOCAL_ACCOUNTS_KEY) || '{}'); } catch (e) { return {}; }
}
function saveLocalAccounts(obj) {
  kvSet(LOCAL_ACCOUNTS_KEY, obj);
}

// 登录、注册与云端配置弹窗
function openAuthModal(defaultTab = 'login') {
  const isLoggedIn = Boolean(state.auth && state.auth.email);
  let tab = isLoggedIn && defaultTab === 'login' ? 'profile' : defaultTab;

  const renderAuthContent = () => {
    const cloudReady = hasCloudConfig();
    const sqlSnippet = `-- =====================================================================
-- Axiom 云端三表架构升级脚本（个人私有库 + 班级/分享码共享库 + 独立进度）
-- 使用方法：打开 Supabase 后台 -> SQL Editor -> New query -> 全选粘贴 -> Run
-- =====================================================================

create table if not exists public.course_banks (
  id text primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  owner_email text,
  course_meta jsonb not null default '{}'::jsonb,
  questions jsonb not null default '[]'::jsonb,
  visibility text not null default 'private' check (visibility in ('private', 'code', 'public')),
  share_code text,
  class_code text,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists idx_course_banks_owner on public.course_banks(owner_id);
create index if not exists idx_course_banks_share_code on public.course_banks(upper(share_code));
create index if not exists idx_course_banks_class_code on public.course_banks(upper(class_code));

create table if not exists public.user_subscriptions (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  bank_id text not null references public.course_banks(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (user_id, bank_id)
);

create index if not exists idx_user_subscriptions_user on public.user_subscriptions(user_id);

create table if not exists public.user_study_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.course_banks enable row level security;
alter table public.user_subscriptions enable row level security;
alter table public.user_study_progress enable row level security;

drop policy if exists "banks_select_own_or_subscribed" on public.course_banks;
create policy "banks_select_own_or_subscribed"
on public.course_banks for select
using (
  auth.uid() = owner_id
  or visibility = 'public'
  or (
    visibility = 'code'
    and exists (
      select 1 from public.user_subscriptions s
      where s.bank_id = course_banks.id and s.user_id = auth.uid()
    )
  )
);

drop policy if exists "banks_insert_own" on public.course_banks;
create policy "banks_insert_own" on public.course_banks for insert with check (auth.uid() = owner_id);

drop policy if exists "banks_update_own" on public.course_banks;
create policy "banks_update_own" on public.course_banks for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "banks_delete_own" on public.course_banks;
create policy "banks_delete_own" on public.course_banks for delete using (auth.uid() = owner_id);

drop policy if exists "subs_all_own" on public.user_subscriptions;
create policy "subs_all_own" on public.user_subscriptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "progress_all_own" on public.user_study_progress;
create policy "progress_all_own" on public.user_study_progress for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create or replace function public.subscribe_by_code(p_code text)
returns table (bank_id text, course_name text, question_count integer, version integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception '请先登录云端账号'; end if;
  if length(v_code) < 3 then raise exception '请输入有效的分享码或班级码'; end if;
  insert into public.user_subscriptions (user_id, bank_id)
  select v_uid, cb.id from public.course_banks cb
  where cb.visibility in ('code', 'public')
    and (upper(coalesce(cb.share_code, '')) = v_code or upper(coalesce(cb.class_code, '')) = v_code)
    and cb.owner_id <> v_uid
  on conflict do nothing;

  return query
  select
    cb.id::text,
    coalesce(cb.course_meta->>'name', cb.id::text)::text,
    (case when jsonb_typeof(cb.questions) = 'array' then jsonb_array_length(cb.questions) else 0 end)::integer,
    coalesce(cb.version, 1)::integer
  from public.course_banks cb
  where cb.visibility in ('code', 'public')
    and (upper(coalesce(cb.share_code, '')) = v_code or upper(coalesce(cb.class_code, '')) = v_code);
end;
$$;

grant execute on function public.subscribe_by_code(text) to authenticated;`;

    const adminMode = isLoggedIn && isAdminUser();
    if (tab === 'cloud' && !isLoggedIn) {
      tab = 'login';
    }
    const tabsHtml = isLoggedIn
      ? `<div class="uq-ios-seg">
           <button type="button" data-auth-tab="profile" class="uq-ios-seg-btn ${tab === 'profile' ? 'active' : ''}">当前账号</button>
           <button type="button" data-auth-tab="cloud" class="uq-ios-seg-btn ${tab === 'cloud' ? 'active' : ''}">${adminMode ? '管理与监控' : '云端配置'}</button>
         </div>`
      : `<div class="uq-ios-seg">
           <button type="button" data-auth-tab="login" class="uq-ios-seg-btn ${tab === 'login' ? 'active' : ''}">邮箱登录</button>
           <button type="button" data-auth-tab="register" class="uq-ios-seg-btn ${tab === 'register' ? 'active' : ''}">注册账号</button>
         </div>`;

    let body = '';
    if (tab === 'profile' && isLoggedIn) {
      const pendingSyncCnt = dirtyBankIds.size + deletedBankIds.size;
      const dispName = (state.prefs && state.prefs.displayName) ? String(state.prefs.displayName).trim() : '';
      const avatarChar = (dispName || state.auth.email || 'U').slice(0, 1).toUpperCase();
      const aiCur = typeof loadAiConfig === 'function' ? loadAiConfig() : { model: '' };
      const aiSummary = (aiCur && aiCur.model) ? aiCur.model : '未配置';
      const syncLabel = state.auth.mode === 'cloud'
        ? (state.lastSyncError ? '同步异常' : (pendingSyncCnt ? `待同步 ${pendingSyncCnt} 项` : '已同步'))
        : '本机模式';
      const syncDotColor = state.auth.mode === 'cloud'
        ? (state.lastSyncError ? '#f43f5e' : (pendingSyncCnt ? '#f59e0b' : '#10b981'))
        : '#94a3b8';

      body = `
        <!-- 1. 苹果 ID 风格顶部个人名片卡 -->
        <div class="uq-ios-group">
          <div class="uq-ios-row flex items-center gap-3.5 py-3.5">
            <div style="width:44px;height:44px;min-width:44px;" class="rounded-full bg-indigo-600 text-white font-semibold text-base flex items-center justify-center shrink-0 shadow-sm">
              ${escapeHtml(avatarChar)}
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-[16px] font-semibold truncate">${escapeHtml(dispName || '未设置昵称')}</div>
              <div class="text-[12.5px] text-slate-400 truncate mt-0.5">${escapeHtml(state.auth.email)}</div>
            </div>
            <div class="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
              <span style="width:7px;height:7px;border-radius:9999px;background:${syncDotColor};display:inline-block;flex-shrink:0;"></span>
              <span>${syncLabel}</span>
            </div>
          </div>
          ${state.lastSyncError ? `
            <div class="uq-ios-row text-[12px] text-rose-500 break-all">最近同步报错：${escapeHtml(state.lastSyncError)}</div>
          ` : ''}
        </div>

        <!-- 2. 常用功能分组 -->
        <div class="uq-ios-group">
          <button type="button" id="btn-open-ai-cfg" class="uq-ios-row w-full flex items-center justify-between gap-3 text-left">
            <div class="flex items-center gap-2.5 min-w-0">
              <i data-lucide="sparkles" class="w-4 h-4 text-indigo-500 shrink-0"></i>
              <span class="text-[14.5px] font-medium">AI 助教配置</span>
            </div>
            <div class="flex items-center gap-1 min-w-0">
              <span class="text-[13px] text-slate-400 truncate max-w-[140px]">${escapeHtml(aiSummary)}</span>
              <i data-lucide="chevron-right" class="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0"></i>
            </div>
          </button>
          ${state.auth.mode === 'cloud' ? `
            <button type="button" id="btn-sync-now" class="uq-ios-row w-full flex items-center justify-between gap-3 text-left">
              <div class="flex items-center gap-2.5">
                <i data-lucide="refresh-cw" class="w-4 h-4 text-emerald-500 shrink-0"></i>
                <span class="text-[14.5px] font-medium">立即同步云端</span>
              </div>
              <i data-lucide="chevron-right" class="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0"></i>
            </button>
          ` : ''}
        </div>

        <!-- 3. 账号与安全（低频设置默认折叠，点开再输入） -->
        <div class="uq-ios-group">
          <details>
            <summary class="uq-ios-row cursor-pointer list-none flex items-center justify-between gap-3 select-none">
              <div class="flex items-center gap-2.5">
                <i data-lucide="user-pen" class="w-4 h-4 text-slate-400 shrink-0"></i>
                <span class="text-[14.5px] font-medium">修改显示昵称</span>
              </div>
              <div class="flex items-center gap-1">
                <span class="text-[13px] text-slate-400">${escapeHtml(dispName || '未设置')}</span>
                <i data-lucide="chevron-down" class="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0"></i>
              </div>
            </summary>
            <div class="uq-ios-row flex items-center gap-2">
              <input type="text" id="profile-display-name" maxlength="12" value="${escapeHtml(dispName)}" placeholder="输入姓名或昵称" class="uq-ios-input flex-1" />
              <button type="button" id="btn-save-display-name" class="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[12.5px] font-semibold shrink-0">保存</button>
            </div>
          </details>

          <details class="uq-ios-row !p-0">
            <summary class="px-[14px] py-[12px] cursor-pointer list-none flex items-center justify-between gap-3 select-none">
              <div class="flex items-center gap-2.5">
                <i data-lucide="key-round" class="w-4 h-4 text-slate-400 shrink-0"></i>
                <span class="text-[14.5px] font-medium">修改登录密码</span>
              </div>
              <i data-lucide="chevron-down" class="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0"></i>
            </summary>
            <div class="px-[14px] pb-[12px] pt-1 flex items-center gap-2">
              <input type="password" id="new-pw-input" placeholder="输入新密码（至少 6 位）" class="uq-ios-input flex-1" />
              <button type="button" id="btn-change-pw" class="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-[12.5px] font-semibold shrink-0">更新</button>
            </div>
          </details>

          <details class="uq-ios-row !p-0">
            <summary class="px-[14px] py-[12px] cursor-pointer list-none flex items-center justify-between gap-3 select-none">
              <div class="flex items-center gap-2.5">
                <i data-lucide="smartphone" class="w-4 h-4 text-slate-400 shrink-0"></i>
                <span class="text-[14.5px] font-medium">添加到手机桌面</span>
              </div>
              <i data-lucide="chevron-down" class="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0"></i>
            </summary>
            <div class="px-[14px] pb-[12px] pt-1 text-[12px] text-slate-500 dark:text-slate-400 leading-relaxed space-y-1.5">
              <div><strong>iPhone / iPad：</strong>Safari「分享 → 添加到主屏幕」或安装 <a href="./UniQuiz.mobileconfig" class="text-indigo-600 dark:text-indigo-400 font-semibold underline">桌面描述文件</a>。</div>
              <div><strong>安卓手机：</strong>直接安装独立版 APK，或在浏览器菜单选择「添加到主屏幕」。</div>
            </div>
          </details>
        </div>

        <!-- 4. 独立底部危险操作卡 -->
        <div class="space-y-2">
          <div class="uq-ios-group">
            <button type="button" id="btn-logout" class="uq-ios-row w-full text-center text-[15px] font-medium text-rose-600 dark:text-rose-400">
              退出登录
            </button>
          </div>
          ${hasAiConfig() ? `
            <label class="flex items-center justify-center gap-1.5 text-[11.5px] text-slate-400 cursor-pointer select-none pt-0.5">
              <input type="checkbox" id="chk-clear-ai-on-logout" class="rounded text-rose-600" />
              <span>退出时同时清除本机保存的 AI 密钥</span>
            </label>
          ` : ''}
        </div>
      `;
    } else if (tab === 'login' || tab === 'register') {
      const isReg = tab === 'register';
      const savedAccEmails = Object.keys(getLocalAccounts());
      const quickAccHtml = (!cloudReady && !isReg && savedAccEmails.length)
        ? `<div class="flex flex-wrap gap-1.5">${savedAccEmails.map(em => `<button type="button" data-pick-email="${escapeHtml(em)}" class="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-200">${escapeHtml(em)}</button>`).join('')}</div>`
        : '';
      body = `
        ${quickAccHtml}
        <div class="uq-ios-group">
          <div class="uq-ios-row">
            <label for="auth-email" class="block text-[12px] text-slate-400">邮箱地址</label>
            <input type="email" id="auth-email" placeholder="name@example.com" autocomplete="email" class="uq-ios-input" />
          </div>
          <div class="uq-ios-row">
            <label for="auth-password" class="block text-[12px] text-slate-400">密码（至少 6 位）</label>
            <input type="password" id="auth-password" placeholder="输入密码" autocomplete="${isReg ? 'new-password' : 'current-password'}" class="uq-ios-input" />
          </div>
        </div>
        <div id="auth-error-msg" class="hidden px-3 py-2 rounded-xl bg-rose-500/12 text-rose-600 dark:text-rose-400 text-[12.5px] font-medium"></div>
        <button type="button" id="btn-auth-submit" class="uq-ios-btn-primary w-full">${isReg ? '注册并登录' : '登录账号'}</button>
        <p class="uq-ios-footnote">${cloudReady ? '题库与刷题进度将在多设备间自动云端同步。' : '当前为本机独立账号模式，数据保存在本机。'}</p>
      `;
    } else if (isLoggedIn) {
      const ownCourses = state.courses.filter(c => isCourseOwner(c.id));
      const sharedOwn = ownCourses.filter(c => {
        const meta = state.bankMetaMap && state.bankMetaMap[c.id];
        return meta && meta.visibility === 'code';
      });
      const pendingCnt = dirtyBankIds.size + deletedBankIds.size;
      const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false;
      const isUsingBuiltInDefault = state.cloudConfig.url === DEFAULT_SUPABASE_URL && state.cloudConfig.anonKey === DEFAULT_SUPABASE_ANON_KEY;
      // 非管理员如果当前使用的是内置默认云端，不向输入框回显默认密钥，彻底防止默认密钥泄露
      const displayUrl = (adminMode || !isUsingBuiltInDefault) ? (state.cloudConfig.url || '') : '';
      const displayKey = (adminMode || !isUsingBuiltInDefault) ? (state.cloudConfig.anonKey || '') : '';

      const adminMonitorHtml = adminMode ? `
          <!-- 管理员概览（苹果 3 列指标卡） -->
          <div>
            <div class="uq-ios-section-head">
              <span class="uq-ios-section-label">管理员监控</span>
              <span class="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-slate-500 dark:text-slate-400">
                <span style="width:7px;height:7px;border-radius:9999px;background:${isOnline ? '#10b981' : '#f59e0b'};display:inline-block;"></span>
                <span>${isOnline ? '云端在线' : '离线模式'}</span>
              </span>
            </div>
            <div class="uq-ios-group">
              <div class="uq-ios-row">
                <div class="uq-stat-grid">
                  <div class="uq-stat-cell">
                    <span class="uq-stat-label">自有课程</span>
                    <div class="uq-stat-val">${ownCourses.length}</div>
                  </div>
                  <div class="uq-stat-cell">
                    <span class="uq-stat-label">共享中</span>
                    <div class="uq-stat-val text-indigo-600 dark:text-indigo-400">${sharedOwn.length}</div>
                  </div>
                  <div class="uq-stat-cell">
                    <span class="uq-stat-label">待同步</span>
                    <div class="uq-stat-val ${pendingCnt ? 'text-amber-500' : 'text-emerald-600 dark:text-emerald-400'}">${pendingCnt}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          ${sharedOwn.length ? `
            <div>
              <div class="uq-ios-section-head">
                <span class="uq-ios-section-label">已共享题库（点选复制分享码）</span>
              </div>
              <div class="uq-ios-group">
                ${sharedOwn.map(c => {
                  const meta = state.bankMetaMap[c.id] || {};
                  const code = meta.shareCode || meta.classCode || '';
                  return `
                    <button type="button" data-admin-copy-code="${escapeHtml(code)}" class="uq-ios-row w-full flex items-center justify-between gap-3 text-left">
                      <span class="text-[14px] font-medium truncate">${escapeHtml(c.name)}</span>
                      <span class="inline-flex items-center gap-1.5 shrink-0 font-mono text-[12.5px] font-semibold text-indigo-600 dark:text-indigo-400">
                        <span>${escapeHtml(code)}</span>
                        <i data-lucide="copy" class="w-3.5 h-3.5 text-slate-400"></i>
                      </span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : ''}

          <div>
            <div class="uq-ios-section-head">
              <span class="uq-ios-section-label">云端维护</span>
            </div>
            <div class="uq-ios-group">
              <button type="button" id="btn-admin-force-push" class="uq-ios-row w-full flex items-center justify-between gap-3 text-left">
                <span class="text-[14px] font-medium text-indigo-600 dark:text-indigo-400">强制全量推送到云端</span>
                <i data-lucide="upload-cloud" class="w-4 h-4 text-indigo-500 shrink-0"></i>
              </button>
              <button type="button" id="btn-admin-pull-now" class="uq-ios-row w-full flex items-center justify-between gap-3 text-left">
                <span class="text-[14px] font-medium">立即拉取云端最新数据</span>
                <i data-lucide="download-cloud" class="w-4 h-4 text-slate-400 shrink-0"></i>
              </button>
              <button type="button" id="btn-copy-sql" class="uq-ios-row w-full flex items-center justify-between gap-3 text-left">
                <span class="text-[14px] font-medium">复制云端建表 SQL</span>
                <i data-lucide="code-2" class="w-4 h-4 text-slate-400 shrink-0"></i>
              </button>
            </div>
          </div>
      ` : '';

      body = `
        <div class="space-y-4">
          ${adminMonitorHtml}

          <!-- 受保护的云端接口配置 -->
          <div>
            <div class="uq-ios-section-head">
              <span class="uq-ios-section-label">${adminMode ? '云端接口配置（默认锁定）' : '个人云端配置'}</span>
              <button type="button" id="btn-toggle-cloud-unlock" class="uq-ios-link-btn text-[12.5px]">解锁修改</button>
            </div>
            <div class="uq-ios-group">
              <div class="uq-ios-row">
                <div class="flex items-center justify-between gap-2">
                  <label for="cloud-url" class="text-[12px] text-slate-400">Project URL</label>
                  <button type="button" id="btn-eye-cloud-url" title="显示 / 隐藏" class="hidden text-slate-400 hover:text-indigo-500 p-0.5"><i data-lucide="eye" class="w-4 h-4"></i></button>
                </div>
                <input type="password" id="cloud-url" value="${escapeHtml(displayUrl)}" readonly placeholder="${(!adminMode && isUsingBuiltInDefault) ? '已使用默认云端（可解锁替换）' : 'https://xxxxxxxx.supabase.co'}" class="uq-ios-input uq-ios-input-mono opacity-80" />
              </div>
              <div class="uq-ios-row">
                <div class="flex items-center justify-between gap-2">
                  <label for="cloud-key" class="text-[12px] text-slate-400">Anon Public Key</label>
                  <button type="button" id="btn-eye-cloud-key" title="显示 / 隐藏" class="hidden text-slate-400 hover:text-indigo-500 p-0.5"><i data-lucide="eye" class="w-4 h-4"></i></button>
                </div>
                <input type="password" id="cloud-key" value="${escapeHtml(displayKey)}" readonly placeholder="${(!adminMode && isUsingBuiltInDefault) ? '已隐藏保护（可解锁替换）' : 'sb_publishable_...'}" class="uq-ios-input uq-ios-input-mono opacity-80" />
              </div>
            </div>

            <div id="admin-cloud-actions" class="hidden flex-wrap items-center justify-between gap-2 pt-3">
              ${adminMode
                ? `<button type="button" id="btn-copy-cfg-link" class="uq-ios-link-btn text-[12.5px]">复制新设备配置链接</button>`
                : `<button type="button" id="btn-copy-sql" class="uq-ios-link-btn text-[12.5px]">复制建表 SQL</button>`}
              <div class="flex items-center gap-2">
                <button type="button" id="btn-clear-cloud" class="uq-ios-btn-secondary !h-9 !px-3 !text-[12.5px]">恢复默认</button>
                <button type="button" id="btn-save-cloud" class="uq-ios-btn-primary !h-9 !px-4 !text-[12.5px]">保存配置</button>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    openModal(`
      <div class="uq-ios-sheet">
        <div class="uq-ios-header">
          <div></div>
          <div class="uq-ios-title">${isLoggedIn ? '账号与同步' : (tab === 'register' ? '注册账号' : '登录 Axiom')}</div>
          <button type="button" id="modal-close-x" class="uq-ios-close-btn" aria-label="关闭">
            <i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i>
          </button>
        </div>
        <div class="uq-ios-body space-y-4">
          ${tabsHtml}
          ${body}
        </div>
      </div>
    `);
    document.getElementById('modal-close-x').addEventListener('click', closeModal);
    document.querySelectorAll('[data-auth-tab]').forEach(b => b.addEventListener('click', () => { tab = b.dataset.authTab; renderAuthContent(); }));

    document.getElementById('btn-save-display-name')?.addEventListener('click', () => {
      const val = (document.getElementById('profile-display-name')?.value || '').trim().slice(0, 12);
      state.prefs.displayName = val;
      if (typeof touchPrefs === 'function') touchPrefs();
      saveState();
      if (typeof updateAccountBadge === 'function') updateAccountBadge();
      showToast(val ? `右上角已更新为「${val}」` : '已恢复默认显示', 'success');
    });
    document.getElementById('btn-enter-admin-panel')?.addEventListener('click', () => {
      tab = 'cloud';
      renderAuthContent();
    });

    const aiCfgBtn = document.getElementById('btn-open-ai-cfg');
    if (aiCfgBtn) aiCfgBtn.addEventListener('click', () => openAiConfigModal());

    const changePwBtn = document.getElementById('btn-change-pw');
    if (changePwBtn) {
      changePwBtn.addEventListener('click', async () => {
        const newPw = (document.getElementById('new-pw-input').value || '').trim();
        if (newPw.length < 6) { showToast('新密码长度至少为 6 位', 'error'); return; }
        if (state.auth.mode === 'cloud' && hasCloudConfig()) {
          changePwBtn.disabled = true; changePwBtn.textContent = '更新中...';
          try {
            const res = await fetch(`${state.cloudConfig.url}/auth/v1/user`, {
              method: 'PUT',
              headers: { 'apikey': state.cloudConfig.anonKey, 'Authorization': 'Bearer ' + state.auth.accessToken, 'Content-Type': 'application/json' },
              body: JSON.stringify({ password: newPw })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.msg || data.message || ('HTTP ' + res.status));
            document.getElementById('new-pw-input').value = '';
            showToast('云端账号密码已更新 ✓', 'success');
          } catch (e) {
            showToast('修改失败：' + e.message, 'error');
          } finally {
            changePwBtn.disabled = false; changePwBtn.textContent = '更新密码';
          }
        } else {
          const accs = getLocalAccounts();
          const secureHash = await hashPasswordSecure(state.auth.email, newPw);
          accs[state.auth.email] = { hash: secureHash, createdAt: Date.now() };
          saveLocalAccounts(accs);
          document.getElementById('new-pw-input').value = '';
          showToast('本机账号密码已更新 ✓', 'success');
        }
      });
    }

    const logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) logoutBtn.addEventListener('click', async () => {
      stopTimers();
      if (typeof flushPendingSave === 'function') flushPendingSave();
      saveState();
      const clearAiOnLogout = Boolean(document.getElementById('chk-clear-ai-on-logout')?.checked);
      if (state.auth.mode === 'cloud' && hasCloudConfig()) await pushToCloud(true);
      if (clearAiOnLogout && typeof clearAiConfig === 'function') clearAiConfig();
      state.auth = { email: null, userId: null, accessToken: null, refreshToken: null, mode: 'guest' };
      state.demoMode = false;
      hasPulledOnceInSession = false;
      dirtyBankIds.clear();
      deletedBankIds.clear();
      if (typeof scratchMap !== 'undefined' && scratchMap.clear) scratchMap.clear();
      saveAuthSession();
      state.courses = [];
      state.questions = [];
      state.records = {};
      state.noteMeta = {};
      state.bankMetaMap = {};
      state.session = createDefaultSession();
      state.activeView = 'dashboard';
      closeModal();
      showToast('已安全退出当前账号', 'info');
      render();
    });

    const syncNowBtn = document.getElementById('btn-sync-now');
    if (syncNowBtn) syncNowBtn.addEventListener('click', async () => {
      syncNowBtn.disabled = true;
      syncNowBtn.textContent = '同步中...';
      await pullFromCloud();
      await pushToCloud(false, false, false, true);
      syncNowBtn.disabled = false;
      syncNowBtn.textContent = '立即同步云端';
      renderAuthContent();
    });

    const gotoCloudBtn = document.getElementById('btn-goto-cloud');
    if (gotoCloudBtn) gotoCloudBtn.addEventListener('click', () => { tab = 'cloud'; renderAuthContent(); });
    const copySqlBtn = document.getElementById('btn-copy-sql');
    if (copySqlBtn) copySqlBtn.addEventListener('click', () => copyText(sqlSnippet));

    document.querySelectorAll('[data-admin-copy-code]').forEach(btn => {
      btn.addEventListener('click', () => copyText(btn.dataset.adminCopyCode));
    });
    document.getElementById('btn-admin-force-push')?.addEventListener('click', async () => {
      await pushToCloud(false, false, false, true);
      renderAuthContent();
    });
    document.getElementById('btn-admin-pull-now')?.addEventListener('click', async () => {
      await pullFromCloud();
      showToast('已从云端拉取最新状态', 'success');
      renderAuthContent();
    });
    const bindEyeToggle = (btnId, inpId, openType) => {
      const btn = document.getElementById(btnId);
      const inp = document.getElementById(inpId);
      if (!btn || !inp) return;
      btn.addEventListener('click', () => {
        const show = inp.type === 'password';
        inp.type = show ? openType : 'password';
        btn.innerHTML = `<i data-lucide="${show ? 'eye-off' : 'eye'}" class="w-4 h-4"></i>`;
        if (window.lucide) window.lucide.createIcons({ nodes: [btn] });
      });
    };
    bindEyeToggle('btn-eye-cloud-url', 'cloud-url', 'url');
    bindEyeToggle('btn-eye-cloud-key', 'cloud-key', 'text');

    const unlockBtn = document.getElementById('btn-toggle-cloud-unlock');
    if (unlockBtn) {
      let unlocked = false;
      unlockBtn.addEventListener('click', () => {
        unlocked = !unlocked;
        const urlInp = document.getElementById('cloud-url');
        const keyInp = document.getElementById('cloud-key');
        const eyeUrl = document.getElementById('btn-eye-cloud-url');
        const eyeKey = document.getElementById('btn-eye-cloud-key');
        const actBar = document.getElementById('admin-cloud-actions');
        if (urlInp) {
          urlInp.readOnly = !unlocked;
          urlInp.classList.toggle('opacity-80', !unlocked);
          if (!unlocked) urlInp.type = 'password';
        }
        if (keyInp) {
          keyInp.readOnly = !unlocked;
          keyInp.classList.toggle('opacity-80', !unlocked);
          if (!unlocked) keyInp.type = 'password';
        }
        if (eyeUrl) {
          eyeUrl.classList.toggle('hidden', !unlocked);
          if (!unlocked) { eyeUrl.innerHTML = '<i data-lucide="eye" class="w-4 h-4"></i>'; if (window.lucide) window.lucide.createIcons({ nodes: [eyeUrl] }); }
        }
        if (eyeKey) {
          eyeKey.classList.toggle('hidden', !unlocked);
          if (!unlocked) { eyeKey.innerHTML = '<i data-lucide="eye" class="w-4 h-4"></i>'; if (window.lucide) window.lucide.createIcons({ nodes: [eyeKey] }); }
        }
        if (actBar) { actBar.classList.toggle('hidden', !unlocked); actBar.classList.toggle('flex', unlocked); }
        unlockBtn.textContent = unlocked ? '重新锁定' : '解锁修改';
      });
    }
    const copyCfgBtn = document.getElementById('btn-copy-cfg-link');
    if (copyCfgBtn) copyCfgBtn.addEventListener('click', () => {
      const u = document.getElementById('cloud-url').value.trim();
      const k = document.getElementById('cloud-key').value.trim();
      if (!u || !k) { showToast('请先填好 URL 和 Key', 'error'); return; }
      const hash = '#cfg=' + btoa(JSON.stringify({ u, k }));
      copyText(window.location.origin + window.location.pathname + hash);
      showToast('已复制一键配置链接，发给新设备打开即可自动连云端', 'success');
    });
    const saveCloudBtn = document.getElementById('btn-save-cloud');
    if (saveCloudBtn) saveCloudBtn.addEventListener('click', () => {
      saveCloudConfig(document.getElementById('cloud-url').value, document.getElementById('cloud-key').value);
      showToast('云端配置已保存', 'success');
      tab = isLoggedIn ? 'profile' : 'login';
      renderAuthContent();
    });
    const clearCloudBtn = document.getElementById('btn-clear-cloud');
    if (clearCloudBtn) clearCloudBtn.addEventListener('click', () => { saveCloudConfig('', ''); showToast('已切回本机模式', 'info'); renderAuthContent(); });

    document.querySelectorAll('[data-pick-email]').forEach(btn => btn.addEventListener('click', () => {
      document.getElementById('auth-email').value = btn.dataset.pickEmail;
      document.getElementById('auth-password').focus();
    }));
    const pwEnter = document.getElementById('auth-password');
    if (pwEnter) pwEnter.addEventListener('keydown', e => { if (e.key === 'Enter') document.getElementById('btn-auth-submit')?.click(); });

    const authSubmit = document.getElementById('btn-auth-submit');
    if (authSubmit) {
      authSubmit.addEventListener('click', async () => {
        const email = document.getElementById('auth-email').value.trim().toLowerCase();
        const password = document.getElementById('auth-password').value;
        const errEl = document.getElementById('auth-error-msg');
        const showErr = msg => { errEl.textContent = msg; errEl.classList.remove('hidden'); };
        if (!email || !email.includes('@')) return showErr('请输入有效的邮箱地址');
        if (!password || password.length < 6) return showErr('密码至少 6 位');
        errEl.classList.add('hidden');
        authSubmit.disabled = true;
        authSubmit.textContent = '处理中...';

        if (hasCloudConfig()) {
          try {
            const endpoint = tab === 'register'
              ? `${state.cloudConfig.url}/auth/v1/signup`
              : `${state.cloudConfig.url}/auth/v1/token?grant_type=password`;
            const res = await fetch(endpoint, {
              method: 'POST',
              headers: { 'apikey': state.cloudConfig.anonKey, 'Content-Type': 'application/json' },
              body: JSON.stringify({ email, password })
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error_description || data.msg || data.message || '认证失败');
            if (!data.access_token) {
              authSubmit.disabled = false;
              authSubmit.textContent = tab === 'register' ? '注册并登录' : '登录账号';
              showToast('注册成功！请前往邮箱验证后再登录', 'success');
              tab = 'login';
              renderAuthContent();
              return;
            }
            state.auth = { email, userId: data.user && data.user.id, accessToken: data.access_token, refreshToken: data.refresh_token || null, mode: 'cloud' };
            state.demoMode = false;
            hasPulledOnceInSession = false;
            saveAuthSession();
            loadState();
            closeModal();
            showToast('云端登录成功', 'success');
            render();
            await pullFromCloud();
          } catch (e) {
            authSubmit.disabled = false;
            authSubmit.textContent = tab === 'register' ? '注册并登录' : '登录账号';
            showErr('登录失败：' + e.message);
          }
        } else {
          const accs = getLocalAccounts();
          const secureHashed = await hashPasswordSecure(email, password);
          const legacyHashed = simpleHash(email + '::' + password);
          if (tab === 'register') {
            if (accs[email]) {
              authSubmit.disabled = false;
              authSubmit.textContent = '注册并登录';
              return showErr('该邮箱已注册，请直接登录');
            }
            accs[email] = { hash: secureHashed, createdAt: Date.now() };
            saveLocalAccounts(accs);
          } else {
            if (!accs[email]) {
              authSubmit.disabled = false;
              authSubmit.textContent = '登录账号';
              return showErr('尚未注册，请先注册');
            }
            if (accs[email].hash !== secureHashed && accs[email].hash !== legacyHashed) {
              authSubmit.disabled = false;
              authSubmit.textContent = '登录账号';
              return showErr('密码错误');
            }
            // 旧版 FNV-1a 账号登录成功后自动无感升级为 SHA-256
            if (accs[email].hash === legacyHashed && secureHashed !== legacyHashed) {
              accs[email].hash = secureHashed;
              saveLocalAccounts(accs);
            }
          }
          const guestPayload = (tab === 'register' && !state.auth.email && !state.demoMode) ? buildSyncPayload() : null;
          state.auth = { email, userId: 'local_' + email, accessToken: null, refreshToken: null, mode: 'local' };
          state.demoMode = false;
          saveAuthSession();
          if (guestPayload && guestPayload.courses && guestPayload.courses.length) {
            applyCloudPayload(guestPayload, false);
            saveState();
          } else {
            loadState();
            saveState();
          }
          closeModal();
          showToast(`已登录：${email}`, 'success');
          render();
        }
      });
    }
  };
  renderAuthContent();
}

// ==================== 平板 / 妙控键盘快捷键速查表（v6.2） ====================
function openShortcutsModal() {
  if (document.getElementById('uq-shortcuts-modal-marker')) {
    closeModal();
    return;
  }
  const sections = [
    {
      title: '作答与切题（刷题页）',
      icon: 'check-square',
      items: [
        { keys: ['1', '–', '6'], desc: '选择对应选项（判题后 1/2/3 直接自评掌握度）' },
        { keys: ['⇧', '1–6'], desc: '排除 / 恢复对应干扰项（划掉选项）' },
        { keys: ['T', '/', 'F'], desc: '判断题快速选「正确 / 错误」' },
        { keys: ['↩'], desc: '提交答案 / 揭晓参考答案 / 跳转下一题' },
        { keys: ['Space'], desc: '闪卡模式揭晓答案，或已判题时跳下一题' },
        { keys: ['←', '→'], desc: '上一题 / 下一题（也支持 K / J 单手切题）' },
        { keys: ['P'], desc: '暂停「答对自动跳下一题」，停住细看解析' }
      ]
    },
    {
      title: '刷题工具与输入',
      icon: 'sparkles',
      items: [
        { keys: ['I', '/', '⌘I'], desc: '召唤 / 收起 AI 助教深度剖析' },
        { keys: ['Y'], desc: '一键复制答疑提问词（发给任意大模型）' },
        { keys: ['N'], desc: '光标聚焦到「个人笔记」输入框' },
        { keys: ['X'], desc: '展开 / 收起代码编译器（编程类题目可用）' },
        { keys: ['⌘', '↩'], desc: '输入框内直接运行代码 / 提交简答 / 保存笔记' },
        { keys: ['D'], desc: '开启 / 关闭分屏演草板（小屏为悬浮草稿纸）' },
        { keys: ['C', '/', '⌘⌫'], desc: '清空当前题演草板（分屏草稿开启时）' },
        { keys: ['⌘', 'Z'], desc: '撤回演草板上一笔' },
        { keys: ['G'], desc: '展开 / 收起答题卡' },
        { keys: ['B', '/', '⌘,'], desc: '展开 / 收起刷题偏好设置' }
      ]
    },
    {
      title: '题目标记与题型切换',
      icon: 'bookmark',
      items: [
        { keys: ['M'], desc: '标记 / 取消「存疑」' },
        { keys: ['W'], desc: '加入 / 移出「错题本」' },
        { keys: ['S', '/', '⌘S'], desc: '收藏 / 取消「收藏」' },
        { keys: ['E', '/', '⌘E'], desc: '就地编辑 / 纠错本题' },
        { keys: ['[', ']'], desc: '左右切换上方题型筛选栏（全部/单选/多选…）' }
      ]
    },
    {
      title: '全局页面与系统（任意页面通用）',
      icon: 'compass',
      items: [
        { keys: ['⌥', '1–4'], desc: '切换 总览(1) / 刷题(2) / 错题本(3) / 题库(4)' },
        { keys: ['⌥', 'T'], desc: '循环切换 跟随系统 / 浅色 / 深色主题' },
        { keys: ['⎋'], desc: '关闭弹窗/抽屉/答题卡，或退出输入框焦点' },
        { keys: ['?', '/', '⌘/'], desc: '随时呼出或关闭本快捷键速查表' }
      ]
    }
  ];

  const renderKeyGroup = (keys) => keys.map((k) => {
    if (k === '–' || k === '/') return `<span class="text-[11px] text-slate-400 mx-0.5">${k}</span>`;
    return `<kbd class="uq-kbd">${escapeHtml(k)}</kbd>`;
  }).join('');

  const bodyHtml = sections.map(sec => `
    <div class="space-y-2">
      <div class="text-xs font-bold text-slate-500 flex items-center gap-1.5">
        <i data-lucide="${sec.icon}" class="w-3.5 h-3.5 text-indigo-500"></i>
        <span>${sec.title}</span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        ${sec.items.map(it => `
          <div class="uq-kbd-row">
            <span class="text-xs text-slate-700 leading-snug">${it.desc}</span>
            <span class="inline-flex items-center shrink-0 gap-1">${renderKeyGroup(it.keys)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `).join('');

  openModal(`
    <div id="uq-shortcuts-modal-marker" class="flex flex-col flex-1 min-h-0" style="max-height:88vh;">
      <div class="px-5 pt-5 pb-3.5 sm:px-6 sm:pt-6 border-b border-slate-100 flex items-start justify-between gap-3 shrink-0">
        <div>
          <h3 class="font-bold text-base text-slate-900 flex items-center gap-2">
            <i data-lucide="keyboard" class="w-5 h-5 text-indigo-600"></i>
            平板 / 外接键盘快捷键指南
          </h3>
          <p class="text-xs text-slate-500 mt-0.5">适配 iPadOS 妙控键盘与桌面键盘 · 所有组合键均已避开 Safari 系统快捷键</p>
        </div>
        <button type="button" id="btn-close-shortcuts-modal" class="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center shrink-0 transition" title="关闭 (Esc)">
          <i data-lucide="x" class="w-4 h-4"></i>
        </button>
      </div>
      <div class="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 space-y-4" style="-webkit-overflow-scrolling:touch; overscroll-behavior:contain;">${bodyHtml}</div>
      <div class="px-5 py-3 sm:px-6 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-400 shrink-0">
        <span>提示：在笔记或填空输入框中按 <kbd class="uq-kbd mx-0.5">Esc</kbd> 即可瞬间退回键盘刷题流</span>
        <button type="button" id="btn-ok-shortcuts-modal" class="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shrink-0 transition">知道了</button>
      </div>
    </div>
  `);

  document.getElementById('btn-close-shortcuts-modal')?.addEventListener('click', closeModal);
  document.getElementById('btn-ok-shortcuts-modal')?.addEventListener('click', closeModal);
}
