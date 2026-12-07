// ==================== Retina 高清压感演草板（支持 Apple Pencil 防误触 + 按题独立记忆草稿） ====================

let scratchColor = '#1e293b';
let scratchEraser = false;
let currentScratchQid = '__global__';
const MAX_SCRATCH_CACHE = 35;
const scratchMap = new Map(); // qid -> Array<{ color, eraser, points: [{x, y, w}] }>

function getActiveStrokes() {
  const key = currentScratchQid || '__global__';
  if (!scratchMap.has(key)) {
    if (scratchMap.size >= MAX_SCRATCH_CACHE) {
      const oldestKey = scratchMap.keys().next().value;
      scratchMap.delete(oldestKey);
    }
    scratchMap.set(key, []);
  }
  return scratchMap.get(key);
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

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const strokes = getActiveStrokes();
  for (const st of strokes) {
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

  const getPt = e => {
    const rect = canvas.getBoundingClientRect();
    const pressure = (e.pointerType === 'pen' && e.pressure > 0) ? e.pressure : 0.5;
    const baseW = scratchEraser ? 22 : Math.max(1.4, Math.min(5.2, 1.3 + pressure * 3.4));
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, w: baseW };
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
    const prevStrokesLen = getActiveStrokes().length;
    const dpr = syncCanvasHiDPI(canvas);
    if (prevStrokesLen > 0) redrawScratchCanvas(canvas);

    drawing = true;
    activePointerId = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    const pt = getPt(e);
    currentStroke = { color: scratchColor, eraser: scratchEraser, points: [pt] };
    getActiveStrokes().push(currentStroke);

    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalCompositeOperation = currentStroke.eraser ? 'destination-out' : 'source-over';
    ctx.strokeStyle = currentStroke.eraser ? 'rgba(0,0,0,1)' : getInkColor(currentStroke.color);

    for (const ev of events) {
      const pt = getPt(ev);
      const prev = currentStroke.points[currentStroke.points.length - 1];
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
  };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);
}

function undoScratchStroke() {
  const strokes = getActiveStrokes();
  if (!strokes.length) return;
  strokes.pop();
  redrawAllScratchCanvases();
}

function clearScratchStrokes() {
  scratchMap.set(currentScratchQid || '__global__', []);
  redrawAllScratchCanvases();
}

window.addEventListener('resize', () => {
  redrawAllScratchCanvases();
});
