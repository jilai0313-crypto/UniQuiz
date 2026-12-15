// ==================== 纯前端 AI 智能导题、错题深度答疑与零基础概念速查模块 ====================
// 密钥仅保存在用户本机浏览器，直连用户自选的大模型 OpenAI 兼容接口（DeepSeek / 硅基流动 / Gemini / OpenAI）

const AI_PROFILES_KEY = 'uniquiz_ai_custom_profiles_v1';

const AI_PRESETS = {
  custom: {
    label: '自定义 API / 中转站（默认）',
    apiFormat: 'openai',
    baseUrl: '',
    model: ''
  },
  deepseek: {
    label: 'DeepSeek 官方',
    apiFormat: 'openai',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat'
  },
  siliconflow: {
    label: '硅基流动 (通义千问/DeepSeek)',
    apiFormat: 'openai',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-72B-Instruct'
  },
  gemini: {
    label: 'Google Gemini (OpenAI 兼容)',
    apiFormat: 'openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash'
  },
  gemini_native: {
    label: 'Google Gemini (原生接口)',
    apiFormat: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    model: 'gemini-2.5-flash'
  },
  anthropic: {
    label: 'Anthropic Claude (原生接口)',
    apiFormat: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-3-5-sonnet-latest'
  },
  openrouter: {
    label: 'OpenRouter 聚合接口',
    apiFormat: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'deepseek/deepseek-chat'
  }
};

function loadAiCustomProfiles() {
  try {
    const raw = localStorage.getItem(AI_PROFILES_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

function formatAiProfileDefaultName(profile) {
  const model = String(profile.model || '').trim();
  let host = '';
  try {
    const raw = String(profile.baseUrl || '').trim().replace(/#$/, '');
    if (raw) host = new URL(raw).hostname.replace(/^www\./i, '');
  } catch (_) {}
  if (model && host) return `${model} · ${host}`.slice(0, 42);
  return (model || host || '自定义接口').slice(0, 42);
}

function maskAiKeyPreview(key) {
  const s = String(key || '').trim();
  if (!s) return '无密钥';
  if (s.length <= 10) return s.slice(0, 3) + '···';
  return s.slice(0, 5) + '···' + s.slice(-4);
}

function saveAiCustomProfile(profile) {
  const list = loadAiCustomProfiles();
  const rawBase = String(profile.baseUrl || '').trim();
  const cleanBase = rawBase.endsWith('#') ? rawBase : rawBase.replace(/\/+$/, '');
  const cleanModel = String(profile.model || '').trim();
  const cleanFmt = profile.apiFormat || 'openai';
  const cleanProvider = profile.provider || 'custom';
  const cleanKey = String(profile.apiKey || '').trim();
  const cleanHeaders = String(profile.customHeaders || '').trim();

  // 优先按 id 匹配；若换了模型或地址则作为新方案保留旧方案，若同地址+同模型+同协议则原地更新避免重复
  let matchIdx = -1;
  if (profile.id) {
    const byId = list.findIndex(x => x.id === profile.id);
    if (byId >= 0) {
      const ex = list[byId];
      if (ex.baseUrl === cleanBase && ex.model === cleanModel && (ex.apiFormat || 'openai') === cleanFmt) {
        matchIdx = byId;
      }
    }
  }
  if (matchIdx < 0) {
    matchIdx = list.findIndex(x =>
      x.baseUrl === cleanBase &&
      x.model === cleanModel &&
      (x.apiFormat || 'openai') === cleanFmt
    );
  }

  const existing = matchIdx >= 0 ? list[matchIdx] : null;
  const id = (existing && existing.id) || ('aip_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6));
  const explicitName = String(profile.name || '').trim();
  const name = (explicitName || (existing && existing.name) || formatAiProfileDefaultName({ baseUrl: cleanBase, model: cleanModel })).slice(0, 42);

  const clean = {
    id,
    name,
    provider: cleanProvider,
    apiFormat: cleanFmt,
    baseUrl: cleanBase,
    model: cleanModel,
    apiKey: cleanKey,
    customHeaders: cleanHeaders,
    updatedAt: Date.now()
  };

  if (matchIdx >= 0) {
    list.splice(matchIdx, 1);
  }
  list.unshift(clean);
  try { localStorage.setItem(AI_PROFILES_KEY, JSON.stringify(list.slice(0, 30))); } catch (e) {}
  return clean;
}

function deleteAiCustomProfile(id) {
  const list = loadAiCustomProfiles().filter(x => x.id !== id);
  try { localStorage.setItem(AI_PROFILES_KEY, JSON.stringify(list)); } catch (e) {}
  return list;
}

function parseCustomHeaders(raw) {
  const text = String(raw || '').trim();
  if (!text) return {};
  try {
    const obj = JSON.parse(text);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      const out = {};
      for (const [k, v] of Object.entries(obj)) {
        if (k && v !== undefined && v !== null) out[String(k)] = String(v);
      }
      return out;
    }
  } catch (_) {
    throw new Error('自定义请求头必须是合法的 JSON 对象，例如 {"X-Title":"UniQuiz"}');
  }
  return {};
}

function loadAiConfig() {
  try {
    const raw = localStorage.getItem(AI_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const preset = AI_PRESETS[parsed.provider] || AI_PRESETS.deepseek;
      return {
        provider: parsed.provider || 'deepseek',
        apiFormat: parsed.apiFormat || preset.apiFormat || 'openai',
        baseUrl: (parsed.baseUrl !== undefined ? parsed.baseUrl : preset.baseUrl).replace(/\/+$/, ''),
        apiKey: parsed.apiKey || '',
        model: parsed.model !== undefined ? parsed.model : preset.model,
        customHeaders: parsed.customHeaders || '',
        profileId: parsed.profileId || ''
      };
    }
  } catch (e) {}
  return {
    provider: 'custom',
    apiFormat: 'openai',
    baseUrl: '',
    apiKey: '',
    model: '',
    customHeaders: '',
    profileId: ''
  };
}

function saveAiConfig(cfg) {
  const rawBase = String(cfg.baseUrl || '').trim();
  const cleanBase = rawBase.endsWith('#') ? rawBase : rawBase.replace(/\/+$/, '');
  const clean = {
    provider: cfg.provider || 'custom',
    apiFormat: cfg.apiFormat || (AI_PRESETS[cfg.provider] && AI_PRESETS[cfg.provider].apiFormat) || 'openai',
    baseUrl: cleanBase,
    apiKey: String(cfg.apiKey || '').trim(),
    model: String(cfg.model || '').trim(),
    customHeaders: String(cfg.customHeaders || '').trim(),
    profileId: cfg.profileId || ''
  };
  try { localStorage.setItem(AI_CFG_KEY, JSON.stringify(clean)); } catch (e) {}
  return clean;
}

function isLocalAiUrl(url) {
  return /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.)/i.test(String(url || '').trim());
}

function hasAiConfig() {
  const cfg = loadAiConfig();
  if (!cfg.baseUrl || !cfg.model) return false;
  return Boolean(cfg.apiKey || isLocalAiUrl(cfg.baseUrl) || cfg.customHeaders);
}

function clearAiConfig() {
  try { localStorage.removeItem(AI_CFG_KEY); } catch (e) {}
}

function isBareOriginUrl(url) {
  try {
    const u = new URL(url);
    return !u.pathname || u.pathname === '/';
  } catch (_) {
    return false;
  }
}

async function fetchAiModels(cfg) {
  const baseRaw = String(cfg.baseUrl || '').trim();
  if (!baseRaw) throw new Error('请先填写接口地址 (Base URL)');
  const base = baseRaw.replace(/#$/, '').replace(/\/chat\/completions$/i, '').replace(/\/messages$/i, '').replace(/\/+$/, '');
  const fmt = cfg.apiFormat || 'openai';
  const extraHeaders = parseCustomHeaders(cfg.customHeaders);

  if (fmt === 'gemini') {
    const keyParam = cfg.apiKey ? `?key=${encodeURIComponent(cfg.apiKey)}` : '';
    const candidates = isBareOriginUrl(base) ? [`${base}/v1beta/models${keyParam}`, `${base}/models${keyParam}`] : [`${base}/models${keyParam}`];
    let lastErr = '拉取失败';
    for (const url of candidates) {
      try {
        const res = await fetch(url, { headers: { ...extraHeaders } });
        if (!res.ok) { lastErr = `HTTP ${res.status}`; continue; }
        const data = await res.json();
        const list = (data.models || [])
          .map(m => String(m.name || '').replace(/^models\//, ''))
          .filter(Boolean);
        if (list.length) return list;
      } catch (e) { lastErr = e.message; }
    }
    throw new Error(lastErr || '未返回可用模型列表');
  }

  const headers = { ...extraHeaders };
  if (cfg.apiKey) {
    if (fmt === 'anthropic') {
      headers['x-api-key'] = cfg.apiKey;
      headers['anthropic-version'] = '2023-06-01';
      headers['anthropic-dangerous-direct-browser-access'] = 'true';
    }
    if (!headers.Authorization && !headers.authorization) {
      headers['Authorization'] = `Bearer ${cfg.apiKey}`;
    }
  }
  // 兼容只填域名（如 https://runapi.site 未写 /v1）的中转站，自动尝试 /v1/models 与 /models
  const candidates = isBareOriginUrl(base)
    ? [`${base}/v1/models`, `${base}/models`]
    : [`${base}/models`, ...(base.endsWith('/v1') ? [] : [`${base}/v1/models`])];

  let lastErr = '拉取失败';
  for (const url of candidates) {
    try {
      const res = await fetch(url, { headers });
      if (!res.ok) { lastErr = `HTTP ${res.status}`; continue; }
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('json')) { lastErr = '接口未返回 JSON（请确认地址带 /v1）'; continue; }
      const data = await res.json();
      const arr = Array.isArray(data.data) ? data.data : (Array.isArray(data.models) ? data.models : []);
      const ids = arr.map(m => (typeof m === 'string' ? m : (m.id || m.name || ''))).filter(Boolean);
      if (ids.length) return ids;
    } catch (e) { lastErr = e.message; }
  }
  throw new Error(`${lastErr}（可尝试在接口地址末尾加上 /v1，或直接去中转站后台复制准确的小写模型名）`);
}

async function parseAiJsonSafe(res) {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (/^(<!doctype|<html)/i.test(trimmed)) {
    throw new Error('接口返回了网页而非 API 数据，请检查地址末尾是否缺少 /v1');
  }
  let data = {};
  try {
    data = trimmed ? JSON.parse(trimmed) : {};
  } catch (_) {
    throw new Error('接口返回的不是合法 JSON：' + trimmed.slice(0, 80));
  }
  if (data && data.error) {
    const msg = data.error.message || (typeof data.error === 'string' ? data.error : JSON.stringify(data.error));
    throw new Error(String(msg));
  }
  if (data && data.success === false && data.message) {
    throw new Error(String(data.message));
  }
  return data;
}

async function callAiChat(messages, temperature = 0.2, onChunk = null) {
  const cfg = loadAiConfig();
  if (!cfg.baseUrl || !cfg.model) {
    throw new Error('尚未配置 AI 接口地址或模型名称，请先打开「配置 AI 助教」填写');
  }
  if (!cfg.apiKey && !isLocalAiUrl(cfg.baseUrl) && !cfg.customHeaders) {
    throw new Error('尚未配置 AI 接口密钥，请先点击「配置 AI 助教」填写 API Key');
  }

  const fmt = cfg.apiFormat || 'openai';
  const extraHeaders = parseCustomHeaders(cfg.customHeaders);
  const wantStream = typeof onChunk === 'function';
  const rawBase = cfg.baseUrl.trim();
  const forceExactUrl = rawBase.endsWith('#');
  const cleanBase = forceExactUrl ? rawBase.slice(0, -1).trim() : rawBase.replace(/\/+$/, '');

  // ---- 协议 1: Google Gemini 原生接口 ----
  if (fmt === 'gemini') {
    const sysText = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const contents = messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.content || '') }]
      }));
    const action = wantStream ? 'streamGenerateContent?alt=sse' : 'generateContent';
    const gemBase = isBareOriginUrl(cleanBase) ? `${cleanBase}/v1beta` : cleanBase;
    let endpoint = forceExactUrl
      ? cleanBase
      : `${gemBase}/models/${encodeURIComponent(cfg.model)}:${action}`;
    if (cfg.apiKey && !endpoint.includes('key=')) {
      endpoint += (endpoint.includes('?') ? '&' : '?') + `key=${encodeURIComponent(cfg.apiKey)}`;
    }
    const body = {
      contents,
      generationConfig: { temperature, maxOutputTokens: 8192 }
    };
    if (sysText) body.systemInstruction = { parts: [{ text: sysText }] };

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...extraHeaders },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const data = await parseAiJsonSafe(res);
      const msg = (data.error && (data.error.message || data.error)) || data.message || `HTTP ${res.status}`;
      throw new Error(String(msg));
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (wantStream && res.body && contentType.includes('text/event-stream')) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullText = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            const parts = parsed.candidates && parsed.candidates[0] && parsed.candidates[0].content && parsed.candidates[0].content.parts;
            const delta = Array.isArray(parts) ? parts.map(p => p.text || '').join('') : '';
            if (delta) {
              fullText += delta;
              onChunk(fullText);
            }
          } catch (_) {}
        }
      }
      if (buffer.trim().startsWith('data:')) {
        const tailPayload = buffer.trim().slice(5).trim();
        if (tailPayload && tailPayload !== '[DONE]') {
          try {
            const parsed = JSON.parse(tailPayload);
            const parts = parsed.candidates && parsed.candidates[0] && parsed.candidates[0].content && parsed.candidates[0].content.parts;
            const delta = Array.isArray(parts) ? parts.map(p => p.text || '').join('') : '';
            if (delta) { fullText += delta; onChunk(fullText); }
          } catch (_) {}
        }
      }
      if (!fullText) throw new Error('Gemini 流式返回内容为空');
      return fullText;
    }
    const data = await parseAiJsonSafe(res);
    const parts = data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
    const content = Array.isArray(parts) ? parts.map(p => p.text || '').join('') : '';
    if (!content) throw new Error('Gemini 返回内容为空');
    if (wantStream) onChunk(content);
    return content;
  }

  // ---- 协议 2: Anthropic Claude 原生接口 ----
  if (fmt === 'anthropic') {
    const sysText = messages.filter(m => m.role === 'system').map(m => m.content).join('\n\n');
    const antMsgs = messages
      .filter(m => m.role !== 'system')
      .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') }));
    const endpoint = forceExactUrl
      ? cleanBase
      : (cleanBase.endsWith('/messages')
        ? cleanBase
        : (isBareOriginUrl(cleanBase) ? `${cleanBase}/v1/messages` : `${cleanBase}/messages`));
    const headers = {
      'Content-Type': 'application/json',
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
      ...extraHeaders
    };
    if (cfg.apiKey && !headers['x-api-key']) headers['x-api-key'] = cfg.apiKey;
    const body = {
      model: cfg.model,
      max_tokens: 8192,
      temperature,
      messages: antMsgs,
      ...(sysText ? { system: sysText } : {}),
      ...(wantStream ? { stream: true } : {})
    };
    const res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(body) });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const msg = (data.error && (data.error.message || data.error)) || data.message || `HTTP ${res.status}`;
      throw new Error(String(msg));
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (wantStream && res.body && contentType.includes('text/event-stream')) {
      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let fullText = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const parsed = JSON.parse(payload);
            const delta = parsed.delta && parsed.delta.text;
            if (delta) {
              fullText += delta;
              onChunk(fullText);
            }
          } catch (_) {}
        }
      }
      if (buffer.trim().startsWith('data:')) {
        const tailPayload = buffer.trim().slice(5).trim();
        if (tailPayload && tailPayload !== '[DONE]') {
          try {
            const parsed = JSON.parse(tailPayload);
            const delta = parsed.delta && parsed.delta.text;
            if (delta) { fullText += delta; onChunk(fullText); }
          } catch (_) {}
        }
      }
      if (!fullText) throw new Error('Claude 流式返回内容为空');
      return fullText;
    }
    const data = await parseAiJsonSafe(res);
    const content = Array.isArray(data.content)
      ? data.content.map(b => b.text || '').join('')
      : (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
    if (!content) throw new Error('Claude 返回内容为空');
    if (wantStream) onChunk(content);
    return content;
  }

  // ---- 协议 3: OpenAI 兼容接口（默认，适配所有中转站/DeepSeek/OpenRouter/本地 Ollama） ----
  const endpoint = forceExactUrl
    ? cleanBase
    : (cleanBase.endsWith('/chat/completions')
      ? cleanBase
      : (isBareOriginUrl(cleanBase) ? `${cleanBase}/v1/chat/completions` : `${cleanBase}/chat/completions`));
  const headers = {
    'Content-Type': 'application/json',
    ...extraHeaders
  };
  if (cfg.apiKey && !headers.Authorization && !headers.authorization) {
    headers['Authorization'] = `Bearer ${cfg.apiKey}`;
  }

  const oaiPayload = {
    model: cfg.model,
    messages,
    temperature,
    max_tokens: 8192,
    ...(wantStream ? { stream: true } : {})
  };
  let res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(oaiPayload)
  });

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const msg = String((data.error && (data.error.message || data.error)) || data.message || `HTTP ${res.status}`);
    // 兼容少数老模型不支持 max_tokens: 8192 的情况，自动降级去掉该字段重试一次
    if (res.status === 400 && /max_tokens|max_completion_tokens|token/i.test(msg)) {
      delete oaiPayload.max_tokens;
      res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(oaiPayload) });
      if (!res.ok) {
        const data2 = await res.json().catch(() => ({}));
        const msg2 = (data2.error && (data2.error.message || data2.error)) || data2.message || `HTTP ${res.status}`;
        throw new Error(String(msg2));
      }
    } else {
      throw new Error(msg);
    }
  }

  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (wantStream && res.body && contentType.includes('text/event-stream')) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let fullText = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const parsed = JSON.parse(payload);
          const delta = parsed.choices && parsed.choices[0] && parsed.choices[0].delta && parsed.choices[0].delta.content;
          if (delta) {
            fullText += delta;
            onChunk(fullText);
          }
        } catch (_) {}
      }
    }
    if (buffer.trim().startsWith('data:')) {
      const tailPayload = buffer.trim().slice(5).trim();
      if (tailPayload && tailPayload !== '[DONE]') {
        try {
          const parsed = JSON.parse(tailPayload);
          const delta = parsed.choices && parsed.choices[0] && parsed.choices[0].delta && parsed.choices[0].delta.content;
          if (delta) { fullText += delta; onChunk(fullText); }
        } catch (_) {}
      }
    }
    if (!fullText) throw new Error('模型流式返回内容为空');
    return fullText;
  }

  const data = await res.json().catch(() => ({}));
  const content = data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (!content) throw new Error('模型返回内容为空');
  if (wantStream) onChunk(String(content));
  return String(content);
}

function buildImportSystemPrompt() {
  return `你是一个严谨的大学课程题库结构化助手。请将用户提供的原始题目文本提取并转换为严格的 JSON 数组（不要输出任何多余解释文字，只输出合法 JSON 数组）。
每道题对象字段规范如下：
- "chapter": 字符串，章节名称（若原文未注明则填默认章节）
- "type": 只能取 "single_choice" | "multi_choice" | "true_false" | "fill_blank" | "short_answer" 之一
- "subType": 可选细分题型名（如原文为论述题、图形分析题、案例分析题、计算题、证明题、思考题、名词解释、读程序写结果、实验分析题等，请如实填写；普通单选/多选/判断/填空/简答可省略或填对应中文名）
- "source": "AI 智能导题"
- "stem": 题干字符串。数学公式用 $...$ 包裹；代码用 \`\`\`语言\\n代码\\n\`\`\` 包裹；若为填空题，将每个空替换为 {{blank_1}}、{{blank_2}}
- "options": 字符串数组。单选/多选题为各选项纯文本（去掉开头的 A. B. 前缀）；判断题固定为 ["正确", "错误"]；填空题和简答题固定为 []
- "answer": 数组。单选/多选题为 0 起始的正确下标数组（如选 B 则为 [1]，选 AC 则为 [0, 2]）；判断题正确为 [0]、错误为 [1]；填空题为二维等价答案数组（如 [["O(n)", "o(n)"], ["栈"]]）；简答题为单元素参考答案数组 ["完整参考答案"]
- "keyPoints": 简答题核心采分点字符串数组（客观题填 []）
- "tags": 1~3 个知识点短标签数组
- "analysis": 详尽、清晰的解析字符串（数学公式同样用 $...$ 包裹）`;
}

function extractJsonArrayFromText(raw) {
  const trimmed = String(raw || '').trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    return JSON.parse(candidate);
  } catch (e) {
    const start = candidate.indexOf('[');
    const end = candidate.lastIndexOf(']');
    if (start !== -1 && end > start) {
      return JSON.parse(candidate.slice(start, end + 1));
    }
    throw new Error('AI 返回的内容未能解析为合法 JSON 数组，请重试或缩短单次粘贴篇幅');
  }
}

function extractJsonObjectFromText(raw) {
  const trimmed = String(raw || '').trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch (e) {}
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return JSON.parse(candidate.slice(start, end + 1));
  }
  throw new Error('AI 返回的内容未能解析为合法 JSON 对象');
}

const DEFAULT_TUTOR_STYLE_RULE = `请用零基础也能立刻听懂的中文把这道题彻底讲透（数学公式用 $...$ 包裹，代码/符号用反引号包裹，不要输出多余的 --- 分割线或大段空行），严禁「用陌生术语解释陌生术语」：
1. 核心概念（带大白话）：讲清本题考点；凡提到专业名词，必须在旁边用括号补一句生活类比或直接列出具体清单；
2. 逐项拆解与踩坑分析：结合「我的作答」讲清为什么错/为什么对，并把其余干扰项逐一说明；
3. 考场秒杀口诀：给出一句极简、好记的判断规则。`;

function buildTutorPromptForQuestion(q, ans) {
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const tLabel = (TYPE_META[q.type] || TYPE_META.single_choice).label;
  const hasOpts = Array.isArray(q.options) && q.options.length > 0;
  const order = (hasOpts && ans && Array.isArray(ans.optionOrder) && ans.optionOrder.length === q.options.length)
    ? ans.optionOrder
    : (hasOpts ? q.options.map((_, i) => i) : []);
  const toDisplayLetter = (origIdx) => {
    const dispIdx = order.indexOf(origIdx);
    return letters[dispIdx >= 0 ? dispIdx : origIdx] || String(origIdx + 1);
  };
  const toDisplayDetail = (origIdx) => {
    const lt = toDisplayLetter(origIdx);
    const txt = (hasOpts && q.options[origIdx] != null) ? String(q.options[origIdx]).slice(0, 60) : '';
    return txt ? `${lt}（${txt}）` : lt;
  };

  let optLines = '';
  if (hasOpts && q.type !== 'true_false') {
    optLines = '\n选项（按当前屏幕顺序）：\n' + order.map((origIdx, dispIdx) => `${letters[dispIdx]}. ${q.options[origIdx]}`).join('\n');
  }
  let stdAns = '';
  if (q.type === 'single_choice' || q.type === 'multi_choice') stdAns = q.answer.map(toDisplayDetail).join('、');
  else if (q.type === 'true_false') stdAns = q.answer[0] === 0 ? '正确' : '错误';
  else if (q.type === 'fill_blank') stdAns = q.answer.map(a => Array.isArray(a) ? a.join('/') : a).join('；');
  else stdAns = q.answer[0] || '';

  let myAns = '未作答';
  if (ans) {
    if (q.type === 'single_choice' || q.type === 'multi_choice') {
      myAns = (ans.userChoice || []).length ? ans.userChoice.map(toDisplayDetail).join('、') : '未选择';
    } else if (q.type === 'true_false') {
      myAns = (ans.userChoice || []).length ? (ans.userChoice[0] === 0 ? '正确' : '错误') : '未选择';
    } else if (q.type === 'fill_blank') {
      myAns = (ans.userBlanks || []).filter(Boolean).join('；') || '未填写';
    } else {
      myAns = ans.userText || '未填写';
    }
  }

  const customRule = (typeof state !== 'undefined' && state.prefs && state.prefs.customTutorPrompt && state.prefs.customTutorPrompt.trim())
    ? state.prefs.customTutorPrompt.trim()
    : DEFAULT_TUTOR_STYLE_RULE;

  return `请作为耐心、擅长把复杂知识讲成大白话的大学课程助教，深度剖析下面这道【${tLabel}】：
题干：${q.stem}${optLines}
标准答案：${stdAns}
我的作答：${myAns}
原题解析：${q.analysis || '无'}

${customRule}`;
}

function buildConceptLookupMessages(term, courseName = '', contextSnippet = '') {
  const customConceptRule = (typeof state !== 'undefined' && state.prefs && state.prefs.customConceptPrompt && state.prefs.customConceptPrompt.trim())
    ? `\n额外要求：${state.prefs.customConceptPrompt.trim()}`
    : '';
  const sys = `你是专为「基础薄弱大学生」服务的概念速查老师。你的任务是把任何专业名词彻底讲透，绝不用陌生术语解释陌生术语。
请严格输出一个合法 JSON 对象（不要输出 Markdown 代码块之外的任何多余文字），字段如下：
{
  "title": "概念标准名称",
  "aliases": ["常见别名或英文缩写"],
  "chapter": "所属章节或模块名（如不确定可填「AI 查词沉淀」）",
  "priority": "foundation 或 high",
  "eli5": "1~2句零基础大白话+生活类比，完全不带晦涩黑话",
  "formal_def": "教材/考纲标准定义，最关键的2~4个采分词用 {{关键词}} 包裹方便挖空背诵",
  "examples": ["1~2条具体例子、清单或极简代码片段（如查不可变对象，必须直接列出哪些类型不可变、哪些可变）"],
  "comparisons": [{"left": "易混概念A", "right": "核心区别"}],
  "prereq_terms": ["学懂这个概念之前，零基础同学可能也不懂的2~4个前置/关联术语词，供点击继续下钻"],
  "exam_tips": "考试常怎么考、易错坑或一句秒杀口诀（所有代码、函数名、运算符如 \`**\`、\`pow(a, b, m)\` 务必用反引号包裹）"
}${customConceptRule}`;

  const user = `请为我零基础讲解概念：「${term}」${courseName ? `\n所属科目：${courseName}` : ''}${contextSnippet ? `\n出现上下文：${String(contextSnippet).slice(0, 260)}` : ''}`;
  return [
    { role: 'system', content: sys },
    { role: 'user', content: user }
  ];
}

function buildExtractConceptsMessages(courseName, termsAndStems) {
  const sys = `你是大学期末与考研课程概念提炼助手。请根据提供的课程题目/考点样本，提炼出该课程最核心的 8~15 个必考概念及其零基础前置概念，严格输出合法 JSON 数组（不要输出多余解释文字）。
数组每个对象包含字段：
- "id": 唯一英文下划线 ID
- "chapter": 所属章节名称
- "title": 概念名称
- "aliases": 别名/英文数组（用于原文自动识别高亮）
- "priority": "high"（高频必考）或 "foundation"（基础前置）
- "formal_def": 教材标准定义（关键采分词用 {{关键词}} 包裹）
- "eli5": 零基础大白话+生活类比
- "examples": 具体例子/清单/代码字符串数组
- "comparisons": [{"left": "概念A", "right": "区别"}] 数组（可空）
- "prereqs": 前置概念名称或 ID 数组（可空）
- "exam_tips": 考试常考方式、避坑提示或秒杀口诀`;
  const user = `课程名称：${courseName}\n请从以下题库抽样内容中提炼核心概念与零基础前置概念：\n${termsAndStems}`;
  return [
    { role: 'system', content: sys },
    { role: 'user', content: user }
  ];
}
