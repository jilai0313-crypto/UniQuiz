let lastPracticeRenderAt = 0;
let lastSwipeGestureAt = 0;

// ==================== 刷题引擎、限时模考、AI 助教与代码沙箱视图 (v6.1 独立模块) ====================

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
      const qItem = StoreIndex.getQuestionById(id);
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
  const slideAnim = state.session.slideDir === 'next' ? 'slide-next' : state.session.slideDir === 'prev' ? 'slide-prev' : '';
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
          statusTag = '<span class="text-[11px] font-bold text-emerald-600">✓ 对</span>';
        } else if (isAnswer && !isSelected) {
          cls = q.type === 'multi_choice' && ans.submitted ? 'border-emerald-500 border-dashed bg-emerald-50/50 text-emerald-950' : 'border-emerald-500 bg-emerald-50/70 text-emerald-950';
          badgeCls = 'bg-emerald-600 text-white';
          if (q.type === 'multi_choice' && ans.submitted) statusTag = '<span class="text-[11px] font-bold text-emerald-600">漏选</span>';
        } else if (isSelected && !isAnswer) {
          cls = 'border-rose-400 bg-rose-50 text-rose-950';
          badgeCls = 'bg-rose-600 text-white';
          statusTag = '<span class="text-[11px] font-bold text-rose-600">✗ 错</span>';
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
          <button type="button" data-opt-orig="${origIdx}" ${showSolution ? 'disabled' : ''} class="opt-btn flex-1 min-w-0 text-left p-3.5 rounded-xl border transition-colors flex items-start gap-3 ${cls} ${showSolution ? 'cursor-default' : 'cursor-pointer'}">
            <span class="w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${badgeCls}">
              ${q.type === 'true_false' ? (origIdx === 0 ? 'T' : 'F') : (letters[displayIdx] || displayIdx + 1)}
            </span>
            <span class="rich-content text-sm leading-relaxed flex-1 min-w-0">${renderRichText(optText)}</span>
            ${!showSolution ? `<kbd class="uq-kbd-mini shrink-0 mt-0.5">${q.type === 'true_false' ? (origIdx === 0 ? '1/T' : '2/F') : (displayIdx + 1)}</kbd>` : ''}
          </button>
          ${q.type !== 'true_false' ? (
            !showSolution ? `
              <button type="button" data-elim-orig="${origIdx}" title="${isEliminated ? '恢复选项' : '排除该干扰项'} (⇧${displayIdx + 1})" class="uq-elim-btn w-10 rounded-xl border border-transparent hover:border-slate-200 text-slate-300 hover:text-slate-500 transition flex items-center justify-center shrink-0">
                <i data-lucide="${isEliminated ? 'rotate-ccw' : 'x'}" class="w-3.5 h-3.5"></i><kbd class="uq-kbd-mini !ml-0">⇧${displayIdx + 1}</kbd>
              </button>
            ` : `
              <div class="w-10 shrink-0 flex items-center justify-center text-center select-none">${statusTag}</div>
            `
          ) : (statusTag ? `<div class="w-10 shrink-0 flex items-center justify-center text-center select-none">${statusTag}</div>` : '')}
        </div>
      `;
    }).join('');

    bodyHtml = `
      <div class="rich-content q-stem-text text-slate-900 mb-4">${renderRichText(q.stem, true)}</div>
      ${stemImgHtml}
      <div class="space-y-2">${optionsHtml}</div>
      ${isFlashcardHidden ? `
        <div class="mt-4">
          <button type="button" id="btn-reveal-flashcard" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition">点击揭晓答案与解析（主动回忆）<kbd class="uq-kbd-mini">Space</kbd></button>
        </div>
      ` : ''}
      ${(!showSolution && !isFlashcardHidden && (q.type === 'multi_choice' || state.session.isExam || !state.prefs.instantGrade)) ? `
        <div class="mt-4 flex items-center justify-between gap-3">
          <span class="text-xs text-slate-400 hidden sm:inline">快捷键：1-4 选答案，Enter 提交</span>
          <button type="button" id="btn-submit-answer" class="ml-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition">
            ${state.session.isExam ? '保存本题' : (q.type === 'multi_choice' ? `提交答案（已选 ${ans.userChoice.length} 项）` : '提交答案')}<kbd class="uq-kbd-mini">↩</kbd>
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
        <button type="button" id="btn-reveal-flashcard" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition inline-flex items-center justify-center gap-1">点击揭晓答案与解析<kbd class="uq-kbd-mini">Space</kbd></button>
      ` : (!showSolution ? `
        <div class="mt-4 flex items-center justify-between gap-3">
          <span class="text-xs text-slate-400">自动兼容中英文标点与空格 · 回车跳下一空</span>
          <button type="button" id="btn-submit-answer" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition shrink-0">
            ${state.session.isExam ? '保存本题' : '提交核对'}<kbd class="uq-kbd-mini">↩</kbd>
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
        <button type="button" id="btn-reveal-flashcard" class="mt-3 w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition inline-flex items-center justify-center gap-1">点击揭晓参考答案与采分点<kbd class="uq-kbd-mini">Space</kbd></button>
      ` : (!showSolution ? `
        <div class="mt-4 flex justify-end">
          <button type="button" id="${state.session.isExam ? 'btn-submit-answer' : 'btn-reveal-short'}" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition">
            ${state.session.isExam ? '保存主观题作答' : '查看参考答案与采分点'}<kbd class="uq-kbd-mini">↩</kbd>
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
            <button type="button" data-self-grade="mastered" class="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1 ${hitRatio !== null && hitRatio >= 0.8 ? 'ring-2 ring-offset-1 ring-emerald-400' : ''}">完全掌握<kbd class="uq-kbd-mini">1</kbd></button>
            <button type="button" data-self-grade="partial" class="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1 ${hitRatio !== null && hitRatio > 0 && hitRatio < 0.8 ? 'ring-2 ring-offset-1 ring-amber-400' : ''}">漏了要点（入错题）<kbd class="uq-kbd-mini">2</kbd></button>
            <button type="button" data-self-grade="missed" class="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1 ${hitRatio === 0 ? 'ring-2 ring-offset-1 ring-rose-400' : ''}">不会（入错题）<kbd class="uq-kbd-mini">3</kbd></button>
          </div>
        </div>
      `;
    } else if (!state.session.studyMode && ans.isCorrect === true) {
      statusBanner = `
        <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex flex-wrap items-center justify-between gap-2 mb-4">
          <span class="flex items-center gap-2"><i data-lucide="check-circle-2" class="w-4 h-4 text-emerald-600"></i> 回答正确！${ans.durationSec ? `<span class="text-xs font-normal opacity-75">(${ans.durationSec}秒)</span>` : ''}</span>
          ${state.session.autoNextPending ? `<button type="button" id="btn-cancel-autonext" title="暂停自动跳转 (P)" class="px-2.5 py-1 rounded-lg bg-white border border-emerald-300 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 inline-flex items-center gap-1">停住看解析<kbd class="uq-kbd-mini">P</kbd></button>` : ''}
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

    if (state.session.autoNextPending && !state.session.studyMode && ans.isCorrect === true) {
      solutionHtml = `
        <div id="solution-panel" class="mt-4 pt-3 border-t border-slate-200/80">
          ${statusBanner}
        </div>
      `;
    } else {
    solutionHtml = `
      <div id="solution-panel" class="mt-5 pt-4 border-t border-slate-200 scroll-mt-16">
        ${statusBanner}
        <div class="bg-slate-50 rounded-xl p-4 border border-slate-200/80 space-y-3">
          ${answerDisplay}
          ${(() => {
            if (q.type !== 'single_choice' && q.type !== 'multi_choice') return '';
            const ord = getOptionOrder(q, ans);
            const isShuffled = ord.some((origIdx, dispIdx) => origIdx !== dispIdx);
            if (!isShuffled) return '';
            const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
            const dispAns = q.answer.map(orig => letters[ord.indexOf(orig)] || '').filter(Boolean).join('');
            return `<div class="text-[11px] px-2.5 py-1.5 rounded-lg bg-indigo-50/80 border border-indigo-200/70 text-indigo-700 font-medium">已开启选项乱序 · 当前屏幕正确答案：<strong>${dispAns}</strong>（原解析中若提及字母，请以选项内容为准）</div>`;
          })()}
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
              <button type="button" data-srs-rate="5" title="标记秒杀 (快捷键 1)" class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-emerald-700 font-medium inline-flex items-center">秒杀<kbd class="uq-kbd-mini">1</kbd></button>
              <button type="button" data-srs-rate="4" title="标记掌握 (快捷键 2)" class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-indigo-700 font-medium inline-flex items-center">掌握<kbd class="uq-kbd-mini">2</kbd></button>
              <button type="button" data-srs-rate="3" title="标记模糊 (快捷键 3)" class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-amber-700 font-medium inline-flex items-center">模糊<kbd class="uq-kbd-mini">3</kbd></button>
            </div>
          </div>
        ` : ''}

        <!-- AI 深度答疑 + Python 独立 Worker 实跑沙箱工具栏 -->
        <div class="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" id="btn-ask-ai-tutor" class="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition inline-flex items-center gap-1.5">
            <i data-lucide="sparkles" class="w-3.5 h-3.5"></i>
            <span>${aiExplainText ? (isAiOpen ? '收起 AI 助教讲解' : '查看 AI 助教讲解') : '✨ AI 深度剖析错因'}</span><kbd class="uq-kbd-mini">I</kbd>
          </button>
          <button type="button" id="btn-practice-lookup-concept" title="遇到不懂的专业名词？点这里原地大白话秒查（也支持直接点虚线词或划词）" class="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-semibold transition inline-flex items-center gap-1.5">
            <i data-lucide="book-open" class="w-3.5 h-3.5"></i> 查概念
          </button>
          <button type="button" id="btn-copy-ai-tutor-prompt" title="无需 API Key，一键复制本题与你的错选去任意大模型提问" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-medium transition inline-flex items-center gap-1">
            <i data-lucide="copy" class="w-3.5 h-3.5"></i> 复制答疑提问词<kbd class="uq-kbd-mini">Y</kbd>
          </button>
          ${isCodingQuestion(q, course) ? `
            <button type="button" id="btn-toggle-pyrunner" class="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition inline-flex items-center gap-1.5">
              <i data-lucide="terminal" class="w-3.5 h-3.5"></i>
              <span>${state.pyRunner.openQid === q.id ? '收起代码编译器' : '▶ 运行代码 / 编译器'}</span><kbd class="uq-kbd-mini">X</kbd>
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
                <button type="button" id="btn-run-pycode" ${state.pyRunner.running ? 'disabled' : ''} class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold">${state.pyRunner.running ? '运行中...' : '▶ 运行代码'}<kbd class="uq-kbd-mini">⌘↩</kbd></button>
              </div>
            </div>
            <textarea id="pyrunner-code" rows="6" spellcheck="false" class="w-full p-2.5 rounded-lg bg-slate-950 text-emerald-300 font-mono text-xs border border-slate-700 outline-none">${escapeHtml(state.pyRunner.code)}</textarea>
            ${state.pyRunner.output ? `<pre class="p-2.5 rounded-lg bg-black/60 text-slate-200 font-mono text-xs whitespace-pre-wrap overflow-x-auto m-0">${escapeHtml(state.pyRunner.output)}</pre>` : ''}
          </div>
        ` : ''}

        <div class="mt-3.5">
          <label class="text-xs font-semibold text-slate-500 flex items-center gap-1.5 mb-1">
            <i data-lucide="notebook-pen" class="w-3.5 h-3.5"></i> 个人笔记（私有自动保存）<span class="hidden md:inline-flex items-center gap-1 text-[11px] font-normal text-slate-400 ml-1"><kbd class="uq-kbd-mini !ml-0">N</kbd>聚焦 · <kbd class="uq-kbd-mini !ml-0">⎋</kbd>退出</span>
          </label>
          <textarea id="personal-note-input" rows="2" placeholder="记下易错点、口诀或推导..." class="w-full p-2.5 rounded-xl border border-slate-200 text-sm bg-white outline-none resize-y">${escapeHtml(q.note || '')}</textarea>
        </div>
      </div>
    `;
    }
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
  let practiceTypeBarHtml = '';
  if (!state.session.isExam && q.courseId && typeof StoreIndex !== 'undefined') {
    const pSum = StoreIndex.getCourseTypeSummary(q.courseId);
    if (pSum.subTypeCount > 1) {
      const curKey = state.session.key || '';
      const activeStMatch = curKey.match(/^course:[^:]+:st:([^:]+):/);
      const activeSt = activeStMatch ? activeStMatch[1] : (curKey === ('course:' + q.courseId) ? '__all__' : '');
      practiceTypeBarHtml = `
        <div class="practice-type-bar" id="practice-type-bar">
          <button type="button" data-practice-switch-type="__all__" data-practice-course="${q.courseId}" class="practice-type-chip ${activeSt === '__all__' ? 'active' : ''}">全部 (${pSum.total})</button>
          ${pSum.allSubTypes.map(it => `
            <button type="button" data-practice-switch-type="${escapeHtml(it.subType)}" data-practice-course="${q.courseId}" class="practice-type-chip ${activeSt === it.subType ? 'active' : ''}">${escapeHtml(it.subType)} (${it.count})</button>
          `).join('')}
          <span class="hidden md:inline-flex items-center gap-0.5 text-[11px] text-slate-400 shrink-0 pl-1" title="按 [ 或 ] 切换题型"><kbd class="uq-kbd-mini !ml-0">[</kbd><kbd class="uq-kbd-mini !ml-0">]</kbd></span>
        </div>
      `;
    }
  }

  return `
    <div class="${isSplit ? 'max-w-6xl' : 'max-w-3xl'} mx-auto ${isSplit ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start' : ''}">
      <div class="${isSplit ? 'lg:col-span-7' : ''} space-y-3.5">
        <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div class="h-full bg-gradient-to-r from-indigo-500 to-violet-500 rounded-full transition-all duration-300" style="width: ${progressPct}%"></div>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 px-3.5 py-2.5 shadow-sm space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              ${state.prefs.focusMode ? `<button type="button" id="btn-exit-focus" title="退出专注全屏" class="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 shrink-0"><i data-lucide="minimize-2" stroke-width="1.75" class="w-3.5 h-3.5"></i></button>` : `<button type="button" id="btn-enter-focus" title="进入专注全屏" class="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-500 hover:text-indigo-600 shrink-0"><i data-lucide="maximize-2" stroke-width="1.75" class="w-3.5 h-3.5"></i></button>`}
              <span class="font-semibold text-sm text-slate-900 truncate">${escapeHtml(state.session.title)}</span>
              <span class="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 shrink-0">${state.session.index + 1}/${state.session.queue.length}</span>
              ${state.session.isExam ? `<span class="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 shrink-0 flex items-center gap-1"><i data-lucide="timer" class="w-3.5 h-3.5"></i><span id="exam-timer-text">${formatSec(state.session.examRemainingSec)}</span></span>` : ''}
            </div>
            <div class="flex items-center gap-1.5 shrink-0 text-xs">
              <button type="button" id="btn-toggle-split-scratch" title="iPad/大屏分屏演草板 (快捷键 D)" class="hidden lg:inline-flex px-2.5 py-1.5 rounded-lg border text-xs font-medium items-center gap-1 transition ${isSplit ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
                <i data-lucide="columns-2" class="w-3.5 h-3.5"></i>
                <span>${isSplit ? '关闭分屏' : '分屏草稿'}</span><kbd class="uq-kbd-mini">D</kbd>
              </button>
              <button type="button" id="btn-open-scratchpad" title="悬浮草稿纸（按题自动记忆草稿）" class="p-2 sm:px-2.5 sm:py-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 flex items-center gap-1 ${isSplit ? 'lg:hidden' : ''}">
                <i data-lucide="pencil-line" class="w-3.5 h-3.5"></i>
                <span class="hidden sm:inline">草稿纸</span><kbd class="uq-kbd-mini">D</kbd>
              </button>
              ${state.session.isExam ? `
                <button type="button" id="btn-finish-exam" class="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold">交卷</button>
              ` : `
                <button type="button" id="btn-toggle-settings" title="刷题设置 (B)" class="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 ${state.session.showSettings ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
                  <i data-lucide="sliders-horizontal" class="w-3.5 h-3.5"></i>
                  <span class="hidden sm:inline">设置</span><kbd class="uq-kbd-mini">B</kbd>
                </button>
              `}
              <button type="button" id="btn-toggle-nav" title="答题卡 (G)" class="px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 ${state.session.showNav ? 'bg-indigo-50 border-indigo-200 text-indigo-700' : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'}">
                <i data-lucide="grid-2x2" class="w-3.5 h-3.5"></i>
                <span>${state.session.showNav ? '收起' : '答题卡'}</span><kbd class="uq-kbd-mini">G</kbd>
              </button>
              <button type="button" id="btn-open-shortcuts" title="平板 / 外接键盘快捷键指南 (?)" class="hidden md:inline-flex px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-indigo-600 hover:border-indigo-200 text-xs font-medium items-center gap-1 transition">
                <i data-lucide="keyboard" class="w-3.5 h-3.5"></i>
                <kbd class="uq-kbd-mini !ml-0">?</kbd>
              </button>
            </div>
          </div>

          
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

        ${practiceTypeBarHtml}
        <div id="question-swipe-card" class="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-sm ${slideAnim}">
          <div class="flex items-center justify-between gap-2 mb-3.5">
            <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${typeInfo.color}">${escapeHtml(typeof getQuestionSubType === 'function' ? getQuestionSubType(q) : typeInfo.label)}</span>
              <span class="text-xs font-medium text-slate-500 truncate">${escapeHtml(course.name)}${q.chapter ? ` · ${escapeHtml(q.chapter)}` : ''}</span>
            </div>
            <div class="flex items-center gap-0.5 shrink-0">
              <button type="button" id="btn-toggle-flag" title="标记存疑 (M)" class="uq-q-mini-btn ${rec.flagged ? 'text-amber-600 bg-amber-50' : 'text-slate-400 hover:text-amber-600'}"><i data-lucide="flag" class="w-4 h-4"></i></button>
              <button type="button" id="btn-toggle-wrong" title="加入/移出错题本 (W)" class="uq-q-mini-btn ${rec.inWrongBook ? 'text-rose-600 bg-rose-50' : 'text-slate-400 hover:text-rose-600'}"><i data-lucide="bookmark-x" class="w-4 h-4"></i></button>
              <button type="button" id="btn-toggle-fav" title="收藏 (S)" class="uq-q-mini-btn ${rec.favorite ? 'text-amber-500 bg-amber-50' : 'text-slate-400 hover:text-amber-500'}"><i data-lucide="star" class="w-4 h-4"></i></button>
              <button type="button" id="btn-inline-edit-q" title="${isOwner ? '就地纠错 (E)' : '共享课只读：点击克隆副本'}" class="uq-q-mini-btn text-slate-400 hover:text-indigo-600"><i data-lucide="${isOwner ? 'pencil' : 'git-fork'}" class="w-4 h-4"></i></button>
            </div>
          </div>

          ${bodyHtml}
          ${solutionHtml}
        </div>

        <div class="pt-1 pb-6 flex items-center justify-between gap-3">
          <button type="button" id="btn-prev-q" ${state.session.index === 0 ? 'disabled' : ''} class="px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-sm font-medium text-slate-700 disabled:opacity-40 transition flex items-center gap-1 shadow-sm">
            <i data-lucide="chevron-left" class="w-4 h-4"></i> 上一题<kbd class="uq-kbd-mini">←</kbd>
          </button>
          <button type="button" id="btn-open-shortcuts-footer" class="uq-shortcut-pill" title="点击或按 ? 查看全部快捷键">
            <span><kbd class="uq-kbd-mini !ml-0 mr-0.5">1-4</kbd>选</span>
            <span>·</span>
            <span><kbd class="uq-kbd-mini !ml-0 mr-0.5">⇧1-4</kbd>排除</span>
            <span>·</span>
            <span><kbd class="uq-kbd-mini !ml-0 mr-0.5">I</kbd>AI</span>
            <span>·</span>
            <span><kbd class="uq-kbd-mini !ml-0 mr-0.5">N</kbd>笔记</span>
            <span>·</span>
            <span class="font-semibold text-indigo-600 dark:text-indigo-400">全部快捷键 <kbd class="uq-kbd-mini !ml-0">?</kbd></span>
          </button>
          ${isLast && !state.session.isExam ? `
            <button type="button" id="btn-complete-session" class="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition flex items-center gap-1 shadow-sm">
              完成并结算 <i data-lucide="check" class="w-4 h-4"></i>
            </button>
          ` : `
            <button type="button" id="btn-next-q" ${isLast ? 'disabled' : ''} class="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-40 transition flex items-center gap-1 shadow-sm">
              下一题<kbd class="uq-kbd-mini">→</kbd> <i data-lucide="chevron-right" class="w-4 h-4"></i>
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
              <button type="button" id="btn-split-undo" title="撤回上一笔 (⌘Z)" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700 inline-flex items-center">撤回<kbd class="uq-kbd-mini">⌘Z</kbd></button>
              <button type="button" id="btn-split-clear" title="清空本题草稿 (C 或 ⌘⌫)" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700 inline-flex items-center">清空本题<kbd class="uq-kbd-mini">C</kbd></button>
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
  const startTouchSeq = window.__uqUserTouchSeq || 0;
  window.__uqPendingSolutionScroll = true;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.__uqPendingSolutionScroll = false;
      // 如果用户手指已经开始自己滑动，绝不抢回滚动条
      if (window.__uqUserTouchActive || (window.__uqUserTouchSeq || 0) !== startTouchSeq) return;
      const el = document.getElementById('solution-panel');
      if (!el) return;
      if (typeof isAppShellScrollActive === 'function' && isAppShellScrollActive()) {
        const root = document.getElementById('app-root');
        if (!root) return;
        const rootRect = root.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const visibleH = rootRect.height || 600;
        const needScroll = elRect.bottom > rootRect.bottom - 12 || elRect.top > rootRect.top + visibleH * 0.52;
        if (needScroll) {
          const desiredTop = rootRect.top + Math.min(88, visibleH * 0.14);
          const delta = elRect.top - desiredTop;
          if (delta > 16) root.scrollTo({ top: root.scrollTop + delta, behavior: 'smooth' });
        }
        return;
      }
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const headerEl = document.getElementById('global-header');
      const headerBottom = (headerEl && headerEl.offsetHeight > 0 && !state.prefs.focusMode)
        ? headerEl.getBoundingClientRect().bottom
        : 0;
      const navEl = document.getElementById('mobile-bottom-nav');
      const navH = (navEl && navEl.offsetHeight > 0 && !state.prefs.focusMode)
        ? navEl.getBoundingClientRect().height
        : 0;
      const visibleBottom = vh - navH;
      const visibleH = Math.max(240, visibleBottom - headerBottom);
      const needScroll = rect.bottom > visibleBottom - 16 || rect.top > headerBottom + visibleH * 0.52;
      if (needScroll) {
        const curY = window.scrollY || window.pageYOffset || 0;
        const desiredTop = headerBottom + 16;
        const targetY = Math.max(0, curY + rect.top - desiredTop);
        // 只向下平滑滚动到解析区，绝不把已经往下滑的用户往回拉
        if (targetY > curY + 16) {
          window.scrollTo({ top: targetY, behavior: 'smooth' });
        }
      }
    });
  });
}

function goQuestion(delta) {
  cancelAutoNext();
  if (typeof flushPendingSave === 'function') flushPendingSave();
  const nextIdx = state.session.index + delta;
  if (nextIdx >= 0 && nextIdx < state.session.queue.length) {
    window.__uqPendingSolutionScroll = false;
    state.session.index = nextIdx;
    state.session.slideDir = delta > 0 ? 'next' : 'prev';
    questionShownAt = Date.now();
    lastPracticeRenderAt = Date.now();
    saveState();
    render();
    if (typeof setAppScrollTop === 'function') setAppScrollTop(0, false);
    else window.scrollTo(0, 0);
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
      scrollToSolutionPanel();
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
  document.getElementById('btn-enter-focus')?.addEventListener('click', () => { state.prefs.focusMode = true; if (typeof touchPrefs === 'function') touchPrefs(); saveState(); render(); });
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

  document.getElementById('btn-cancel-autonext')?.addEventListener('click', () => { cancelAutoNext(); render(); scrollToSolutionPanel(); });
  document.getElementById('btn-reveal-flashcard')?.addEventListener('click', () => { ans.revealedFlashcard = true; render(); scrollToSolutionPanel(); });
  const openPracticeSettingsSheet = () => {
    const rowSwitch = (id, label, desc, checked) => `
      <label class="uq-ios-row flex items-center justify-between gap-3 cursor-pointer">
        <div class="min-w-0">
          <div class="text-[14px] font-medium">${label}</div>
          ${desc ? `<div class="text-[11.5px] text-slate-500 mt-0.5">${desc}</div>` : ''}
        </div>
        <span class="uq-ios-switch-wrap shrink-0">
          <input type="checkbox" id="${id}" ${checked ? 'checked' : ''} />
          <span class="uq-ios-switch-track"></span>
        </span>
      </label>
    `;
    openModal(`
      <div class="uq-ios-sheet">
        <div class="uq-ios-header">
          <div></div>
          <div class="uq-ios-title">刷题设置</div>
          <button type="button" id="modal-cancel-x" class="uq-ios-close-btn" aria-label="关闭"><i data-lucide="x" stroke-width="2.2" class="w-4 h-4"></i></button>
        </div>
        <div class="uq-ios-body space-y-4">
          <div>
            <div class="uq-ios-section-head"><span class="uq-ios-section-label">答题体验</span></div>
            <div class="uq-ios-group">
              ${rowSwitch('ps-instant', '单选即判', '选中选项后立即判分并展开解析', state.prefs.instantGrade)}
              ${rowSwitch('ps-autonext', '答对自动下题', '客观题答对后短暂延迟自动切下一题', state.prefs.autoNextOnCorrect)}
              ${rowSwitch('ps-shuffle', '选项乱序', '打乱未作答题目的选项顺序', state.session.shuffleOptions)}
              ${rowSwitch('ps-sound', '提示音', '答题正误播放轻柔音效', state.prefs.soundEnabled)}
            </div>
          </div>
          <div>
            <div class="uq-ios-section-head"><span class="uq-ios-section-label">阅读与背题</span></div>
            <div class="uq-ios-group">
              ${rowSwitch('ps-study', '背题模式', '直接展示答案与解析，适合考前速记', state.session.studyMode)}
              ${rowSwitch('ps-flashcard', '背题翻转遮答案', '先主动回忆，点击后再揭晓解析', state.prefs.flashcardHideAnswer)}
              ${rowSwitch('ps-focus', '专注全屏', '隐藏顶栏与底栏，沉浸式刷题', state.prefs.focusMode)}
              <div class="uq-ios-row flex items-center justify-between gap-3">
                <span class="text-[14px] font-medium">题目字号</span>
                <div class="uq-ios-seg uq-ios-seg-3 uq-ios-seg-compact">
                  ${[['sm','小'],['base','标准'],['lg','大']].map(([k,l]) => `<button type="button" data-ps-font="${k}" class="uq-ios-seg-btn ${state.prefs.fontSize === k ? 'active' : ''}">${l}</button>`).join('')}
                </div>
              </div>
            </div>
          </div>
          <div class="uq-ios-group">
            <button type="button" id="ps-reset-session" class="uq-action-sheet-btn danger justify-center font-semibold">重做本套练习</button>
          </div>
        </div>
      </div>
    `);
    document.getElementById('modal-cancel-x')?.addEventListener('click', closeModal);
    const bindSw = (id, fn, isPref = true) => {
      document.getElementById(id)?.addEventListener('change', e => {
        fn(e.target.checked);
        if (isPref && typeof touchPrefs === 'function') touchPrefs();
        saveState();
        render();
      });
    };
    bindSw('ps-instant', v => { state.prefs.instantGrade = v; });
    bindSw('ps-autonext', v => { state.prefs.autoNextOnCorrect = v; });
    bindSw('ps-study', v => { state.session.studyMode = v; }, false);
    bindSw('ps-flashcard', v => { state.prefs.flashcardHideAnswer = v; });
    bindSw('ps-focus', v => { state.prefs.focusMode = v; });
    bindSw('ps-sound', v => { state.prefs.soundEnabled = v; });
    document.getElementById('ps-shuffle')?.addEventListener('change', e => {
      state.session.shuffleOptions = e.target.checked;
      Object.keys(state.session.answers).forEach(id => { if (!state.session.answers[id].submitted) state.session.answers[id].optionOrder = null; });
      saveState();
      render();
    });
    document.querySelectorAll('[data-ps-font]').forEach(b => b.addEventListener('click', () => {
      state.prefs.fontSize = b.dataset.psFont;
      if (typeof touchPrefs === 'function') touchPrefs();
      saveState();
      document.querySelectorAll('[data-ps-font]').forEach(x => x.classList.toggle('active', x === b));
      render();
    }));
    document.getElementById('ps-reset-session')?.addEventListener('click', () => {
      closeModal();
      setTimeout(() => openConfirmModal('重新开始本套练习？', '将清空当前这组题的已选答案并回到第 1 题（错题本与笔记不受影响）。', () => {
        cancelAutoNext();
        state.session.index = 0; state.session.answers = {}; state.session.showSettings = false;
        questionShownAt = Date.now();
        saveState(); showToast('已重置到第 1 题', 'info'); render();
      }), 240);
    });
  };

  document.getElementById('btn-toggle-settings')?.addEventListener('click', () => {
    state.session.showNav = false;
    openPracticeSettingsSheet();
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

  // ==================== 安卓/iOS 精准点击防误触保护（同按钮按下抬起 + 位移/滚动/多指/切题冷却校验） ====================
  const tapState = { btn: null, x: 0, y: 0, scrollY: 0, moved: false, multiTouch: false, pointerId: null, hasPointer: false };
  const swipeCardEl = document.getElementById('question-swipe-card');
  if (swipeCardEl) {
    swipeCardEl.addEventListener('pointerdown', e => {
      if (!e.isPrimary) { tapState.multiTouch = true; return; }
      const targetBtn = e.target && e.target.closest ? e.target.closest('.opt-btn, [data-elim-orig]') : null;
      tapState.btn = targetBtn || null;
      tapState.x = e.clientX;
      tapState.y = e.clientY;
      tapState.scrollY = typeof getAppScrollTop === 'function' ? getAppScrollTop() : window.scrollY;
      tapState.moved = false;
      tapState.multiTouch = false;
      tapState.pointerId = e.pointerId;
      tapState.hasPointer = true;
    }, { passive: true });

    swipeCardEl.addEventListener('pointermove', e => {
      if (!tapState.hasPointer || e.pointerId !== tapState.pointerId) return;
      if (Math.hypot(e.clientX - tapState.x, e.clientY - tapState.y) > 12 || Math.abs((typeof getAppScrollTop === 'function' ? getAppScrollTop() : window.scrollY) - tapState.scrollY) > 8) {
        tapState.moved = true;
      }
    }, { passive: true });

    swipeCardEl.addEventListener('pointercancel', () => {
      tapState.btn = null;
      tapState.moved = true;
    }, { passive: true });
  }

  const isTrustedOptionClick = (e, btn) => {
    // 键盘快捷键或程序触发的 click（detail === 0）直接放行
    if (e.detail === 0 && !tapState.hasPointer) return true;
    const now = Date.now();
    // 1. 切题瞬间 220ms 冷却，防止切题滑入/自动下题时误触下一题选项
    if (now - lastPracticeRenderAt < 220) return false;
    // 2. 横滑切题手势结束后的 380ms 内拦截安卓 Chrome 幽灵 click
    if (now - lastSwipeGestureAt < 380) return false;
    // 3. 若发生多指触摸（如曲面屏掌缘误触），拒绝提交
    if (tapState.multiTouch) return false;
    // 4. 按下与抬起必须在同一个按钮内，且手指位移 <= 12px、页面未发生滚动位移
    if (tapState.hasPointer) {
      if (tapState.btn !== btn) return false;
      if (tapState.moved) return false;
      if (Math.abs((typeof getAppScrollTop === 'function' ? getAppScrollTop() : window.scrollY) - tapState.scrollY) > 8) return false;
      if (typeof e.clientX === 'number' && typeof e.clientY === 'number' && (e.clientX !== 0 || e.clientY !== 0)) {
        if (Math.hypot(e.clientX - tapState.x, e.clientY - tapState.y) > 14) return false;
      }
    }
    return true;
  };

  document.querySelectorAll('.opt-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const ok = isTrustedOptionClick(e, btn);
      tapState.hasPointer = false;
      tapState.btn = null;
      if (!ok) { e.preventDefault(); e.stopPropagation(); return; }
      if ((!state.session.isExam && ans.submitted) || state.session.studyMode) return;
      const origIdx = Number(btn.dataset.optOrig);
      ans.eliminated = ans.eliminated.filter(x => x !== origIdx);
      if (q.type === 'multi_choice') {
        const wasSelected = ans.userChoice.includes(origIdx);
        ans.userChoice = wasSelected ? ans.userChoice.filter(x => x !== origIdx) : [...ans.userChoice, origIdx];
        saveState();
        // 原地 0ms 局部更新多选样式，彻底避免整页销毁重绘与滚动跳动
        const selectedNow = !wasSelected;
        btn.classList.toggle('bg-indigo-50', selectedNow);
        btn.classList.toggle('border-indigo-500', selectedNow);
        btn.classList.toggle('ring-2', selectedNow);
        btn.classList.toggle('ring-indigo-100', selectedNow);
        btn.classList.toggle('bg-white', !selectedNow);
        btn.classList.toggle('border-slate-200', !selectedNow);
        btn.classList.remove('opacity-45', 'line-through');
        const badge = btn.querySelector('span');
        if (badge) {
          badge.classList.toggle('bg-indigo-600', selectedNow);
          badge.classList.toggle('text-white', selectedNow);
          badge.classList.toggle('bg-slate-100', !selectedNow);
          badge.classList.toggle('text-slate-600', !selectedNow);
        }
        const submitBtn = document.getElementById('btn-submit-answer');
        if (submitBtn) submitBtn.disabled = ans.userChoice.length === 0;
        if (typeof triggerMicroHaptic === 'function') triggerMicroHaptic(5);
      } else {
        ans.userChoice = [origIdx];
        saveState();
        if (!state.session.isExam && state.prefs.instantGrade) submitCurrentQuestion();
        else render();
      }
    });
  });

  document.querySelectorAll('[data-elim-orig]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const ok = isTrustedOptionClick(e, btn);
      tapState.hasPointer = false;
      tapState.btn = null;
      if (!ok) { e.preventDefault(); e.stopPropagation(); return; }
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
  document.getElementById('btn-practice-lookup-concept')?.addEventListener('click', () => {
    if (typeof openConceptDrawer === 'function') {
      openConceptDrawer({ courseId: q.courseId, context: q.stem, resetStack: true });
      setTimeout(() => document.getElementById('input-drawer-term')?.focus(), 60);
    }
  });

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

  document.getElementById('btn-toggle-flag')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const r = getRecord(qid); r.flagged = !r.flagged; r.updatedAt = Date.now();
    state.records[qid] = r; saveState();
    btn.className = `uq-q-mini-btn ${r.flagged ? 'text-amber-600 bg-amber-50' : 'text-slate-400 hover:text-amber-600'}`;
    if (typeof updateNavBadges === 'function') updateNavBadges();
    showToast(r.flagged ? '已标记为存疑' : '已取消存疑', 'info');
  });
  document.getElementById('btn-toggle-wrong')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const r = getRecord(qid); r.inWrongBook = !r.inWrongBook; if (r.inWrongBook && !r.nextReviewAt) r.nextReviewAt = Date.now(); r.updatedAt = Date.now();
    state.records[qid] = r; saveState();
    btn.className = `uq-q-mini-btn ${r.inWrongBook ? 'text-rose-600 bg-rose-50' : 'text-slate-400 hover:text-rose-600'}`;
    if (typeof updateNavBadges === 'function') updateNavBadges();
    showToast(r.inWrongBook ? '已加入错题本' : '已移出错题本', 'info');
  });
  document.getElementById('btn-toggle-fav')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    const r = getRecord(qid); r.favorite = !r.favorite; r.updatedAt = Date.now();
    state.records[qid] = r; saveState();
    btn.className = `uq-q-mini-btn ${r.favorite ? 'text-amber-500 bg-amber-50' : 'text-slate-400 hover:text-amber-500'}`;
    if (typeof updateNavBadges === 'function') updateNavBadges();
    showToast(r.favorite ? '已收藏' : '已取消收藏', 'info');
  });
  document.getElementById('btn-inline-edit-q')?.addEventListener('click', () => { cancelAutoNext(); openQuestionModal(q); });

  document.getElementById('btn-open-shortcuts')?.addEventListener('click', () => { if (typeof openShortcutsModal === 'function') openShortcutsModal(); });
  document.getElementById('btn-open-shortcuts-footer')?.addEventListener('click', () => { if (typeof openShortcutsModal === 'function') openShortcutsModal(); });
  document.getElementById('btn-prev-q')?.addEventListener('click', () => goQuestion(-1));
  document.getElementById('btn-next-q')?.addEventListener('click', () => goQuestion(1));
  document.getElementById('btn-complete-session')?.addEventListener('click', () => { cancelAutoNext(); if (typeof flushPendingSave === 'function') flushPendingSave(); state.session.sessionCompleted = true; render(); if (typeof setAppScrollTop === 'function') setAppScrollTop(0, true); else window.scrollTo({ top: 0, behavior: 'smooth' }); });

  document.querySelectorAll('[data-practice-switch-type]').forEach(btn => {
    btn.addEventListener('click', () => {
      cancelAutoNext();
      const cid = btn.dataset.practiceCourse;
      const st = btn.dataset.practiceSwitchType;
      const cObj = getCourseById(cid);
      const cQs = (typeof StoreIndex !== 'undefined') ? StoreIndex.getCourseQuestions(cid) : state.questions.filter(x => x.courseId === cid);
      if (st === '__all__') {
        startSession(cQs.map(x => x.id), cObj.name, state.session.studyMode, 'course:' + cid, false);
      } else {
        const ids = cQs.filter(x => (typeof getQuestionSubType === 'function' ? getQuestionSubType(x) : '') === st).map(x => x.id);
        startSession(ids, `${cObj.name} · ${st}`, state.session.studyMode, `course:${cid}:st:${st}:false`, false);
      }
    });
  });

  document.querySelectorAll('[data-jump-idx]').forEach(btn => {
    btn.addEventListener('click', () => {
      cancelAutoNext();
      if (typeof flushPendingSave === 'function') flushPendingSave();
      state.session.index = Number(btn.dataset.jumpIdx);
      state.session.showNav = false;
      questionShownAt = Date.now();
      lastPracticeRenderAt = Date.now();
      saveState(); if (typeof setAppScrollTop === 'function') setAppScrollTop(0, false); else window.scrollTo(0, 0); render(); if (typeof setAppScrollTop === 'function') setAppScrollTop(0, false); else window.scrollTo(0, 0);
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
      if (tgt && tgt.closest && tgt.closest('input, textarea, select, pre, code, .katex-display, .katex-scroll, #scratchpad-root')) {
        swipeIgnored = true;
        return;
      }
      swipeIgnored = false;
      swipeLock = null;
      curDx = 0;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      swipeStartTime = Date.now();
    }, { passive: true });

    swipeCard.addEventListener('touchmove', e => {
      if (swipeIgnored || !e.touches || e.touches.length !== 1) return;
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;
      if (swipeLock === null) {
        if (Math.abs(dx) < 18 && Math.abs(dy) < 10) return;
        swipeLock = (Math.abs(dx) >= 24 && Math.abs(dx) > Math.abs(dy) * 1.9) ? 'h' : 'v';
        if (swipeLock === 'h') {
          swipeCard.style.willChange = 'transform, opacity';
          swipeCard.style.transition = 'none';
        }
      }
      if (swipeLock !== 'h') return;

      const atFirst = state.session.index === 0 && dx > 0;
      const atLast = state.session.index >= state.session.queue.length - 1 && dx < 0;
      curDx = (atFirst || atLast) ? dx * 0.2 : dx * 0.72;
      const op = Math.max(0.72, 1 - Math.abs(curDx) / 560);
      swipeCard.style.transform = `translate3d(${curDx}px, 0, 0)`;
      swipeCard.style.opacity = String(op);
    }, { passive: true });

    const endSwipe = () => {
      if (swipeIgnored || swipeLock !== 'h') {
        swipeLock = null;
        return;
      }
      swipeLock = null;
      lastSwipeGestureAt = Date.now();
      const dt = Date.now() - swipeStartTime;
      const canNext = curDx < 0 && state.session.index < state.session.queue.length - 1;
      const canPrev = curDx > 0 && state.session.index > 0;
      const trigger = (Math.abs(curDx) > 72 || (Math.abs(curDx) > 36 && dt < 220)) && (canNext || canPrev);

      if (trigger) {
        const dir = curDx < 0 ? 1 : -1;
        const exitX = dir > 0 ? '-24%' : '24%';
        swipeCard.style.transition = 'transform 105ms cubic-bezier(0.22, 1, 0.36, 1), opacity 105ms ease';
        swipeCard.style.transform = `translate3d(${exitX}, 0, 0)`;
        swipeCard.style.opacity = '0';
        setTimeout(() => {
          goQuestion(dir);
        }, 95);
      } else {
        swipeCard.style.transition = 'transform 220ms cubic-bezier(0.32, 0.72, 0, 1), opacity 180ms ease';
        swipeCard.style.transform = 'translate3d(0px, 0, 0)';
        swipeCard.style.opacity = '1';
        setTimeout(() => {
          if (swipeLock === null) {
            swipeCard.style.transition = '';
            swipeCard.style.transform = '';
            swipeCard.style.willChange = '';
          }
        }, 230);
      }
    };

    swipeCard.addEventListener('touchend', endSwipe, { passive: true });
    swipeCard.addEventListener('touchcancel', endSwipe, { passive: true });
  }
}
