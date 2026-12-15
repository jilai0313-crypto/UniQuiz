// ==================== 通用常量、安全转义、公式保护富文本引擎与沙箱控制器 ====================

const STORAGE_KEY = 'uniquiz_v1_state_2026'; // 兼容旧版单包存储键（启动时自动迁移至读写分离双键）
const BANKS_STORAGE_KEY = 'uniquiz_v5_banks_2026';
const PROGRESS_STORAGE_KEY = 'uniquiz_v5_prog_2026';
const SCRATCHPAD_STORAGE_KEY = 'uniquiz_v5_scratch_2026';
const AUTH_KEY = 'uniquiz_v1_auth_2026';
const LOCAL_ACCOUNTS_KEY = 'uniquiz_v1_local_accounts_2026';
const CLOUD_CFG_KEY = 'uniquiz_v1_cloud_cfg_2026';
const AI_CFG_KEY = 'uniquiz_v5_ai_cfg_2026';
const DIRTY_SYNC_KEY = 'uniquiz_v5_dirty_sync_2026';

// 默认公开的 Supabase URL 与 Anon Key（可通过云端配置弹窗覆盖）
const DEFAULT_SUPABASE_URL = 'https://asqzjbrawkujzwbmoqyj.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_PkJ9CLllZOWN8ovkET1cCA_K-Xle1wN';

// 管理员账号白名单（支持完整邮箱或 6 位以上邮箱前缀，仅管理员登录后可见「管理与监控」与云端配置）
const ADMIN_EMAILS = ['2257482'];

function isAdminUser() {
  const email = String((typeof state !== 'undefined' && state.auth && state.auth.email) || '').trim().toLowerCase();
  if (!email) return false;
  return ADMIN_EMAILS.some(entry => {
    const a = String(entry || '').trim().toLowerCase();
    if (!a) return false;
    return a.includes('@') ? email === a : (a.length >= 6 && email.startsWith(a));
  });
}

const TYPE_META = {
  single_choice: { label: '单选题', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  multi_choice:  { label: '多选题', color: 'bg-violet-50 text-violet-700 border-violet-200' },
  true_false:    { label: '判断题', color: 'bg-amber-50 text-amber-700 border-amber-200' },
  fill_blank:    { label: '填空题', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  short_answer:  { label: '简答题', color: 'bg-rose-50 text-rose-700 border-rose-200' }
};

const SAMPLE_TEMPLATE_BUNDLE = {
  course: {
    id: 'c_demo_sample',
    name: '示例课程（如何导入题库）',
    category: '公共基础课',
    examDate: '2026-12-30',
    color: 'indigo'
  },
  questions: [
    {
      id: 'demo_1',
      courseId: 'c_demo_sample',
      chapter: '第一章 导入格式演示',
      source: '格式示例',
      type: 'single_choice',
      module: 'choice',
      stem: '在 UniQuiz V5 中，如何将新课程题库一键同步到你的 iPhone、iPad、安卓手机和电脑？',
      options: [
        '必须手动把文件传到每台设备',
        '在任意一台已登录设备的「题库 → JSON 导入」上传 .json 文件或用「AI 智能导题」即可自动云同步',
        '只能用电脑端查看，手机无法同步',
        '每次刷题前需要重新导入'
      ],
      answer: [1],
      keyPoints: [],
      tags: ['使用指引'],
      analysis: '上传 .json 或使用 AI 导题后会自动建课并按版本号增量同步至你的个人云端（同时缓存在本机 IndexedDB 支持大容量离线刷题）；还可以设置 6 位分享码或班级码共享给同班同学。',
      note: ''
    },
    {
      id: 'demo_2',
      courseId: 'c_demo_sample',
      chapter: '第一章 导入格式演示',
      source: '格式示例',
      type: 'short_answer',
      module: 'other',
      stem: '简述 UniQuiz V5 共享题库与个人进度的隔离机制。',
      options: [],
      answer: ['题库内容按课程独立存储在 course_banks 表中（创建者可凭分享码或班级码共享，同学只读订阅并可克隆为私有副本）；每个人的刷题记录、错题本和个人笔记完全私有，保存在各自设备本地缓存与个人进度表中。'],
      keyPoints: ['题库按课独立存储、支持分享码/班级码只读订阅与按版本增量拉取', '个人刷题记录、错题本、笔记完全私有且本地离线可用'],
      tags: ['架构说明'],
      analysis: '这样既能让全班同学同步同一套公共课并自动接收纠错更新，又保证每个人的私人科目和刷题记录互不干扰。',
      note: ''
    }
  ]
};

// HTML 安全转义（含单双引号）
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// 图片地址白名单清洗，彻底封堵共享题库中的 <img src="x" onerror="..."> 存储型 XSS
function sanitizeImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  // 仅允许光栅图 Base64 Data URL（禁止 image/svg+xml 携带脚本）
  if (/^data:image\/(png|jpe?g|webp|gif|bmp);base64,[a-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed.replace(/\s+/g, '');
  }
  // 允许标准 https/http URL，且不含引号、尖括号与空白字符
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return trimmed;
  }
  // 允许同源相对静态图片路径
  if (/^\.?\/[a-z0-9_\-./]+\.(png|jpe?g|webp|gif|bmp)$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

/**
 * 富文本安全渲染管线：
 * 1. 先提取保护多行代码块与行内代码（不被公式、填空、Markdown 误伤）
 * 2. 提取保护 $$...$$ 与 $...$ LaTeX 公式（防止公式内的 *、**、换行、<、>、{{}} 被破坏）
 * 3. 若为填空题（传入 blankReplacer），仅在普通题干文本区替换 {{blank}} 为输入框
 * 4. HTML 转义、加粗、否定陷阱词高亮、换行转 <br>
 * 5. 按序无损还原所有占位符
 */
function renderRichText(text, highlightNegatives = false, blankReplacer = null) {
  if (!text) return '';
  let s = String(text).replace(/\r\n?/g, '\n').trim();
  if (!s) return '';

  const codeBlocks = [];
  s = s.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre><code>${escapeHtml(code.trimEnd())}</code></pre>`);
    return `\n@@UQ_CB_${idx}@@\n`;
  });

  const inlineCodes = [];
  s = s.replace(/`([^`\n]+)`/g, (_, code) => {
    const idx = inlineCodes.length;
    inlineCodes.push(`<code>${escapeHtml(code)}</code>`);
    return `@@UQ_IC_${idx}@@`;
  });

  const displayMaths = [];
  s = s.replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (_, m1, m2) => {
    const math = (m1 !== undefined ? m1 : m2).trim();
    const idx = displayMaths.length;
    displayMaths.push(`$$${escapeHtml(math)}$$`);
    return `\n@@UQ_DM_${idx}@@\n`;
  });

  const inlineMaths = [];
  s = s.replace(/\\\(([\s\S]+?)\\\)|\$(?!\$)((?:\\\$|[^$\n])+?)\$/g, (_, m1, m2) => {
    const math = (m1 !== undefined ? m1 : m2).trim();
    const idx = inlineMaths.length;
    inlineMaths.push(`$${escapeHtml(math)}$`);
    return `@@UQ_IM_${idx}@@`;
  });

  const blankInputs = [];
  if (typeof blankReplacer === 'function') {
    let blankIdx = 0;
    s = s.replace(/\{\{([^}]+)\}\}/g, (_, placeholder) => {
      const idx = blankInputs.length;
      blankInputs.push(blankReplacer(blankIdx++, placeholder));
      return `@@UQ_BL_${idx}@@`;
    });
  }

  const formatInline = (line) => {
    let out = escapeHtml(line);
    out = out.replace(/\*\*(?!\s)([^*\n]+?)(?<!\s)\*\*/g, '<strong class="font-semibold text-slate-900">$1</strong>');
    if (highlightNegatives) {
      out = out.replace(/(错误的是|不正确的是|说法不正确|描述错误|不可能|不属于|不能正确|不是有效|无法|不能够)/g, '<span class="neg-kw">$1</span>');
    }
    return out;
  };

  const hasMultilineOrBlock = /\n|^\s*(?:#{1,4}\s+|(?:-{3,}|_{3,}|\*{3,})\s*$|>\s?|[-*•]\s+)/m.test(s);

  let html = '';
  if (!hasMultilineOrBlock) {
    html = formatInline(s);
  } else {
    const rawLines = s.split('\n');
    const tokens = [];
    for (let i = 0; i < rawLines.length; i++) {
      const trimmed = rawLines[i].trim();
      if (!trimmed) {
        if (tokens.length && tokens[tokens.length - 1].type !== 'blank') {
          tokens.push({ type: 'blank' });
        }
        continue;
      }
      if (/^@@UQ_(?:CB|DM)_\d+@@$/.test(trimmed)) {
        tokens.push({ type: 'block_placeholder', raw: trimmed });
        continue;
      }
      if (/^(?:-{3,}|_{3,}|\*{3,})$/.test(trimmed)) {
        tokens.push({ type: 'hr' });
        continue;
      }
      const hMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
      if (hMatch) {
        tokens.push({ type: 'heading', text: hMatch[1].replace(/\s*#+\s*$/, '') });
        continue;
      }
      const qMatch = trimmed.match(/^>\s?(.*)$/);
      if (qMatch) {
        if (tokens.length && tokens[tokens.length - 1].type === 'quote') {
          tokens[tokens.length - 1].lines.push(qMatch[1]);
        } else {
          tokens.push({ type: 'quote', lines: [qMatch[1]] });
        }
        continue;
      }
      const liMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (liMatch) {
        tokens.push({ type: 'li', text: liMatch[1] });
        continue;
      }
      const olMatch = trimmed.match(/^(\d+)[.、]\s+(.+)$/);
      if (olMatch && trimmed.length > 4) {
        tokens.push({ type: 'ol', num: olMatch[1], text: olMatch[2] });
        continue;
      }
      tokens.push({ type: 'p', text: trimmed });
    }

    const parts = [];
    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      if (tk.type === 'blank') {
        const prev = tokens[i - 1];
        const next = tokens[i + 1];
        if (!prev || !next) continue;
        if (prev.type === 'p' && next.type === 'p') {
          parts.push('<div class="uq-md-gap"></div>');
        }
        continue;
      }
      if (tk.type === 'hr') {
        if (parts.length && i < tokens.length - 1) parts.push('<div class="uq-md-hr"></div>');
      } else if (tk.type === 'heading') {
        parts.push(`<div class="uq-md-h">${formatInline(tk.text)}</div>`);
      } else if (tk.type === 'quote') {
        const inner = tk.lines.filter(Boolean).map(l => formatInline(l)).join('<br>');
        if (inner) parts.push(`<div class="uq-md-quote">${inner}</div>`);
      } else if (tk.type === 'li') {
        parts.push(`<div class="uq-md-li"><span class="uq-md-dot">•</span><span class="uq-md-li-body">${formatInline(tk.text)}</span></div>`);
      } else if (tk.type === 'ol') {
        parts.push(`<div class="uq-md-li"><span class="uq-md-num">${escapeHtml(tk.num)}.</span><span class="uq-md-li-body">${formatInline(tk.text)}</span></div>`);
      } else if (tk.type === 'block_placeholder') {
        parts.push(tk.raw);
      } else {
        parts.push(`<div class="uq-md-p">${formatInline(tk.text)}</div>`);
      }
    }
    html = parts.join('');
  }

  html = html.replace(/@@UQ_BL_(\d+)@@/g, (_, i) => blankInputs[Number(i)]);
  html = html.replace(/@@UQ_IM_(\d+)@@/g, (_, i) => inlineMaths[Number(i)]);
  html = html.replace(/@@UQ_DM_(\d+)@@/g, (_, i) => displayMaths[Number(i)]);
  html = html.replace(/@@UQ_IC_(\d+)@@/g, (_, i) => inlineCodes[Number(i)]);
  html = html.replace(/@@UQ_CB_(\d+)@@/g, (_, i) => codeBlocks[Number(i)]);
  return html;
}

function renderMathIn(el) {
  if (!el || typeof window.renderMathInElement !== 'function') return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '\\[', right: '\\]', display: true },
        { left: '$', right: '$', display: false },
        { left: '\\(', right: '\\)', display: false }
      ],
      ignoredTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code', 'input'],
      throwOnError: false
    });
    fitOverflowingKatex(el);
  } catch (e) {}
}

function fitOverflowingKatex(root, isRetry) {
  if (!root || !root.querySelectorAll) return;
  const nodes = root.querySelectorAll('.katex');
  if (!nodes.length) return;
  let needRetry = false;

  nodes.forEach((kEl) => {
    if (kEl.closest('.katex-display') || kEl.dataset.uqFitted === '1') return;
    const container = kEl.closest('.rich-content') || kEl.parentElement;
    if (!container) return;
    const maxW = container.clientWidth;
    if (!maxW || maxW < 40) {
      needRetry = true;
      return;
    }

    const cRect = container.getBoundingClientRect();
    const kRect = kEl.getBoundingClientRect();
    if (kRect.width <= maxW + 1 && kRect.right <= cRect.right + 1) {
      kEl.dataset.uqFitted = '1';
      return;
    }

    const htmlNode = kEl.querySelector('.katex-html');
    if (htmlNode) {
      const injectBreaks = (ignoreParens) => {
        const bases = htmlNode.querySelectorAll(':scope > .base');
        bases.forEach((base) => {
          let parenDepth = 0;
          Array.from(base.children).forEach((ch) => {
            const txt = (ch.textContent || '').trim();
            if (ch.classList.contains('mopen') && (txt === '(' || txt === '[')) parenDepth++;
            else if (ch.classList.contains('mclose') && (txt === ')' || txt === ']')) parenDepth = Math.max(0, parenDepth - 1);
            const isBreak = ch.classList.contains('mpunct') || ch.classList.contains('mrel') || ch.classList.contains('mbin');
            if (isBreak && (ignoreParens || parenDepth === 0)) {
              if (!ch.nextSibling || ch.nextSibling.nodeName !== 'WBR') {
                ch.insertAdjacentElement('afterend', document.createElement('wbr'));
              }
            }
          });
        });
      };

      kEl.classList.add('katex-wrap');
      injectBreaks(false);
      let r1 = kEl.getBoundingClientRect();
      if (r1.width > maxW + 1 || r1.right > cRect.right + 1) {
        injectBreaks(true);
      }
    }

    const r2 = kEl.getBoundingClientRect();
    if (r2.width > maxW + 1 || r2.right > cRect.right + 1 || kEl.scrollWidth > maxW + 1) {
      kEl.classList.remove('katex-wrap');
      kEl.classList.add('katex-scroll');
    }
    kEl.dataset.uqFitted = '1';
  });

  if (needRetry && !isRetry && typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => fitOverflowingKatex(root, true));
  }
}

// 宽容填空判分标准化（全角转半角、统一中英文标点与引号、忽略多余空格）
function normalizeBlank(val) {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0))
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/（/g, '(').replace(/）/g, ')')
    .replace(/【/g, '[').replace(/】/g, ']')
    .replace(/，/g, ',').replace(/：/g, ':').replace(/；/g, ';')
    .replace(/\s+/g, '');
}

function uid(prefix) {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

function todayKey(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const target = new Date(dateStr + 'T00:00:00');
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  if (isNaN(target.getTime())) return null;
  return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
}

function formatSec(sec) {
  const safe = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(safe / 60);
  const r = safe % 60;
  return String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
}

function formatSrsInterval(intervalDays) {
  const d = Number(intervalDays);
  if (!Number.isFinite(d) || d <= 0) return '今日内';
  if (d < 1) {
    const hours = Math.max(1, Math.round(d * 24));
    return `${hours} 小时后`;
  }
  return Number.isInteger(d) ? `${d} 天后` : `${Number(d.toFixed(1))} 天后`;
}

// 支持 flush() 立即落盘与 cancel() 取消的防抖包装器（切题、交卷、页面隐藏前零丢字）
function createDebounced(fn, waitMs = 300) {
  let timer = null;
  let lastArgs = null;
  const debounced = function (...args) {
    lastArgs = args;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const a = lastArgs;
      lastArgs = null;
      fn(...(a || []));
    }, waitMs);
  };
  debounced.flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
      const a = lastArgs;
      lastArgs = null;
      fn(...(a || []));
    }
  };
  debounced.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
      lastArgs = null;
    }
  };
  return debounced;
}

// 旧版兼容哈希（仅用于校验并平滑迁移老版本机账号）
function simpleHash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

// 基于 Web Crypto SHA-256 的本机账号密码安全哈希（非 HTTPS 环境自动回退）
async function hashPasswordSecure(email, password) {
  const normalized = `uniquiz_v5_local_auth::${String(email || '').trim().toLowerCase()}::${String(password || '')}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    try {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(normalized));
      const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      return 'sha256:' + hex;
    } catch (e) {}
  }
  return simpleHash(`${String(email || '').trim().toLowerCase()}::${String(password || '')}`);
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const colors = {
    info: 'bg-slate-900 text-white',
    success: 'bg-emerald-600 text-white',
    error: 'bg-rose-600 text-white'
  };
  const div = document.createElement('div');
  div.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-sm font-medium flex items-center gap-2 fade-in ${colors[type] || colors.info}`;
  div.textContent = msg;
  container.appendChild(div);
  setTimeout(() => {
    div.style.opacity = '0';
    div.style.transition = 'opacity 0.2s';
    setTimeout(() => div.remove(), 220);
  }, 2400);
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('已复制到剪贴板', 'success');
  } catch (e) {
    showToast('复制失败，请手动选中复制', 'error');
  }
  ta.remove();
}

function copyText(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast('已复制到剪贴板', 'success'))
      .catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => reject(new Error('图片读取失败'));
      img.src = ev.target.result;
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

// ==================== Python 沙箱管理器（Worker 隔离 + 一键强杀死循环） ====================
function sanitizePythonCode(raw) {
  return String(raw || '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/（/g, '(').replace(/）/g, ')')
    .replace(/，/g, ',').replace(/：/g, ':');
}

function extractPythonCodeFromQuestion(q) {
  const m = (q.stem || '').match(/```(?:python)?\r?\n([\s\S]*?)```/);
  if (m) return sanitizePythonCode(m[1].trim());
  const lines = (q.stem || '').split('\n').slice(1).filter(l => l.trim());
  if (lines.length) return sanitizePythonCode(lines.join('\n'));
  return '# 在这里输入或修改 Python 代码实跑验证\nprint("Hello UniQuiz!")';
}

const PY_WORKER_FALLBACK_SRC = `
let pyodide = null;
async function ensurePy() {
  if (pyodide) return pyodide;
  const urls = ['https://cdn.jsdelivr.net/pyodide/v0.26.4/full/', 'https://fastly.jsdelivr.net/pyodide/v0.26.4/full/'];
  let err = null;
  for (const u of urls) {
    try { if (typeof self.loadPyodide !== 'function') importScripts(u + 'pyodide.js'); pyodide = await self.loadPyodide({ indexURL: u }); return pyodide; }
    catch (e) { err = e; }
  }
  throw err || new Error('无法加载 Pyodide');
}
self.onmessage = async (ev) => {
  const { id, code } = ev.data || {};
  try {
    self.postMessage({ id, type: 'status', output: pyodide ? '正在运行 Python 代码...' : '首次运行正在后台线程加载 Python 3 引擎...' });
    const py = await ensurePy();
    let buf = '';
    py.setStdout({ batched: t => { buf += t + '\\n'; } });
    py.setStderr({ batched: t => { buf += '[Error] ' + t + '\\n'; } });
    const res = await py.runPythonAsync(String(code || ''));
    if (!buf.trim() && res !== undefined && res !== null) buf = String(res);
    self.postMessage({ id, type: 'done', output: buf.trim() || '(执行完成，无 print 输出)' });
  } catch (e) {
    self.postMessage({ id, type: 'error', output: '运行出错：\\n' + (e.message || String(e)) });
  }
};
`;

const PySandbox = {
  worker: null,
  reqId: 0,
  timeoutTimer: null,

  createWorker() {
    if (this.worker) return this.worker;
    try {
      this.worker = new Worker('./js/py-worker.js');
    } catch (e) {
      // file:// 本地直接双击打开时的兼容降级方案
      const blob = new Blob([PY_WORKER_FALLBACK_SRC], { type: 'application/javascript' });
      this.worker = new Worker(URL.createObjectURL(blob));
    }
    return this.worker;
  },

  run(rawCode, onStateChange) {
    const code = sanitizePythonCode(rawCode);
    const currentId = ++this.reqId;
    const w = this.createWorker();
    clearTimeout(this.timeoutTimer);

    onStateChange({ running: true, output: '正在启动后台沙箱...' });

    // 15 秒超时提醒（若是首次加载引擎需要下载，给足 35 秒；已加载后 12 秒未返回提示可能死循环）
    const timeoutMs = this._loadedOnce ? 12000 : 40000;
    this.timeoutTimer = setTimeout(() => {
      if (this.reqId === currentId) {
        this.terminate();
        onStateChange({
          running: false,
          output: '⚠️ 执行超时已自动强行终止（请检查代码中是否存在 while True 死循环或网络阻塞）。'
        });
      }
    }, timeoutMs);

    w.onmessage = (ev) => {
      const msg = ev.data || {};
      if (msg.id !== currentId) return;
      if (msg.type === 'status') {
        onStateChange({ running: true, output: msg.output });
      } else {
        this._loadedOnce = true;
        clearTimeout(this.timeoutTimer);
        onStateChange({ running: false, output: msg.output });
      }
    };

    w.onerror = (err) => {
      if (this.reqId !== currentId) return;
      clearTimeout(this.timeoutTimer);
      this.terminate();
      onStateChange({
        running: false,
        output: '沙箱进程异常：' + (err && err.message ? err.message : '请检查网络后重试')
      });
    };

    w.postMessage({ id: currentId, code });
  },

  terminate() {
    clearTimeout(this.timeoutTimer);
    this.reqId += 1;
    if (this.worker) {
      try { this.worker.terminate(); } catch (e) {}
      this.worker = null;
    }
    this._loadedOnce = false;
  }
};

function isCodingQuestion(q, course) {
  if (!q) return false;
  const cid = (q.courseId || '').toLowerCase();
  const cname = ((course && course.name) || '').toLowerCase();
  const stem = q.stem || '';
  // 1. 课程维度：仅编程/程序设计/数据结构/算法类课程，或用户明确归类为“编程与计算机”
  if (course && (course.toolPreset === 'code' || course.category === '编程与计算机' || course.discipline === '计算机与编程')) {
    if (!/数据库|计算机网络|组成原理|软件工程/.test(cname)) return true;
  }
  if (/^(c_python|c_clang|c_cpp|c_java|c_ds)$/.test(cid) || cid.includes('python') || cid.includes('cpp')) return true;
  if (/python|c语言|c\+\+|cpp|程序设计|数据结构|算法|java|javascript|typescript|编程/.test(cname)) return true;
  // 2. 题目维度：题干明确包含代码块或 Python/C 语法特征时按需出现
  if (/```(?:python|py|c|cpp|c\+\+|java|js)?\s*[\r\n]/i.test(stem)) return true;
  return /(^|\n)\s*(def\s+\w+|#include\s*<|int\s+main\s*\()|\b(print\(|printf\(|scanf\()/.test(stem);
}

function detectQuestionCodeLang(q, course) {
  const cname = ((course && course.name) || '').toLowerCase();
  const stem = q && q.stem ? q.stem : '';
  if (/#include|printf\s*\(|scanf\s*\(|int\s+main\s*\(/i.test(stem)) return 'c';
  if (/c语言|c\+\+|cpp/.test(cname) && !/python/.test(cname)) return 'c';
  return 'python';
}

function extractCodeFromQuestion(q, lang) {
  if (!q) return '';
  const stem = q.stem || '';
  const fenced = stem.match(/```(?:python|py|c|cpp)?\n([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const lines = stem.split('\n').filter(l => {
    const t = l.trim();
    if (!t) return false;
    if (lang === 'c') {
      return /^#include|^int |^void |^char |^float |^double |^for\s*\(|^while\s*\(|^if\s*\(|^return |^printf|^scanf|[;{}]$/.test(t);
    }
    return /^(def |class |import |from |for |while |if |elif |else:|return |print\(|[a-zA-Z_][a-zA-Z0-9_]*\s*=)/.test(t);
  });
  if (lines.length) return lines.join('\n');
  return lang === 'c'
    ? '#include <stdio.h>\nint main() {\n    printf("Hello UniQuiz!\\n");\n    return 0;\n}'
    : extractPythonCodeFromQuestion(q);
}

async function runCCodeOnline(code, onUpdate) {
  onUpdate({ running: true, output: '正在连接 GCC 编译沙箱运行 C 代码...' });
  try {
    const resp = await fetch('https://wandbox.org/api/compile.json', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ compiler: 'gcc-head-c', code: String(code || '') })
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    const data = await resp.json();
    const parts = [];
    if (data.compiler_error) parts.push('[编译错误]\n' + data.compiler_error.trim());
    if (data.compiler_message && !data.compiler_error) parts.push('[编译提示]\n' + data.compiler_message.trim());
    if (data.program_output) parts.push(data.program_output.trim());
    if (data.program_error) parts.push('[运行错误]\n' + data.program_error.trim());
    onUpdate({ running: false, output: parts.join('\n\n') || '(编译运行成功，无输出)' });
  } catch (err) {
    onUpdate({ running: false, output: 'C 语言在线编译失败（请检查网络）：' + (err && err.message ? err.message : String(err)) });
  }
}

// ==================== V7.2.11 跨端统一滚动容器助手（移动端 #app-root 内滚 / 平板桌面 window 滚） ====================
function isAppShellScrollActive() {
  const root = document.getElementById('app-root');
  if (!root) return false;
  const oy = window.getComputedStyle(root).overflowY;
  return oy === 'auto' || oy === 'scroll';
}

function getAppScrollTop() {
  if (isAppShellScrollActive()) {
    const root = document.getElementById('app-root');
    return root ? root.scrollTop : 0;
  }
  return window.scrollY || window.pageYOffset || 0;
}

function setAppScrollTop(y, smooth = false) {
  const target = Math.max(0, Number(y) || 0);
  if (isAppShellScrollActive()) {
    const root = document.getElementById('app-root');
    if (root) {
      if (smooth && typeof root.scrollTo === 'function') {
        root.scrollTo({ top: target, behavior: 'smooth' });
      } else {
        root.scrollTop = target;
      }
    }
    return;
  }
  if (smooth) window.scrollTo({ top: target, behavior: 'smooth' });
  else window.scrollTo(0, target);
}

function scrollAppBy(delta, smooth = false) {
  const d = Number(delta) || 0;
  if (!d) return;
  if (isAppShellScrollActive()) {
    const root = document.getElementById('app-root');
    if (root) {
      if (smooth && typeof root.scrollBy === 'function') {
        root.scrollBy({ top: d, behavior: 'smooth' });
      } else {
        root.scrollTop += d;
      }
    }
    return;
  }
  if (smooth) window.scrollBy({ top: d, behavior: 'smooth' });
  else window.scrollBy(0, d);
}
