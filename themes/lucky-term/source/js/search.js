/* macOS Spotlight 风格全站聚焦搜索：
 * - 初始悬浮液态玻璃搜索条，输入或按 ↓ / Tab 平滑展开双栏（左分组列表 + 右 Quick Look 预览）
 * - 双层渐进索引：首屏秒加载 search-lite.json（文章元数据/刷题/术语词典/专栏），后台静默补全 search-body.json
 * - 原生级快捷键：⌘K / Ctrl+K / / 呼出，↑↓ 导航，Tab 切范围，↵ 打开，⌘↵ 新标签页，Esc 两段式清空/关闭
 */
(function () {
  'use strict';

  const modal = document.getElementById('search-modal');
  const panel = document.getElementById('search-panel');
  const input = document.getElementById('search-input');
  const clearBtn = document.getElementById('search-clear');
  const barHint = document.getElementById('sp-bar-hint');
  const drawer = document.getElementById('sp-drawer');
  const scopeBox = document.getElementById('sp-scopes');
  const statusEl = document.getElementById('sp-status');
  const resultsEl = document.getElementById('search-results');
  const previewEl = document.getElementById('sp-preview');
  if (!modal || !input || !resultsEl || !previewEl) return;

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  const LT = window.LT || {};
  const ROOT = LT.root || '/';
  const api = () => window.LT && window.LT.api;
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || '');

  // 按系统适配快捷键徽章（macOS: ⌘K / ⌘↵；Windows/Linux: Ctrl K / Ctrl↵）
  if (!isMac) {
    $$('[data-search-kbd]').forEach(el => { el.textContent = 'Ctrl K'; });
    $$('[data-mod-kbd]').forEach(el => { el.textContent = 'Ctrl'; });
  }

  const RECENT_KEY = 'lt-search-recent';
  const SCOPES = ['all', 'post', 'problem', 'glossary', 'series', 'action'];
  const DIFF_LABEL = { easy: '简单', medium: '中等', hard: '困难' };

  const ENTER_SVG = '<svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 2.5v4a1.5 1.5 0 0 1-1.5 1.5H2.5m0 0L4.8 5.7M2.5 8l2.3 2.3"/></svg>';
  const ICONS = {
    post: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/></svg>',
    glossary: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><path d="M9 7h6M9 11h4"/></svg>',
    problem: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m8 9-4 3 4 3M16 9l4 3-4 3M13 6l-2 12"/></svg>',
    series: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
    action: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>',
    recent: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    dark: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    light: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
    auto: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" stroke="none"/></svg>',
    focus: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/></svg>',
    music: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13M9 8l12-2"/><ellipse cx="6" cy="18" rx="3" ry="3"/><ellipse cx="18" cy="16" rx="3" ry="3"/></svg>',
    pomo: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M9 2h6"/></svg>',
    backup: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>',
    nav: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 5l7 7-7 7"/></svg>'
  };

  // 状态
  let lite = null;
  let litePromise = null;
  let bodies = null;
  let bodyLoading = false;
  let bodyPromise = null;
  let isOpen = false;
  let isExpanded = false;
  let scope = 'all';
  let composing = false;
  let flatItems = [];
  let activeIdx = -1;
  let closeTimer = 0;
  let lastTrigger = null;
  let previewingScheme = false;

  const getReadSet = () => new Set(store.get('lt-read', []));
  const getPbState = () => store.get('lt-pb-state', {});
  const getRecents = () => store.get(RECENT_KEY, []).filter(x => typeof x === 'string' && x.trim()).slice(0, 5);
  const saveRecent = q => {
    const clean = q.trim();
    if (!clean || clean.length > 40 || /^>/.test(clean)) return;
    const next = [clean, ...getRecents().filter(x => x !== clean)].slice(0, 5);
    store.set(RECENT_KEY, next);
  };
  const clearRecents = () => store.set(RECENT_KEY, []);

  // 构建全站快捷指令（动态读取当前状态：外观、专注模式、音乐、番茄钟、备份、页面导航）
  function buildActions() {
    const a = api();
    const curScheme = a ? a.getScheme() : 'auto';
    const schemes = (LT.schemes && LT.schemes.list) || [
      { id: 'auto', name: '跟随系统', mode: 'auto' },
      { id: 'liquid-dark', name: '液态深色', mode: 'dark' },
      { id: 'liquid-light', name: '液态浅色', mode: 'light' }
    ];
    const list = [];

    schemes.forEach(s => {
      const iconKey = s.id === 'auto' ? 'auto' : (s.mode === 'dark' ? 'dark' : 'light');
      const kw = s.id === 'auto'
        ? 'theme 主题 外观 跟随系统 自动 auto system'
        : (s.mode === 'dark' ? 'theme 主题 外观 深色 暗色 夜间 dark liquid-dark' : 'theme 主题 外观 浅色 亮色 日间 light liquid-light');
      list.push({
        type: 'action',
        id: 'scheme:' + s.id,
        schemeId: s.id,
        title: `外观：${s.name}`,
        sub: s.id === curScheme ? '当前已启用' : '选中可实时预览，回车应用',
        meta: s.id === curScheme ? '当前' : '外观',
        metaDone: s.id === curScheme,
        desc: s.id === 'auto'
          ? '根据 macOS / 系统浅色与深色模式自动切换液态玻璃外观。'
          : (s.mode === 'dark' ? '切换到深海棱镜 Nocturne Glass 液态深色外观。' : '切换到液态晨雾 Apple Liquid Glass 液态浅色外观。'),
        icon: iconKey,
        keywords: kw,
        run: () => { if (a) a.setScheme(s.id); closeSearch(true); }
      });
    });

    if (a && a.hasFocusToggle()) {
      const on = a.isFocus();
      list.push({
        type: 'action',
        id: 'act:focus',
        title: on ? '退出专注阅读' : '开启专注阅读',
        sub: '隐藏顶栏与目录，沉浸阅读正文（快捷键 F）',
        meta: on ? '已开启' : '阅读',
        metaDone: on,
        desc: '收起顶部导航、侧栏目录与页脚，保留居中纯净正文版面。',
        icon: 'focus',
        keywords: 'focus 专注 阅读 沉浸 隐藏 目录 全屏',
        run: () => { a.toggleFocus(); closeSearch(true); }
      });
    }

    if ($('[data-music-toggle]')) {
      list.push({
        type: 'action',
        id: 'act:music',
        title: '打开 / 收起音乐播放器',
        sub: '切换左下角液态玻璃背景音乐面板',
        meta: '工具',
        desc: '展开或收起随身背景音乐播放器，边读笔记边听音乐。',
        icon: 'music',
        keywords: 'music 音乐 播放器 歌单 bgm 听歌',
        run: () => { closeSearch(true); const b = $('[data-music-toggle]'); if (b) b.click(); }
      });
    }

    if ($('[data-pomo-toggle]')) {
      list.push({
        type: 'action',
        id: 'act:pomo',
        title: '打开 / 收起番茄钟',
        sub: '25 分钟专注计时与休息提醒',
        meta: '工具',
        desc: '展开或收起番茄钟面板，开始一轮 25 分钟无干扰学习。',
        icon: 'pomo',
        keywords: 'pomodoro 番茄钟 计时器 倒计时 专注 timer',
        run: () => { closeSearch(true); const b = $('[data-pomo-toggle]'); if (b) b.click(); }
      });
    }

    if ($('[data-backup-open]')) {
      list.push({
        type: 'action',
        id: 'act:backup',
        title: '备份 / 恢复本机学习记录',
        sub: '导出或导入已读文章、刷题 AC 与跟练进度',
        meta: '数据',
        desc: '将本机浏览器保存的阅读进度、题库通过记录和代码跟练记录打包导出或迁移到其他设备。',
        icon: 'backup',
        keywords: 'backup 备份 导出 导入 恢复 迁移 数据 学习记录',
        run: () => { closeSearch(true); if (a) a.openBackup(); }
      });
    }

    list.push(
      {
        type: 'action',
        id: 'nav:review',
        title: '打开复习本',
        sub: '回顾薄弱题目与间隔重复卡片',
        meta: '页面',
        url: ROOT + 'review/',
        desc: '集中查看本机记录的待复习题目与学习轨迹。',
        icon: 'nav',
        keywords: 'review 复习 错题 回顾 记忆'
      },
      {
        type: 'action',
        id: 'nav:problems',
        title: '前往在线刷题题库',
        sub: '浏览器内直接写 C++ / Python / JS 并判题',
        meta: '页面',
        url: ROOT + 'problems/',
        desc: '100+ 精选算法与数据结构练习题，支持在线运行、测试与参考解答。',
        icon: 'problem',
        keywords: 'problems 刷题 题库 leetcode 算法 ide 做题'
      },
      {
        type: 'action',
        id: 'nav:column',
        title: '浏览全部专栏',
        sub: '按系统路线循序渐进阅读技术专栏',
        meta: '页面',
        url: ROOT + 'column/',
        desc: '查看 C/C++、设计模式、数据结构、计算机网络、Linux、MySQL 与 Qt 等全部体系化专栏。',
        icon: 'series',
        keywords: 'column series 专栏 路线 目录'
      },
      {
        type: 'action',
        id: 'nav:archives',
        title: '前往文章归档',
        sub: '按时间轴与标签浏览全部文章',
        meta: '页面',
        url: ROOT + 'archives/',
        desc: '按年份与标签快速定位站内所有技术文章与随笔。',
        icon: 'nav',
        keywords: 'archives tags 归档 标签 全部文章 时间轴'
      }
    );

    return list;
  }

  // 双层渐进索引加载
  function ensureLite() {
    if (lite) return Promise.resolve(lite);
    if (!litePromise) {
      const url = LT.searchLite || (ROOT + 'search-lite.json');
      litePromise = fetch(url)
        .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(data => {
          // 预处理小写检索字段，保证打字 0ms 响应
          const posts = (data.posts || []).map((p, idx) => ({
            ...p,
            _idx: idx,
            _tl: (p.t || '').toLowerCase(),
            _sl: (p.s || '').toLowerCase(),
            _chl: (p.ch || '').toLowerCase(),
            _gl: (p.g || []).join(' ').toLowerCase(),
            _dl: (p.d || '').toLowerCase()
          }));
          const problems = (data.problems || []).map(p => ({
            ...p,
            _tl: (p.t || '').toLowerCase(),
            _slugl: (p.slug || '').toLowerCase(),
            _gl: (p.g || []).join(' ').toLowerCase(),
            _dl: (p.d || '').toLowerCase(),
            _dfzh: (DIFF_LABEL[p.df] || '').toLowerCase()
          }));
          const glossary = (data.glossary || []).map(g => ({
            ...g,
            _tl: (g.t || '').toLowerCase(),
            _enl: (g.en || '').toLowerCase(),
            _all: (g.al || []).map(x => x.toLowerCase()),
            _dl: (g.d || '').toLowerCase()
          }));
          const series = (data.series || []).map(s => ({
            ...s,
            _tl: (s.t || '').toLowerCase(),
            _ll: (s.l || '').toLowerCase(),
            _dl: (s.d || '').toLowerCase()
          }));
          lite = { posts, problems, glossary, series };
          return lite;
        })
        .catch(() => { litePromise = null; return null; });
    }
    return litePromise;
  }

  function ensureBody() {
    if (bodies) return Promise.resolve(bodies);
    if (!bodyPromise) {
      bodyLoading = true;
      const url = LT.searchBody || (ROOT + 'search-body.json');
      bodyPromise = fetch(url)
        .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(arr => {
          bodies = Array.isArray(arr) ? arr.map(t => ({ raw: t || '', low: (t || '').toLowerCase() })) : [];
          bodyLoading = false;
          // 正文索引到达后，若用户正在搜索文章且弹窗开着，静默刷新补全正文结果
          if (isOpen && isExpanded && input.value.trim()) render(false);
          return bodies;
        })
        .catch(() => { bodyLoading = false; bodyPromise = null; return null; });
    }
    return bodyPromise;
  }

  // 高亮工具
  function highlight(text, kws) {
    const raw = String(text || '');
    if (!kws || !kws.length) return esc(raw);
    const cleaned = kws.filter(Boolean).sort((a, b) => b.length - a.length);
    if (!cleaned.length) return esc(raw);
    const re = new RegExp('(' + cleaned.map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
    return esc(raw).replace(re, '<mark>$1</mark>');
  }

  // 从长正文截取最多 2 段互不重叠的高亮上下文摘要
  function extractSnippets(raw, low, kws, maxCount) {
    if (!raw || !kws.length) return [];
    const snippets = [];
    const usedRanges = [];
    for (const kw of kws) {
      let from = 0;
      while (snippets.length < maxCount) {
        const pos = low.indexOf(kw, from);
        if (pos < 0) break;
        const start = Math.max(0, pos - 34);
        const end = Math.min(raw.length, pos + kw.length + 78);
        const overlap = usedRanges.some(([s, e]) => !(end < s || start > e));
        if (!overlap) {
          usedRanges.push([start, end]);
          snippets.push((start > 0 ? '…' : '') + raw.slice(start, end).trim() + (end < raw.length ? '…' : ''));
        }
        from = pos + kw.length + 40;
        if (snippets.length >= maxCount) break;
      }
      if (snippets.length >= maxCount) break;
    }
    return snippets;
  }

  // 评分与匹配引擎
  function searchAll(rawQuery, activeScope) {
    const readSet = getReadSet();
    const pbState = getPbState();
    const actions = buildActions();

    // 支持 `>` 前缀快速进入指令模式
    let q = rawQuery.trim();
    let effectiveScope = activeScope;
    if (q.startsWith('>')) {
      effectiveScope = 'action';
      q = q.slice(1).trim();
    }
    const lower = q.toLowerCase();
    const kws = lower.split(/\s+/).filter(Boolean);
    if (!kws.length && effectiveScope === 'action') {
      return {
        groups: [{ label: '快捷指令', items: actions }],
        kws: [],
        total: actions.length
      };
    }

    const want = type => effectiveScope === 'all' || effectiveScope === type;
    const isIdQuery = /^#?\d+$/.test(lower);
    const idNum = isIdQuery ? Number(lower.replace('#', '')) : NaN;

    const hits = { glossary: [], problem: [], series: [], post: [], action: [] };

    // 1. 术语词典
    if (lite && want('glossary')) {
      for (const g of lite.glossary) {
        let score = 0;
        let ok = true;
        for (const k of kws) {
          let s = 0;
          if (g._tl === k || g._enl === k || g._all.includes(k)) s = 128;
          else if (g._tl.startsWith(k) || g._enl.startsWith(k) || g._all.some(a => a.startsWith(k))) s = 92;
          else if (g._tl.includes(k) || g._enl.includes(k) || g._all.some(a => a.includes(k))) s = 62;
          else if (g._dl.includes(k)) s = 22;
          if (!s) { ok = false; break; }
          score += s;
        }
        if (ok) {
          hits.glossary.push({
            type: 'glossary',
            score,
            title: g.t,
            sub: g.en || g.d,
            meta: '术语',
            url: g.u || '',
            data: g
          });
        }
      }
      hits.glossary.sort((a, b) => b.score - a.score);
    }

    // 2. 刷题题库
    if (lite && want('problem')) {
      for (const p of lite.problems) {
        let score = 0;
        let ok = true;
        if (isIdQuery && p.id === idNum) {
          score = 140;
        } else {
          for (const k of kws) {
            const cleanK = k.replace(/^#/, '');
            let s = 0;
            if (String(p.id) === cleanK) s = 125;
            else if (p._tl === k || p._slugl === k) s = 115;
            else if (p._tl.startsWith(k) || p._slugl.startsWith(k)) s = 86;
            else if (p._tl.includes(k) || p._slugl.includes(k)) s = 58;
            else if (p._gl.includes(k) || p._dfzh === k) s = 34;
            else if (p._dl.includes(k)) s = 16;
            if (!s) { ok = false; break; }
            score += s;
          }
        }
        if (ok) {
          const ac = pbState[p.slug] && pbState[p.slug].status === 'ac';
          hits.problem.push({
            type: 'problem',
            score,
            title: `${p.id}. ${p.t}`,
            sub: `${DIFF_LABEL[p.df] || p.df}${p.g && p.g.length ? ' · ' + p.g.slice(0, 3).join(' / ') : ''}`,
            meta: ac ? '✓ AC' : (DIFF_LABEL[p.df] || ''),
            metaDone: ac,
            url: p.u,
            data: { ...p, ac }
          });
        }
      }
      hits.problem.sort((a, b) => b.score - a.score || (a.data.id - b.data.id));
    }

    // 3. 专栏
    if (lite && want('series')) {
      for (const s of lite.series) {
        let score = 0;
        let ok = true;
        for (const k of kws) {
          let sc = 0;
          if (s._tl === k || s.k === k) sc = 118;
          else if (s._tl.startsWith(k) || s._ll.startsWith(k)) sc = 85;
          else if (s._tl.includes(k) || s._ll.includes(k)) sc = 56;
          else if (s._dl.includes(k)) sc = 20;
          if (!sc) { ok = false; break; }
          score += sc;
        }
        if (ok) {
          const total = (s.ps || []).length;
          const done = (s.ps || []).filter(u => readSet.has(u)).length;
          hits.series.push({
            type: 'series',
            score,
            title: s.t,
            sub: s.l ? `${s.l} · ${total} 篇` : `${total} 篇`,
            meta: done > 0 ? `${done}/${total}` : '专栏',
            metaDone: total > 0 && done === total,
            url: s.u,
            color: s.c,
            data: { ...s, done, total }
          });
        }
      }
      hits.series.sort((a, b) => b.score - a.score);
    }

    // 4. 文章（支持 lite + 后台加载完后的 body 全文检索）
    if (lite && want('post')) {
      for (const p of lite.posts) {
        const bodyEntry = bodies && bodies[p._idx];
        const bodyLow = bodyEntry ? bodyEntry.low : '';
        let score = 0;
        let ok = true;
        let bodyMatched = false;

        for (const k of kws) {
          let s = 0;
          if (p._tl === k) s = 116;
          else if (p._tl.startsWith(k)) s = 84;
          else if (p._tl.includes(k)) s = 56;
          else if (p._gl.includes(k)) s = 32;
          else if (p._sl.includes(k) || p._chl.includes(k)) s = 26;
          else if (p._dl.includes(k)) s = 18;

          if (bodyLow && bodyLow.includes(k)) {
            bodyMatched = true;
            // 对正文出现次数做对数封顶，防止超长文章靠堆词压过精准标题
            let cnt = 0, pos = 0;
            while (cnt < 24 && (pos = bodyLow.indexOf(k, pos)) >= 0) { cnt++; pos += k.length; }
            const bodyBonus = 10 + Math.min(16, Math.round(Math.log2(cnt + 1) * 5));
            s = s ? s + Math.min(8, Math.round(bodyBonus / 3)) : bodyBonus;
          }

          if (!s) { ok = false; break; }
          score += s;
        }

        if (ok) {
          const isRead = readSet.has(p.u);
          let snippets = [];
          if (bodyMatched && bodyEntry) {
            snippets = extractSnippets(bodyEntry.raw, bodyEntry.low, kws, 2);
          }
          if (!snippets.length && p.d) snippets = [p.d];
          hits.post.push({
            type: 'post',
            score,
            title: p.t,
            sub: [p.s, p.ch].filter(Boolean).join(' · ') || '文章',
            meta: isRead ? '✓ 已读' : (p.no || ''),
            metaDone: isRead,
            url: p.u,
            color: p.c,
            snippets,
            data: { ...p, isRead }
          });
        }
      }
      hits.post.sort((a, b) => b.score - a.score);
    }

    // 5. 快捷指令
    if (want('action')) {
      for (const act of actions) {
        const tl = act.title.toLowerCase();
        const kl = (act.keywords || '').toLowerCase();
        let score = 0;
        let ok = true;
        for (const k of kws) {
          let s = 0;
          if (tl === k || kl.split(/\s+/).includes(k)) s = 112;
          else if (tl.startsWith(k) || kl.split(/\s+/).some(w => w.startsWith(k))) s = 82;
          else if (tl.includes(k) || kl.includes(k)) s = 54;
          if (!s) { ok = false; break; }
          score += s;
        }
        if (ok) hits.action.push({ ...act, score });
      }
      hits.action.sort((a, b) => b.score - a.score);
    }

    // 组装分组（all 模式下提取「最佳匹配」）
    const groups = [];
    const total = hits.glossary.length + hits.problem.length + hits.series.length + hits.post.length + hits.action.length;

    if (effectiveScope === 'all') {
      const topCandidates = [
        hits.glossary[0],
        hits.problem[0],
        hits.series[0],
        hits.post[0],
        hits.action[0]
      ].filter(Boolean).sort((a, b) => b.score - a.score);

      const top = topCandidates[0];
      let topUsed = null;
      if (top && top.score >= 82) {
        topUsed = top;
        groups.push({ label: '最佳匹配', items: [top] });
      }
      const pick = (arr, limit) => arr.filter(x => x !== topUsed).slice(0, limit);
      const sections = [
        { label: '术语词典', items: pick(hits.glossary, 4), prio: 4 },
        { label: '刷题题库', items: pick(hits.problem, 5), prio: 3 },
        { label: '专栏', items: pick(hits.series, 4), prio: 2 },
        { label: '文章', items: pick(hits.post, 8), prio: 1 },
        { label: '快捷指令', items: pick(hits.action, 4), prio: 0 }
      ].filter(sec => sec.items.length);
      // 按各分组最高命中分动态排位，避免仅释义顺带提及的分组压过标题直接命中的分组
      sections.sort((a, b) => (b.items[0].score - a.items[0].score) || (b.prio - a.prio));
      sections.forEach(sec => groups.push({ label: sec.label, items: sec.items }));
    } else {
      const map = {
        post: ['文章', hits.post.slice(0, 24)],
        problem: ['刷题题库', hits.problem.slice(0, 24)],
        glossary: ['术语词典', hits.glossary.slice(0, 24)],
        series: ['专栏', hits.series.slice(0, 16)],
        action: ['快捷指令', hits.action]
      };
      const [label, items] = map[effectiveScope] || ['结果', []];
      if (items.length) groups.push({ label, items });
    }

    return { groups, kws, total };
  }

  // 空输入浏览态（按 ↓ / Tab / 点击「↓ 浏览」展开）
  function buildZeroQuery() {
    const groups = [];
    const readSet = getReadSet();

    if (scope === 'all') {
      const recents = getRecents();
      if (recents.length) {
        groups.push({
          label: '最近搜索',
          clearable: true,
          items: recents.map(q => ({
            type: 'recent',
            title: q,
            sub: '按回车重新检索',
            meta: '历史',
            query: q
          }))
        });
      }

      // 继续学习推荐（联动 lt-read 与专栏路线）
      const continueItems = [];
      if (lite && lite.series.length) {
        const postByUrl = new Map(lite.posts.map(p => [p.u, p]));
        for (const s of lite.series) {
          const nextUrl = (s.ps || []).find(u => !readSet.has(u));
          if (nextUrl && postByUrl.has(nextUrl)) {
            const p = postByUrl.get(nextUrl);
            continueItems.push({
              type: 'post',
              title: p.t,
              sub: `继续 · ${s.t}${p.ch ? ' / ' + p.ch : ''}`,
              meta: p.no || '下一篇',
              url: p.u,
              color: s.c,
              snippets: p.d ? [p.d] : [],
              data: { ...p, isRead: false }
            });
            if (continueItems.length >= 2) break;
          }
        }
      }
      if (continueItems.length) {
        groups.push({ label: '继续学习', items: continueItems });
      }

      groups.push({ label: '常用指令', items: buildActions().slice(0, 7) });
      return { groups, kws: [], total: 0 };
    }

    // 在特定 scope 下的空输入浏览
    if (scope === 'action') {
      const acts = buildActions();
      return { groups: [{ label: '快捷指令', items: acts }], kws: [], total: acts.length };
    }
    if (!lite) return { groups: [], kws: [], total: 0 };

    if (scope === 'post') {
      const items = lite.posts.slice(0, 14).map(p => {
        const isRead = readSet.has(p.u);
        return {
          type: 'post', title: p.t, sub: [p.s, p.ch].filter(Boolean).join(' · ') || '文章',
          meta: isRead ? '✓ 已读' : (p.no || ''), metaDone: isRead,
          url: p.u, color: p.c, snippets: p.d ? [p.d] : [], data: { ...p, isRead }
        };
      });
      return { groups: [{ label: '最新文章', items }], kws: [], total: lite.posts.length };
    }
    if (scope === 'problem') {
      const pbState = getPbState();
      const items = lite.problems.slice(0, 16).map(p => {
        const ac = pbState[p.slug] && pbState[p.slug].status === 'ac';
        return {
          type: 'problem', title: `${p.id}. ${p.t}`,
          sub: `${DIFF_LABEL[p.df] || p.df}${p.g && p.g.length ? ' · ' + p.g.slice(0, 3).join(' / ') : ''}`,
          meta: ac ? '✓ AC' : (DIFF_LABEL[p.df] || ''), metaDone: ac,
          url: p.u, data: { ...p, ac }
        };
      });
      return { groups: [{ label: '精选刷题', items }], kws: [], total: lite.problems.length };
    }
    if (scope === 'glossary') {
      const items = lite.glossary.slice(0, 16).map(g => ({
        type: 'glossary', title: g.t, sub: g.en || g.d, meta: '术语', url: g.u || '', data: g
      }));
      return { groups: [{ label: '常用术语词典', items }], kws: [], total: lite.glossary.length };
    }
    if (scope === 'series') {
      const items = lite.series.map(s => {
        const total = (s.ps || []).length;
        const done = (s.ps || []).filter(u => readSet.has(u)).length;
        return {
          type: 'series', title: s.t, sub: s.l ? `${s.l} · ${total} 篇` : `${total} 篇`,
          meta: done > 0 ? `${done}/${total}` : '专栏', metaDone: total > 0 && done === total,
          url: s.u, color: s.c, data: { ...s, done, total }
        };
      });
      return { groups: [{ label: '全部专栏', items }], kws: [], total: lite.series.length };
    }
    return { groups: [], kws: [], total: 0 };
  }

  function badgeHtml(item) {
    if (item.type === 'series') {
      return `<span class="sp-badge sp-badge-series"><span class="sp-series-dot" style="--sc:${esc(item.color || 'var(--accent)')}"></span></span>`;
    }
    if (item.type === 'action') {
      return `<span class="sp-badge sp-badge-action">${ICONS[item.icon] || ICONS.action}</span>`;
    }
    return `<span class="sp-badge sp-badge-${esc(item.type)}">${ICONS[item.type] || ICONS.post}</span>`;
  }

  // 右栏 Quick Look 实时预览渲染
  function renderPreview(item, kws) {
    // 若离开外观选项，恢复已保存主题
    const a = api();
    if (item && item.schemeId && a) {
      a.applyScheme(item.schemeId);
      previewingScheme = true;
    } else if (previewingScheme && a) {
      a.revertScheme();
      previewingScheme = false;
    }

    if (!item) {
      previewEl.innerHTML = `
        <div class="sp-pv-center">
          <div class="sp-pv-hero-ico">${ICONS.post}</div>
          <h3 class="sp-pv-title">全站聚焦搜索</h3>
          <div class="sp-pv-body">
            <span>支持文章全文、100+ 刷题、术语词典、专栏与快捷指令</span>
            <span>试试输入 <b>RAII</b>、<b>#1</b>、<b>TCP</b> 或 <b>&gt; 深色</b></span>
          </div>
        </div>`;
      return;
    }

    if (item.type === 'glossary') {
      const g = item.data;
      const aliases = (g.al || []).length ? `<div class="sp-pv-alias">别名：${esc(g.al.join('、'))}</div>` : '';
      previewEl.innerHTML = `
        <div class="sp-pv">
          <div class="sp-pv-eyebrow">
            <span class="sp-pv-pill">词典释义</span>
          </div>
          <h3 class="sp-pv-title">${highlight(g.t, kws)}</h3>
          ${g.en ? `<p class="sp-pv-en">${highlight(g.en, kws)}</p>` : ''}
          <div class="sp-pv-body">
            <p class="sp-pv-dict">${highlight(g.d, kws)}</p>
            ${aliases}
          </div>
          <div class="sp-pv-actions">
            ${g.u
              ? `<a class="sp-pv-cta" href="${esc(g.u)}">详细讲解 <kbd>${ENTER_SVG}</kbd></a><span class="sp-pv-meta-foot">${esc(g.pt || '')}</span>`
              : '<span class="sp-pv-meta-foot">内置术语词典</span>'}
          </div>
        </div>`;
      return;
    }

    if (item.type === 'post') {
      const p = item.data;
      const tags = (p.g || []).slice(0, 6).map(t => `<span class="sp-pv-tag"># ${highlight(t, kws)}</span>`).join('');
      const snips = (item.snippets && item.snippets.length ? item.snippets : (p.d ? [p.d] : []))
        .map(sn => `<p class="sp-pv-snippet">${highlight(sn, kws)}</p>`).join('');
      previewEl.innerHTML = `
        <div class="sp-pv">
          <div class="sp-pv-eyebrow">
            ${p.s ? `<span class="sp-pv-pill"><i style="--sc:${esc(p.c || 'var(--accent)')}"></i>${esc(p.s)}</span>` : '<span class="sp-pv-pill">文章</span>'}
            ${p.ch ? `<span>${esc(p.no ? p.no + ' · ' : '')}${esc(p.ch)}</span>` : ''}
            ${p.isRead ? '<span class="sp-pv-pill is-ok">✓ 已读</span>' : ''}
          </div>
          <h3 class="sp-pv-title">${highlight(p.t, kws)}</h3>
          ${tags ? `<div class="sp-pv-tags">${tags}</div>` : ''}
          ${snips ? `<div class="sp-pv-body">${snips}</div>` : ''}
          <div class="sp-pv-actions">
            <a class="sp-pv-cta" href="${esc(p.u)}">阅读全文 <kbd>${ENTER_SVG}</kbd></a>
            ${p.w ? `<span class="sp-pv-meta-foot">约 ${p.w.toLocaleString()} 字</span>` : ''}
          </div>
        </div>`;
      return;
    }

    if (item.type === 'problem') {
      const p = item.data;
      const diffName = DIFF_LABEL[p.df] || p.df;
      const tags = (p.g || []).map(t => `<span class="sp-pv-tag">${highlight(t, kws)}</span>`).join('');
      previewEl.innerHTML = `
        <div class="sp-pv">
          <div class="sp-pv-eyebrow">
            <span class="sp-pv-pill">刷题 #${esc(p.id)}</span>
            <span class="sp-pv-pill is-${esc(p.df)}">${esc(diffName)}</span>
            ${p.ac ? '<span class="sp-pv-pill is-ok">✓ 已通过</span>' : ''}
          </div>
          <h3 class="sp-pv-title">${highlight(p.t, kws)}</h3>
          ${tags ? `<div class="sp-pv-tags">${tags}</div>` : ''}
          ${p.d ? `<div class="sp-pv-body"><p class="sp-pv-snippet">${highlight(p.d, kws)}</p></div>` : ''}
          <div class="sp-pv-actions">
            <a class="sp-pv-cta" href="${esc(p.u)}">${p.ac ? '再次挑战' : '开始刷题'} <kbd>${ENTER_SVG}</kbd></a>
            <span class="sp-pv-meta-foot">C++ · Python · JS 在线判题</span>
          </div>
        </div>`;
      return;
    }

    if (item.type === 'series') {
      const s = item.data;
      const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
      previewEl.innerHTML = `
        <div class="sp-pv">
          <div class="sp-pv-eyebrow">
            <span class="sp-pv-pill"><i style="--sc:${esc(s.c || 'var(--accent)')}"></i>系统专栏</span>
            ${s.l ? `<span class="sp-pv-pill">${esc(s.l)}</span>` : ''}
          </div>
          <h3 class="sp-pv-title">${highlight(s.t, kws)}</h3>
          ${s.d ? `<div class="sp-pv-body"><p class="sp-pv-dict">${highlight(s.d, kws)}</p></div>` : ''}
          <div class="sp-pv-prog">
            <div class="sp-pv-prog-head">
              <span>学习进度</span>
              <strong>${s.done} / ${s.total} 篇（${pct}%）</strong>
            </div>
            <div class="sp-pv-prog-track"><div class="sp-pv-prog-fill" style="width:${pct}%"></div></div>
          </div>
          <div class="sp-pv-actions">
            <a class="sp-pv-cta" href="${esc(s.u)}">进入专栏 <kbd>${ENTER_SVG}</kbd></a>
            <span class="sp-pv-meta-foot">共 ${s.total} 篇系统笔记</span>
          </div>
        </div>`;
      return;
    }

    if (item.type === 'recent') {
      previewEl.innerHTML = `
        <div class="sp-pv-center">
          <div class="sp-pv-hero-ico">${ICONS.recent}</div>
          <h3 class="sp-pv-title">「${esc(item.title)}」</h3>
          <div class="sp-pv-body"><span>最近一次检索记录，按回车立即重新搜索</span></div>
          <div class="sp-pv-actions" style="justify-content:center">
            <button type="button" class="sp-pv-cta" data-pv-run>立即检索 <kbd>${ENTER_SVG}</kbd></button>
          </div>
        </div>`;
      return;
    }

    // 快捷指令
    previewEl.innerHTML = `
      <div class="sp-pv-center">
        <div class="sp-pv-hero-ico">${ICONS[item.icon] || ICONS.action}</div>
        <h3 class="sp-pv-title">${highlight(item.title, kws)}</h3>
        <div class="sp-pv-body">
          <span>${esc(item.desc || item.sub || '')}</span>
          ${item.schemeId ? '<span class="sp-pv-alias">背景已实时预览该外观效果</span>' : ''}
        </div>
        <div class="sp-pv-actions" style="justify-content:center">
          ${item.url
            ? `<a class="sp-pv-cta" href="${esc(item.url)}">前往页面 <kbd>${ENTER_SVG}</kbd></a>`
            : `<button type="button" class="sp-pv-cta" data-pv-run>执行指令 <kbd>${ENTER_SVG}</kbd></button>`}
        </div>
      </div>`;
  }

  let currentKws = [];

  function setActive(idx, scrollIntoView) {
    if (!flatItems.length) {
      activeIdx = -1;
      renderPreview(null, currentKws);
      return;
    }
    activeIdx = ((idx % flatItems.length) + flatItems.length) % flatItems.length;
    const rows = $$('.sp-item', resultsEl);
    rows.forEach((el, i) => {
      const on = i === activeIdx;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-selected', String(on));
    });
    if (scrollIntoView && rows[activeIdx]) {
      rows[activeIdx].scrollIntoView({ block: 'nearest' });
    }
    renderPreview(flatItems[activeIdx], currentKws);
  }

  function setExpanded(on) {
    if (isExpanded === on) return;
    isExpanded = on;
    modal.classList.toggle('is-expanded', on);
    if (drawer) drawer.setAttribute('aria-hidden', String(!on));
    if (!on) {
      flatItems = [];
      activeIdx = -1;
      if (previewingScheme && api()) { api().revertScheme(); previewingScheme = false; }
    }
  }

  function updateScopeUI() {
    $$('.sp-scope', scopeBox).forEach(btn => {
      const on = btn.dataset.scope === scope;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', String(on));
    });
  }

  function render(resetActive) {
    const q = input.value.trim();
    clearBtn.hidden = !q;

    if (!isExpanded) return;

    const res = q ? searchAll(q, scope) : buildZeroQuery();
    currentKws = res.kws || [];
    flatItems = [];

    if (q) {
      const suffix = bodyLoading ? ' · 正文索引加载中…' : '';
      statusEl.textContent = res.total ? `${res.total} 条匹配${suffix}` : (bodyLoading ? '正在加载正文索引…' : '无匹配');
    } else {
      statusEl.textContent = res.total ? `共 ${res.total} 项` : '聚焦推荐';
    }

    if (!res.groups.length) {
      resultsEl.innerHTML = `<li class="sp-empty"><strong>没有找到「${esc(q)}」</strong>试试更换关键词、按 Tab 切换分类，或输入 <code>&gt;</code> 查看站内指令</li>`;
      setActive(-1, false);
      return;
    }

    let html = '';
    for (const grp of res.groups) {
      html += `<li class="sp-group" role="presentation"><span>${esc(grp.label)}</span>${grp.clearable ? '<button type="button" class="sp-group-action" data-clear-recent>清空</button>' : ''}</li>`;
      for (const item of grp.items) {
        const idx = flatItems.length;
        flatItems.push(item);
        html += `<li class="sp-item" role="option" aria-selected="false" data-idx="${idx}">
          ${badgeHtml(item)}
          <span class="sp-item-main">
            <span class="sp-item-title">${highlight(item.title, currentKws)}</span>
            ${item.sub ? `<span class="sp-item-sub">${highlight(item.sub, currentKws)}</span>` : ''}
          </span>
          ${item.meta ? `<span class="sp-item-meta${item.metaDone ? ' is-done' : ''}">${esc(item.meta)}</span>` : ''}
        </li>`;
      }
    }
    resultsEl.innerHTML = html;

    const targetIdx = resetActive || activeIdx < 0 || activeIdx >= flatItems.length ? 0 : activeIdx;
    setActive(targetIdx, false);
  }

  function executeItem(item, newTab) {
    if (!item) return;
    if (item.type === 'recent') {
      input.value = item.query;
      scope = 'all';
      updateScopeUI();
      setExpanded(true);
      ensureBody();
      render(true);
      input.focus();
      return;
    }
    if (typeof item.run === 'function') {
      item.run();
      return;
    }
    if (item.url) {
      if (input.value.trim()) saveRecent(input.value.trim());
      if (newTab) {
        window.open(item.url, '_blank', 'noopener');
      } else {
        closeSearch(true);
        location.href = item.url;
      }
    }
  }

  async function openSearch() {
    if (isOpen) { input.focus(); return; }
    clearTimeout(closeTimer);
    lastTrigger = document.activeElement;
    isOpen = true;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';

    // 每次呼出默认恢复纯净悬浮玻璃搜索条（若框内无内容）
    const hasText = !!input.value.trim();
    clearBtn.hidden = !hasText;
    setExpanded(hasText);
    updateScopeUI();

    requestAnimationFrame(() => modal.classList.add('is-open'));
    input.focus();
    if (hasText) input.select();

    // 首屏秒拉 lite 索引，同时静默预热正文索引
    const loaded = await ensureLite();
    if (loaded && isOpen && isExpanded) render(false);
    if (hasText) ensureBody();
  }

  function closeSearch(immediate) {
    if (!isOpen) return;
    isOpen = false;
    modal.classList.remove('is-open');
    document.body.style.overflow = '';
    input.blur();
    if (previewingScheme && api()) { api().revertScheme(); previewingScheme = false; }

    const finish = () => {
      if (isOpen) return;
      modal.hidden = true;
      setExpanded(false);
      if (lastTrigger && typeof lastTrigger.focus === 'function' && document.contains(lastTrigger)) {
        lastTrigger.focus({ preventScroll: true });
      }
    };
    clearTimeout(closeTimer);
    if (immediate) finish();
    else closeTimer = setTimeout(finish, 185);
  }

  // 事件绑定
  $$('[data-search-open]').forEach(btn => btn.addEventListener('click', e => {
    e.preventDefault();
    openSearch();
  }));
  $$('[data-search-close]').forEach(el => el.addEventListener('click', () => closeSearch(false)));

  clearBtn.addEventListener('click', () => {
    input.value = '';
    clearBtn.hidden = true;
    scope = 'all';
    updateScopeUI();
    setExpanded(false);
    input.focus();
  });

  if (barHint) {
    barHint.addEventListener('click', async () => {
      setExpanded(true);
      input.focus();
      await ensureLite();
      render(true);
    });
  }

  scopeBox.addEventListener('click', async e => {
    const btn = e.target.closest('.sp-scope');
    if (!btn) return;
    scope = btn.dataset.scope;
    updateScopeUI();
    setExpanded(true);
    await ensureLite();
    if (input.value.trim()) ensureBody();
    render(true);
    input.focus();
  });

  // 中文输入法合成态防闪烁
  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => {
    composing = false;
    onInput();
  });

  async function onInput() {
    if (composing) return;
    const q = input.value.trim();
    clearBtn.hidden = !q;
    if (!q) {
      scope = 'all';
      updateScopeUI();
      setExpanded(false);
      return;
    }
    setExpanded(true);
    await ensureLite();
    ensureBody();
    render(true);
  }
  input.addEventListener('input', onInput);

  input.addEventListener('keydown', async e => {
    if (e.isComposing || composing) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isExpanded) {
        setExpanded(true);
        await ensureLite();
        render(true);
      } else {
        setActive(activeIdx + 1, true);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (isExpanded) setActive(activeIdx - 1, true);
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const idx = SCOPES.indexOf(scope);
      scope = SCOPES[(idx + (e.shiftKey ? -1 : 1) + SCOPES.length) % SCOPES.length];
      updateScopeUI();
      if (!isExpanded) {
        setExpanded(true);
        await ensureLite();
      }
      if (input.value.trim()) ensureBody();
      render(true);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (!isExpanded && input.value.trim()) {
        setExpanded(true);
        await ensureLite();
        render(true);
      }
      const item = flatItems[activeIdx];
      if (item) executeItem(item, e.metaKey || e.ctrlKey);
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      // 两段式 Esc：有输入文字时先清空回到纯净悬浮搜索条，再按 Esc 关闭
      if (input.value.trim()) {
        input.value = '';
        clearBtn.hidden = true;
        scope = 'all';
        updateScopeUI();
        setExpanded(false);
      } else {
        closeSearch(false);
      }
    }
  });

  // 列表悬停同步右侧预览、点击立即打开
  resultsEl.addEventListener('mousemove', e => {
    const li = e.target.closest('.sp-item');
    if (!li) return;
    const idx = Number(li.dataset.idx);
    if (!Number.isNaN(idx) && idx !== activeIdx) setActive(idx, false);
  });
  resultsEl.addEventListener('click', e => {
    const clearRec = e.target.closest('[data-clear-recent]');
    if (clearRec) {
      e.preventDefault();
      clearRecents();
      render(true);
      input.focus();
      return;
    }
    const li = e.target.closest('.sp-item');
    if (!li) return;
    e.preventDefault();
    const idx = Number(li.dataset.idx);
    executeItem(flatItems[idx], e.metaKey || e.ctrlKey);
  });

  previewEl.addEventListener('click', e => {
    const runBtn = e.target.closest('[data-pv-run]');
    if (runBtn && flatItems[activeIdx]) {
      e.preventDefault();
      executeItem(flatItems[activeIdx], false);
      return;
    }
    const link = e.target.closest('a.sp-pv-cta');
    if (link && input.value.trim()) saveRecent(input.value.trim());
  });

  // 全局快捷键：⌘K / Ctrl+K / / 呼出，Esc 关闭
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isOpen) {
      e.preventDefault();
      if (input.value.trim()) {
        input.value = '';
        clearBtn.hidden = true;
        scope = 'all';
        updateScopeUI();
        setExpanded(false);
        input.focus();
      } else {
        closeSearch(false);
      }
      return;
    }
    const modK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
    if (modK) {
      e.preventDefault();
      if (isOpen) closeSearch(false);
      else openSearch();
      return;
    }
    const el = document.activeElement;
    const typing = el && (/input|textarea|select/i.test(el.tagName) || el.isContentEditable);
    if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && e.key === '/') {
      e.preventDefault();
      openSearch();
    }
  });
})();
