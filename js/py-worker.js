// ==================== Pyodide 独立 Web Worker 沙箱 ====================
// 将 Python 执行移出主线程，防止 while True 死循环卡死页面，支持随时 terminate() 强杀

let pyodide = null;
let loadingPromise = null;

const PYODIDE_CDNS = [
  'https://cdn.jsdelivr.net/pyodide/v0.26.4/full/',
  'https://fastly.jsdelivr.net/pyodide/v0.26.4/full/'
];

async function ensurePyodide() {
  if (pyodide) return pyodide;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    let lastErr = null;
    for (const indexURL of PYODIDE_CDNS) {
      try {
        if (typeof self.loadPyodide !== 'function') {
          importScripts(indexURL + 'pyodide.js');
        }
        pyodide = await self.loadPyodide({ indexURL });
        return pyodide;
      } catch (err) {
        lastErr = err;
      }
    }
    loadingPromise = null;
    throw lastErr || new Error('无法加载 Pyodide 运行环境，请检查网络连接');
  })();

  return loadingPromise;
}

self.onmessage = async (event) => {
  const { id, code } = event.data || {};
  try {
    if (!pyodide) {
      self.postMessage({ id, type: 'status', output: '首次运行正在后台线程加载 Python 3 引擎（约 5–10 秒，页面不会卡顿）...' });
    } else {
      self.postMessage({ id, type: 'status', output: '正在运行 Python 代码...' });
    }
    const py = await ensurePyodide();
    let stdoutBuf = '';
    py.setStdout({ batched: (txt) => { stdoutBuf += txt + '\n'; } });
    py.setStderr({ batched: (txt) => { stdoutBuf += '[Error] ' + txt + '\n'; } });

    const result = await py.runPythonAsync(String(code || ''));
    if (!stdoutBuf.trim() && result !== undefined && result !== null) {
      stdoutBuf = String(result);
    }
    self.postMessage({
      id,
      type: 'done',
      output: stdoutBuf.trim() || '(执行完成，无 print 输出)'
    });
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      output: '运行出错：\n' + (err && err.message ? err.message : String(err))
    });
  }
};
