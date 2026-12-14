// ==================== 纯前端 AI 智能导题与错题深度答疑模块 ====================
// 密钥仅保存在用户本机浏览器，直连用户自选的大模型 OpenAI 兼容接口（DeepSeek / 硅基流动 / Gemini / OpenAI）

const AI_PRESETS = {
  deepseek: {
    label: 'DeepSeek 官方',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat'
  },
  siliconflow: {
    label: '硅基流动 (通义千问/DeepSeek)',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-72B-Instruct'
  },
  gemini: {
    label: 'Google Gemini (OpenAI 兼容)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash'
  },
  custom: {
    label: '自定义 OpenAI 兼容接口',
    baseUrl: '',
    model: ''
  }
};

function loadAiConfig() {
  try {
    const raw = localStorage.getItem(AI_CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        provider: parsed.provider || 'deepseek',
        baseUrl: (parsed.baseUrl || AI_PRESETS.deepseek.baseUrl).replace(/\/+$/, ''),
        apiKey: parsed.apiKey || '',
        model: parsed.model || AI_PRESETS.deepseek.model
      };
    }
  } catch (e) {}
  return {
    provider: 'deepseek',
    baseUrl: AI_PRESETS.deepseek.baseUrl,
    apiKey: '',
    model: AI_PRESETS.deepseek.model
  };
}

function saveAiConfig(cfg) {
  const clean = {
    provider: cfg.provider || 'deepseek',
    baseUrl: String(cfg.baseUrl || '').trim().replace(/\/+$/, ''),
    apiKey: String(cfg.apiKey || '').trim(),
    model: String(cfg.model || '').trim()
  };
  try { localStorage.setItem(AI_CFG_KEY, JSON.stringify(clean)); } catch (e) {}
  return clean;
}

function hasAiConfig() {
  const cfg = loadAiConfig();
  return Boolean(cfg.baseUrl && cfg.apiKey && cfg.model);
}

function clearAiConfig() {
  try { localStorage.removeItem(AI_CFG_KEY); } catch (e) {}
}

async function callAiChat(messages, temperature = 0.2, onChunk = null) {
  const cfg = loadAiConfig();
  if (!cfg.baseUrl || !cfg.apiKey || !cfg.model) {
    throw new Error('尚未配置 AI 接口密钥，请先点击「配置 AI 助教」填写 API Key');
  }
  const endpoint = cfg.baseUrl.endsWith('/chat/completions')
    ? cfg.baseUrl
    : `${cfg.baseUrl}/chat/completions`;

  const wantStream = typeof onChunk === 'function';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${cfg.apiKey}`
    },
    body: JSON.stringify({
      model: cfg.model,
      messages,
      temperature,
      ...(wantStream ? { stream: true } : {})
    })
  });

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

  return `请作为大学课程助教，帮我深度剖析下面这道【${tLabel}】：
题干：${q.stem}${optLines}
标准答案：${stdAns}
我的作答：${myAns}
原题解析：${q.analysis || '无'}

请用简洁清晰的中文（数学公式请用 $...$ 包裹）：
1. 一针见血指出本题考察的核心概念/公式；
2. 针对「我的作答」分析我为什么容易踩这个坑（或为什么干扰项是错的）；
3. 给出一个考场秒杀技巧或记忆口诀。`;
}
