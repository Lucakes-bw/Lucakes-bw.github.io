/**
 * 全站聚焦搜索双层索引：
 *   /search-lite.json  首屏轻量索引（文章标题/专栏/章节/标签/短摘 + 题库 + 术语词典 + 专栏路线）
 *   /search-body.json  文章正文纯文本数组（与 posts 下标一一对应，打开搜索后后台静默加载）
 *
 * 正文去掉代码块、示意图、逐步演示和 HTML 标签；行内代码保留，搜 priority_queue 这类标识符也能命中。
 */
'use strict';

const path = require('path');
const { stripHTML } = require('hexo-util');

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };

function plainText(html) {
  const cleaned = String(html || '')
    .replace(/<figure class="highlight[\s\S]*?<\/figure>/g, ' ')
    .replace(/<figure class="diagram[\s\S]*?<\/figure>/g, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/g, ' ')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<div class="dsviz"[^>]*><\/div>/g, ' ');
  return stripHTML(cleaned)
    .replace(/&(#39|[a-z]+);/g, (m, k) => ENTITIES[k] || ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function excerpt(text, maxLen) {
  if (!text) return '';
  return text.length > maxLen ? text.slice(0, maxLen).trim() + '…' : text;
}

function wordCount(text) {
  if (!text) return 0;
  const cn = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
  const en = (text.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[a-zA-Z0-9_]+/g) || []).length;
  return cn + en;
}

hexo.extend.generator.register('search_json', function (locals) {
  const urlFor = hexo.extend.helper.get('url_for').bind(hexo);
  const seriesAllFn = hexo.extend.helper.get('series_all');
  const allSeries = seriesAllFn ? seriesAllFn.call(hexo) : [];

  // 构建文章 -> 专栏/章节/序号映射，方便搜索结果与右侧预览直接展示路径
  const postMeta = new Map();
  const seriesData = allSeries.map(s => {
    s.items.forEach(it => {
      postMeta.set(it.post._id, {
        series: s.name,
        seriesKey: s.key,
        color: s.color || '',
        chapter: it.chapter || '',
        no: it.no || ''
      });
    });
    return {
      k: s.key,
      t: s.name,
      u: urlFor(s.path),
      d: s.desc || '',
      l: s.lang || '',
      c: s.color || '',
      ps: s.items.map(it => urlFor(it.post.path))
    };
  });

  // 1. 文章：lite 只放元数据 + 短摘，body 放与 posts 下标对齐的全文纯文本
  const sortedPosts = locals.posts.sort('-date').toArray();
  const postBySlug = new Map();
  const postsLite = [];
  const postsBody = [];

  sortedPosts.forEach(post => {
    const slug = path.basename(post.source || '', path.extname(post.source || ''));
    const url = urlFor(post.path);
    if (slug) postBySlug.set(slug, { title: post.title, url });

    const meta = postMeta.get(post._id);
    const cats = post.categories.toArray();
    const rootCat = cats.find(c => !c.parent);
    const body = plainText(post.content);
    const tags = post.tags.map(t => t.name).filter(Boolean);
    const desc = post.description ? String(post.description).trim() : excerpt(body, 118);

    const item = {
      t: post.title,
      u: url,
      d: desc,
      w: wordCount(body)
    };
    const seriesName = (meta && meta.series) || (rootCat ? rootCat.name : '');
    if (seriesName) item.s = seriesName;
    if (meta && meta.color) item.c = meta.color;
    if (meta && meta.chapter) item.ch = meta.chapter;
    if (meta && meta.no) item.no = meta.no;
    if (tags.length) item.g = tags;

    postsLite.push(item);
    postsBody.push(body);
  });

  // 2. 刷题题库
  const probMap = hexo.ltProblems instanceof Map ? hexo.ltProblems : new Map();
  const problemsLite = [...probMap.values()]
    .sort((a, b) => (a.id || 0) - (b.id || 0))
    .map(p => {
      const item = {
        id: p.id,
        slug: p.slug,
        t: p.title,
        u: urlFor(`problems/${p.slug}/`),
        df: p.difficulty,
        d: excerpt(plainText(p.content), 130)
      };
      if (p.tags && p.tags.length) item.g = p.tags;
      return item;
    });

  // 3. 术语词典（Spotlight 内置词典卡）
  const rawGlossary = typeof hexo.ltGlossary === 'function' ? hexo.ltGlossary() : [];
  const glossaryLite = rawGlossary.map(g => {
    const target = postBySlug.get(g.post);
    const aliases = (g.forms || []).filter(f => f !== g.term);
    const item = {
      t: g.term,
      d: g.desc
    };
    if (g.en) item.en = g.en;
    if (aliases.length) item.al = aliases;
    if (target) {
      item.u = target.url;
      item.pt = target.title;
    }
    return item;
  });

  return [
    {
      path: 'search-lite.json',
      data: JSON.stringify({
        posts: postsLite,
        problems: problemsLite,
        glossary: glossaryLite,
        series: seriesData
      })
    },
    {
      path: 'search-body.json',
      data: JSON.stringify(postsBody)
    }
  ];
});
