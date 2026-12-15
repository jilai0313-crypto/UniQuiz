const CACHE_NAME = 'uniquiz-pwa-v7.3.3-scroll-lock-hig';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './css/tailwind.css',
  './vendor/lucide.min.js',
  './vendor/katex/katex.min.css',
  './vendor/katex/katex.min.js',
  './vendor/katex/contrib/auto-render.min.js',
  './js/utils.js',
  './js/store-index.js',
  './js/py-worker.js',
  './js/storage.js',
  './js/scratchpad.js',
  './js/ai.js',
  './js/sync.js',
  './js/modals.js',
  './js/views-dashboard.js',
  './js/views-practice.js',
  './js/concepts.js',
  './js/app.js'
];

// 常用 KaTeX 离线字体（尽力预缓存，缺失单个文件不影响其余资源安装）
const KATEX_FONT_ASSETS = [
  './vendor/katex/fonts/KaTeX_Main-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Main-Bold.woff2',
  './vendor/katex/fonts/KaTeX_Main-Italic.woff2',
  './vendor/katex/fonts/KaTeX_Math-Italic.woff2',
  './vendor/katex/fonts/KaTeX_AMS-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Size1-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Size2-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Size3-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Size4-Regular.woff2',
  './vendor/katex/fonts/KaTeX_SansSerif-Regular.woff2',
  './vendor/katex/fonts/KaTeX_Typewriter-Regular.woff2'
];

// 预置 5 门大学示范题库离线缓存（确保真断网教室也能一键载入预置题库）
const PRESET_DATA_ASSETS = [
  './data/courses.json',
  './data/c_python.json',
  './data/c_math.json',
  './data/c_ds.json',
  './data/c_marx.json',
  './data/c_phys.json',
  './data/concepts/c_python.json',
  './data/concepts/c_cn.json',
  './data/concepts/c_marx.json',
  './data/concepts/c_ds.json'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache =>
        Promise.allSettled(
          [...CORE_ASSETS, ...KATEX_FONT_ASSETS, ...PRESET_DATA_ASSETS].map(url =>
            cache.add(url).catch(err => {
              console.warn('[SW] Precache skipped:', url, err);
            })
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 云端 API、自定义中转大模型接口与带鉴权头的请求绝不走静态缓存
  if (
    req.headers.has('authorization') ||
    req.headers.has('x-api-key') ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('deepseek.com') ||
    url.hostname.includes('siliconflow.cn') ||
    url.hostname.includes('googleapis.com') ||
    url.hostname.includes('anthropic.com') ||
    url.hostname.includes('openai.com') ||
    url.pathname.includes('/chat/completions') ||
    url.pathname.includes('/v1/models') ||
    url.pathname.includes('/v1/messages') ||
    url.pathname.includes('/generateContent')
  ) {
    return;
  }

  // 同源资源：字体与 vendor 缓存优先（极速加载），业务 HTML/JS/CSS 网络优先（发版即热更，断网回退缓存）
  if (url.origin === self.location.origin) {
    if (url.pathname.includes('/vendor/')) {
      event.respondWith(
        caches.match(req, { ignoreSearch: true }).then(cached => cached || fetch(req).then(res => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, clone));
          }
          return res;
        }))
      );
      return;
    }

    event.respondWith(
      fetch(req).then(res => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, clone));
        }
        return res;
      }).catch(() =>
        caches.match(req, { ignoreSearch: true }).then(cached => {
          if (cached) return cached;
          if (req.mode === 'navigate') {
            return caches.match('./index.html');
          }
        })
      )
    );
    return;
  }

  // 跨域静态资源（仅限 Pyodide / 公共静态 CDN，避免误缓存未知 API）
  if (!/(jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|pyodide)/i.test(url.hostname + url.pathname)) {
    return;
  }
  event.respondWith(
    caches.match(req).then(cached => cached || fetch(req).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const clone = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, clone));
      }
      return res;
    }).catch(() => cached))
  );
});
