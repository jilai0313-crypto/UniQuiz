// ==================== Retina 高清压感演草板（等比自适应防裁切 + IndexedDB 持久化 + Apple Pencil 防误触） ====================

let scratchColor = '#1e293b';
let scratchEraser = false;
let currentScratchQid = '__global__';
const MAX_SCRATCH_CACHE = 35;
// qid -> { baseW: number, baseH: number, strokes: Array<{ color, eraser, points: [{x, y, w}] }> }
const scratchMap = new Map();

function getScratchStorageKey() {
  const email = (typeof state !== 'undefined' && state.auth && state.auth.email)
    ? state.auth.email.toLowerCase()
    : '';
  return email ? `${SCRATCHPAD_STORAGE_KEY}__u_${email}` : SCRATCHPAD_STORAGE_KEY;
}

function normalizeBoardRecord(raw) {
  if (Array.isArray(raw)) {
    return { baseW: 640, baseH: 420, strokes: raw };
  }
  if (raw && typeof raw === 'object' && Array.isArray(raw.strokes)) {
    return {
      baseW: Math.max(200, Number(raw.baseW) || 640),
      baseH: Math.max(180, Number(raw.baseH) || 420),
      strokes: raw.strokes
    };
  }
  return { baseW: 0, baseH: 0, strokes: [] };
}

function persistScratchpadNow() {
  if (typeof kvSet !== 'function') return;
  const entries = [];
  for (const [qid, board] of scratchMap.entries()) {
    if (board && Array.isArray(board.strokes) && board.strokes.length > 0) {
      entries.push([qid, { baseW: board.baseW, baseH: board.baseH, strokes: board.strokes }]);
    }
  }
  // 仅持久化最近有笔迹的 MAX_SCRATCH_CACHE 道题
  const trimmed = entries.slice(-MAX_SCRATCH_CACHE);
  kvSet(getScratchStorageKey(), { version: 2, items: trimmed });
}

const scheduleScratchpadSave = typeof createDebounced === 'function'
  ? createDebounced(persistScratchpadNow, 350)
  : (() => {
      let t = null;
      const fn = () => { clearTimeout(t); t = setTimeout(persistScratchpadNow, 350); };
      fn.flush = () => { if (t) { clearTimeout(t); t = null; persistScratchpadNow(); } };
      fn.cancel = () => { if (t) { clearTimeout(t); t = null; } };
      return fn;
    })();

function loadScratchpadFromStorage() {
  if (typeof kvGet !== 'function') return;
  scratchMap.clear();
  try {
    const raw = kvGet(getScratchStorageKey());
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const items = Array.isArray(parsed && parsed.items) ? parsed.items : [];
    items.slice(-MAX_SCRATCH_CACHE).forEach(pair => {
      if (Array.isArray(pair) && pair[0]) {
        const board = normalizeBoardRecord(pair[1]);
        if (board.strokes.length > 0) scratchMap.set(String(pair[0]), board);
      }
    });
  } catch (e) {}
}

function flushScratchpadStorage() {
  if (scheduleScratchpadSave && typeof scheduleScratchpadSave.flush === 'function') {
    scheduleScratchpadSave.flush();
  }
}

function getActiveBoard() {
  const key = currentScratchQid || '__global__';
  if (!scratchMap.has(key)) {
    if (scratchMap.size >= MAX_SCRATCH_CACHE) {
      const oldestKey = scratchMap.keys().next().value;
      scratchMap.delete(oldestKey);
    }
    scratchMap.set(key, { baseW: 0, baseH: 0, strokes: [] });
  }
  return scratchMap.get(key);
}

function getActiveStrokes() {
  return getActiveBoard().strokes;
}

function setActiveScratchQuestion(qid) {
  const nextKey = qid || '__global__';
  if (currentScratchQid !== nextKey) {
    currentScratchQid = nextKey;
    // LRU 刷新访问顺序
    if (scratchMap.has(nextKey)) {
      const val = scratchMap.get(nextKey);
      scratchMap.delete(nextKey);
      scratchMap.set(nextKey, val);
    }
  }
}

function getInkColor(hex) {
  if (hex === '#1e293b' && document.documentElement.classList.contains('dark')) return '#e2e8f0';
  return hex;
}

// 计算逻辑画板到当前物理 CSS 视口的等比居中变换矩阵（1:1 比例不变形、分屏/弹窗切换与旋转屏幕零裁切）
function computeBoardTransform(board, cssW, cssH) {
  if (!board || !board.strokes || board.strokes.length === 0 || !board.baseW || !board.baseH) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }
  let minX = 0;
  let minY = 0;
  let maxX = board.baseW;
  let maxY = board.baseH;

  for (const st of board.strokes) {
    if (!st.points) continue;
    for (const p of st.points) {
      const pad = (p.w || 3) * 0.6;
      if (p.x - pad < minX) minX = p.x - pad;
      if (p.y - pad < minY) minY = p.y - pad;
      if (p.x + pad > maxX) maxX = p.x + pad;
      if (p.y + pad > maxY) maxY = p.y + pad;
    }
  }

  const boxW = Math.max(120, maxX - minX);
  const boxH = Math.max(120, maxY - minY);
  if (Math.abs(boxW - cssW) < 2 && Math.abs(boxH - cssH) < 2 && minX === 0 && minY === 0) {
    return { scale: 1, offsetX: 0, offsetY: 0 };
  }

  const scale = Math.min(cssW / boxW, cssH / boxH);
  const offsetX = (cssW - boxW * scale) / 2 - minX * scale;
  const offsetY = (cssH - boxH * scale) / 2 - minY * scale;
  return { scale, offsetX, offsetY };
}

// 按设备像素比（devicePixelRatio）缩放物理画布，彻底解决 iPad Retina 屏写字发虚锯齿问题
function syncCanvasHiDPI(canvas) {
  if (!canvas) return 1;
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(280, Math.round(rect.width));
  const cssH = Math.max(260, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  canvas.dataset.dpr = String(dpr);
  canvas.dataset.cssW = String(cssW);
  canvas.dataset.cssH = String(cssH);
  return dpr;
}

function redrawScratchCanvas(canvas) {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  const dpr = syncCanvasHiDPI(canvas);
  const cssW = Number(canvas.dataset.cssW) || rect.width;
  const cssH = Number(canvas.dataset.cssH) || rect.height;

  const board = getActiveBoard();
  const xf = computeBoardTransform(board, cssW, cssH);

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  ctx.setTransform(dpr * xf.scale, 0, 0, dpr * xf.scale, dpr * xf.offsetX, dpr * xf.offsetY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const st of board.strokes) {
    if (!st.points || st.points.length < 1) continue;
    ctx.save();
    ctx.globalCompositeOperation = st.eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = st.eraser ? 'rgba(0,0,0,1)' : getInkColor(st.color);
    if (st.points.length === 1) {
      const p0 = st.points[0];
      ctx.beginPath();
      ctx.fillStyle = st.eraser ? 'rgba(0,0,0,1)' : getInkColor(st.color);
      ctx.arc(p0.x, p0.y, (p0.w || 2.5) / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (let i = 1; i < st.points.length; i++) {
        const p0 = st.points[i - 1], p1 = st.points[i];
        ctx.beginPath();
        ctx.lineWidth = p1.w || (st.eraser ? 20 : 2.4);
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}

function redrawAllScratchCanvases() {
  redrawScratchCanvas(document.getElementById('scratchpad-canvas'));
  redrawScratchCanvas(document.getElementById('split-scratch-canvas'));
}

function bindPointerCanvas(canvas, getPencilOnlyPref) {
  if (!canvas || canvas.dataset.boundPointer === '1') return;
  canvas.dataset.boundPointer = '1';
  let drawing = false;
  let activePointerId = null;
  let currentStroke = null;
  let activeXf = { scale: 1, offsetX: 0, offsetY: 0 };

  const getPt = e => {
    const rect = canvas.getBoundingClientRect();
    const pressure = (e.pointerType === 'pen' && e.pressure > 0) ? e.pressure : 0.5;
    const screenW = scratchEraser ? 22 : Math.max(1.4, Math.min(5.2, 1.3 + pressure * 3.4));
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const sc = activeXf.scale || 1;
    return {
      x: Number(((sx - activeXf.offsetX) / sc).toFixed(1)),
      y: Number(((sy - activeXf.offsetY) / sc).toFixed(1)),
      w: Number((screenW / sc).toFixed(2))
    };
  };

  // 阻止 iPadOS Safari 随手写（Scribble）蓝框选词与长按菜单
  canvas.addEventListener('touchstart', e => { e.preventDefault(); }, { passive: false });
  canvas.addEventListener('touchmove', e => { e.preventDefault(); }, { passive: false });
  canvas.addEventListener('selectstart', e => { e.preventDefault(); });
  canvas.addEventListener('contextmenu', e => { e.preventDefault(); });

  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    try {
      const sel = window.getSelection && window.getSelection();
      if (sel && sel.removeAllRanges) sel.removeAllRanges();
    } catch (err) {}
    if (typeof getPencilOnlyPref === 'function' && getPencilOnlyPref() && e.pointerType === 'touch') {
      return; // 防误触：仅响应触控笔或鼠标
    }
    const board = getActiveBoard();
    const prevStrokesLen = board.strokes.length;
    const dpr = syncCanvasHiDPI(canvas);
    const cssW = Number(canvas.dataset.cssW) || canvas.getBoundingClientRect().width;
    const cssH = Number(canvas.dataset.cssH) || canvas.getBoundingClientRect().height;

    if (prevStrokesLen === 0) {
      board.baseW = cssW;
      board.baseH = cssH;
    } else {
      redrawScratchCanvas(canvas);
    }
    activeXf = computeBoardTransform(board, cssW, cssH);

    drawing = true;
    activePointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    const pt = getPt(e);
    currentStroke = { color: scratchColor, eraser: scratchEraser, points: [pt] };
    board.strokes.push(currentStroke);

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.setTransform(dpr * activeXf.scale, 0, 0, dpr * activeXf.scale, dpr * activeXf.offsetX, dpr * activeXf.offsetY);
    ctx.globalCompositeOperation = currentStroke.eraser ? 'destination-out' : 'source-over';
    ctx.fillStyle = currentStroke.eraser ? 'rgba(0,0,0,1)' : getInkColor(currentStroke.color);
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  canvas.addEventListener('pointermove', e => {
    if (!drawing || e.pointerId !== activePointerId || !currentStroke) return;
    e.preventDefault();
    const dpr = Number(canvas.dataset.dpr) || Math.min(window.devicePixelRatio || 1, 3);
    // 利用 getCoalescedEvents 获取 Apple Pencil 高刷采样点，曲线更顺滑
    const events = (typeof e.getCoalescedEvents === 'function') ? e.getCoalescedEvents() : [e];
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.setTransform(dpr * activeXf.scale, 0, 0, dpr * activeXf.scale, dpr * activeXf.offsetX, dpr * activeXf.offsetY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = currentStroke.eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = currentStroke.eraser ? 'rgba(0,0,0,1)' : getInkColor(currentStroke.color);

    const minStep = 0.2 / (activeXf.scale || 1);
    for (const ev of events) {
      const pt = getPt(ev);
      const prev = currentStroke.points[currentStroke.points.length - 1];
      if (prev && Math.hypot(pt.x - prev.x, pt.y - prev.y) < minStep) continue;
      currentStroke.points.push(pt);
      ctx.lineWidth = pt.w;
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    }
    ctx.restore();
  });

  const endStroke = e => {
    if (!drawing || (e.pointerId !== undefined && e.pointerId !== activePointerId)) return;
    drawing = false;
    activePointerId = null;
    currentStroke = null;
    scheduleScratchpadSave();
  };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
}

function undoScratchStroke() {
  const strokes = getActiveStrokes();
  if (!strokes.length) return;
  strokes.pop();
  redrawAllScratchCanvases();
  scheduleScratchpadSave();
}

function clearScratchStrokes() {
  scratchMap.set(currentScratchQid || '__global__', { baseW: 0, baseH: 0, strokes: [] });
  redrawAllScratchCanvases();
  scheduleScratchpadSave();
}

window.addEventListener('resize', () => {
  redrawAllScratchCanvases();
});
