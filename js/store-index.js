// ==================== UniQuiz v6.0 底层数据索引、智能双维课程分类与无限细分题型引擎 ====================

const COURSE_CATEGORIES = [
  '公共基础课',
  '专业必修课',
  '专业选修课',
  '通识思政课',
  '编程与计算机',
  '外语与四六级',
  '考研与升学',
  '考证与竞赛'
];

const COURSE_DISCIPLINES = [
  '计算机与编程',
  '数理与工程',
  '人文与思政',
  '外语与文学',
  '经管与法学',
  '医学与生命',
  '艺术与设计',
  '通用综合'
];

const SUBTYPE_SUGGESTIONS = [
  '单选题', '多选题', '不定项选择', '判断题',
  '填空题', '名词解释', '读程序写结果', '代码改错题',
  '简答题', '论述题', '计算题', '证明题',
  '图形分析题', '案例分析题', '材料分析题', '思考题', '实验分析题'
];

const SUBTYPE_FAMILIES = [
  { key: 'objective', label: '客观选择类', badgeCls: 'bg-blue-50 text-blue-700 border-blue-200' },
  { key: 'short', label: '填空与短答类', badgeCls: 'bg-amber-50 text-amber-700 border-amber-200' },
  { key: 'subjective', label: '主观与综合大题类', badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200' }
];

const SHORT_SUBTYPE_SET = new Set(['填空题', '名词解释', '读程序写结果', '代码改错题', '代码补全题', '程序填空']);
const OBJECTIVE_SUBTYPE_SET = new Set(['单选题', '多选题', '不定项选择', '判断题', '配对题', '排序题']);

function inferCourseProfile(name) {
  const s = String(name || '').trim().toLowerCase();
  if (!s) {
    return { category: '专业必修课', discipline: '通用综合', toolPreset: 'general', hint: '' };
  }
  if (/python|c语言|c\+\+|cpp|java|javascript|typescript|数据结构|算法|数据库|操作系统|计网|计算机网络|组成原理|软件工程|编程|前端|linux|sql|机器学习|人工智能/.test(s)) {
    return {
      category: '编程与计算机',
      discipline: '计算机与编程',
      toolPreset: 'code',
      hint: '自动启用 Python / C 底部代码编译器'
    };
  }
  if (/马原|马克思|毛概|习概|习近平|近代史|史纲|思修|思想道德|形势与政策|政治|哲学|逻辑/.test(s)) {
    return {
      category: '通识思政课',
      discipline: '人文与思政',
      toolPreset: 'memory',
      hint: '推荐搭配背题模式与高频考点记忆'
    };
  }
  if (/英语|四级|六级|cet|雅思|托福|日语|法语|德语|韩语|外语|翻译|词汇|阅读/.test(s)) {
    return {
      category: '外语与四六级',
      discipline: '外语与文学',
      toolPreset: 'memory',
      hint: '适合碎片化闪卡与错题高频复刷'
    };
  }
  if (/考研|408|数一|数二|数三|英一|英二|管综|法硕|公考|行测|申论|考公/.test(s)) {
    return {
      category: '考研与升学',
      discipline: '通用综合',
      toolPreset: 'general',
      hint: '支持分层模考与薄弱章节专攻'
    };
  }
  if (/教资|软考|计算机二级|会计|注会|cpa|法考|一建|二建|驾考|普通话|证书/.test(s)) {
    return {
      category: '考证与竞赛',
      discipline: '通用综合',
      toolPreset: 'general',
      hint: '支持限时仿真模考自动判卷'
    };
  }
  if (/高数|高等数学|微积分|线性代数|线代|概率论|数理统计|离散数学|大学物理|大物|电路|模电|数电|信号|力学|热力学|化学|复变|数值/.test(s)) {
    return {
      category: '公共基础课',
      discipline: '数理与工程',
      toolPreset: 'math',
      hint: '推荐搭配手写演草板与公式解析'
    };
  }
  if (/经济|金融|会计|管理|市场营销|财务|法律|民法|刑法|宪法|法理学|商法/.test(s)) {
    return {
      category: '专业必修课',
      discipline: '经管与法学',
      toolPreset: 'memory',
      hint: '适合案例分析与知识点归纳'
    };
  }
  if (/解剖|生理|病理|药理|内科|外科|医学|护理|生物学|遗传|细胞/.test(s)) {
    return {
      category: '专业必修课',
      discipline: '医学与生命',
      toolPreset: 'memory',
      hint: '推荐搭配艾宾浩斯遗忘曲线复习'
    };
  }
  return { category: '专业必修课', discipline: '通用综合', toolPreset: 'general', hint: '' };
}

function getQuestionSubType(q) {
  if (!q) return '单选题';
  if (q.subType && String(q.subType).trim()) return String(q.subType).trim();

  const baseType = q.type || 'single_choice';
  if (baseType === 'single_choice') return '单选题';
  if (baseType === 'multi_choice') return '多选题';
  if (baseType === 'true_false') return '判断题';

  const stem = String(q.stem || '');
  const tagText = Array.isArray(q.tags) ? q.tags.join(' ') : '';
  const chap = String(q.chapter || '');
  const probe = `${stem.slice(0, 48)} ${tagText} ${chap}`;

  if (baseType === 'fill_blank') {
    if (/读程序|运行结果|输出结果|执行下列代码|执行以下/.test(probe)) return '读程序写结果';
    if (/代码补全|程序填空/.test(probe)) return '代码补全题';
    return '填空题';
  }

  // short_answer 智能细分为具体主观题型
  if (/图形分析|读图|看图|下图|如图所示|图示|图表分析|电路图|er图|e-r图|状态图/i.test(probe) || (q.image && /分析|图/.test(probe))) return '图形分析题';
  if (/论述题|试述|试论|论述/.test(probe)) return '论述题';
  if (/案例分析|材料分析|阅读材料|结合材料/.test(probe)) return '案例分析题';
  if (/名词解释|解释下列名词|概念解释/.test(probe)) return '名词解释';
  if (/计算题|求下列|计算其|试计算|求出/.test(probe)) return '计算题';
  if (/证明题|试证明|求证|证明：/.test(probe)) return '证明题';
  if (/思考题|谈谈你的|如何理解|思考与讨论/.test(probe)) return '思考题';
  if (/实验分析|实验题|实验步骤/.test(probe)) return '实验分析题';
  if (/改错|找出错误|代码纠错/.test(probe)) return '代码改错题';
  if (/读程序|运行结果|输出结果/.test(probe)) return '读程序写结果';
  return '简答题';
}

function getSubTypeFamily(q, subType) {
  const st = subType || getQuestionSubType(q);
  if (OBJECTIVE_SUBTYPE_SET.has(st)) return 'objective';
  if (SHORT_SUBTYPE_SET.has(st)) return 'short';
  const baseType = (q && q.type) || 'short_answer';
  if (baseType === 'single_choice' || baseType === 'multi_choice' || baseType === 'true_false') return 'objective';
  if (baseType === 'fill_blank') return 'short';
  return 'subjective';
}

const StoreIndex = (() => {
  let lastSig = '';
  let byCourse = new Map();
  let byId = new Map();

  function computeSig() {
    const qs = (typeof state !== 'undefined' && Array.isArray(state.questions)) ? state.questions : [];
    const firstId = qs.length ? qs[0].id : '';
    const lastId = qs.length ? qs[qs.length - 1].id : '';
    return `${qs.length}|${firstId}|${lastId}`;
  }

  function ensureFresh() {
    const sig = computeSig();
    if (sig === lastSig) return;
    lastSig = sig;
    byCourse = new Map();
    byId = new Map();
    const qs = (typeof state !== 'undefined' && Array.isArray(state.questions)) ? state.questions : [];
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      byId.set(q.id, q);
      let arr = byCourse.get(q.courseId);
      if (!arr) {
        arr = [];
        byCourse.set(q.courseId, arr);
      }
      arr.push(q);
    }
  }

  function invalidate() {
    lastSig = '';
  }

  function getCourseQuestions(courseId) {
    ensureFresh();
    return byCourse.get(courseId) || [];
  }

  function getQuestionById(qid) {
    ensureFresh();
    return byId.get(qid) || null;
  }

  function getCourseTypeSummary(courseId) {
    const qs = getCourseQuestions(courseId);
    const subMap = new Map();
    for (let i = 0; i < qs.length; i++) {
      const q = qs[i];
      const st = getQuestionSubType(q);
      const fam = getSubTypeFamily(q, st);
      let entry = subMap.get(st);
      if (!entry) {
        entry = { subType: st, family: fam, ids: [], count: 0, attempted: 0, correct: 0, unattemptedIds: [] };
        subMap.set(st, entry);
      }
      entry.ids.push(q.id);
      entry.count += 1;
      const rec = typeof getRecord === 'function' ? getRecord(q.id) : { attempts: 0, lastResult: null };
      if (rec.attempts > 0) {
        entry.attempted += 1;
        if (rec.lastResult === 'correct') entry.correct += 1;
      } else {
        entry.unattemptedIds.push(q.id);
      }
    }

    const groups = SUBTYPE_FAMILIES.map(f => {
      const items = [];
      subMap.forEach(entry => {
        if (entry.family === f.key) {
          entry.acc = entry.attempted > 0 ? Math.round((entry.correct / entry.attempted) * 100) : null;
          items.push(entry);
        }
      });
      // Sort standard types in natural order, then by count desc
      items.sort((a, b) => {
        const ia = SUBTYPE_SUGGESTIONS.indexOf(a.subType);
        const ib = SUBTYPE_SUGGESTIONS.indexOf(b.subType);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return b.count - a.count;
      });
      return { ...f, items };
    }).filter(g => g.items.length > 0);

    const allSubTypes = [];
    groups.forEach(g => g.items.forEach(it => allSubTypes.push(it)));

    return {
      total: qs.length,
      subTypeCount: allSubTypes.length,
      groups,
      allSubTypes
    };
  }

  return {
    invalidate,
    getCourseQuestions,
    getQuestionById,
    getCourseTypeSummary
  };
})();

// ==================== v6.1 全局统计缓存 + 极速图标缓存 + 按需公式渲染 ====================
const _iconSvgCache = new Map();

function renderIconsFast(container) {
  if (!container || !window.lucide) return;
  const targets = container.querySelectorAll('i[data-lucide]');
  if (!targets.length) return;
  const uncached = [];
  for (let i = 0; i < targets.length; i++) {
    const el = targets[i];
    const name = el.getAttribute('data-lucide') || '';
    const cls = el.getAttribute('class') || '';
    const sw = el.getAttribute('stroke-width') || '';
    const key = `${name}|${cls}|${sw}`;
    const cached = _iconSvgCache.get(key);
    if (cached) {
      el.outerHTML = cached;
    } else {
      uncached.push({ el, key });
    }
  }
  if (uncached.length) {
    window.lucide.createIcons({ nodes: [container] });
    // Populate cache from freshly replaced SVGs by re-scanning matching data-lucide
    container.querySelectorAll('svg[data-lucide]').forEach(svg => {
      const name = svg.getAttribute('data-lucide') || '';
      const cls = svg.getAttribute('class') || '';
      const sw = svg.getAttribute('stroke-width') || '';
      // Store under both full class and base lucide class keys
      const baseCls = cls.replace(/\blucide\b/g, '').replace(/\blucide-[a-z0-9-]+\b/g, '').replace(/\s+/g, ' ').trim();
      const k1 = `${name}|${baseCls}|${sw}`;
      const k2 = `${name}|${baseCls}|`;
      if (!_iconSvgCache.has(k1)) _iconSvgCache.set(k1, svg.outerHTML);
      if (!sw && !_iconSvgCache.has(k2)) _iconSvgCache.set(k2, svg.outerHTML);
    });
  }
}

function renderMathSmart(container) {
  if (!container || typeof renderMathIn !== 'function') return;
  const txt = container.textContent || '';
  if (txt.indexOf('$') === -1 && txt.indexOf('\\(') === -1 && txt.indexOf('\\[') === -1) return;
  renderMathIn(container);
}
