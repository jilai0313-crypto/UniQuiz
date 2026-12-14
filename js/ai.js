// ==================== 纯前端 AI 智能导题、错题深度答疑与零基础概念速查模块 ====================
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

const DEFAULT_TUTOR_STYLE_RULE = `请用零基础也能立刻听懂的简洁中文（数学公式用 $...$ 包裹），严禁「用陌生术语解释陌生术语」：
1. 核心概念（带大白话）：一针见血指出考点；凡提到专业名词（如不可变对象、哈希值、滑动窗口等），必须在旁边用括号补一句生活类比或直接列出具体清单；
2. 踩坑分析：针对「我的作答」分析为什么容易选错（或干扰项错在哪）；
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
