#!/usr/bin/env node
// Usage: node tools/generate-manifest.js
// Scans ./posts recursively for .html files, extracts <meta> title/date/tags, and writes posts/index.json
// Also writes the RSS feed, feed.xml (every dated post except those tagged with FEED_EXCLUDE_TAGS)

const fs = require('fs');
const path = require('path');

const ROOT = process.cwd();
const POSTS_DIR = path.join(ROOT, 'posts');
const OUT_FILE = path.join(POSTS_DIR, 'index.json');
const FEED_FILE = path.join(ROOT, 'feed.xml');

const SITE_URL = 'https://asuradev99.github.io/blog/';
const FEED_TITLE = "Ethan's Personal Blog";
const FEED_DESCRIPTION = 'I use this space to think in public and collect notes.';
const FEED_EXCLUDE_TAGS = ['daily']; // set to [] to include daily notes

function walk(dir){
  const out = [];
  for(const entry of fs.readdirSync(dir, { withFileTypes: true })){
    const full = path.join(dir, entry.name);
    if(entry.isDirectory()) out.push(...walk(full));
    else if(entry.isFile() && entry.name.toLowerCase().endsWith('.html')) out.push(full);
  }
  return out;
}

function extract(html){
  // Helper: return the first defined capture group, trimmed
  const get = (re) => {
    const m = html.match(re);
    if(!m) return '';
    for(let i = 1; i < m.length; i++){
      if(typeof m[i] === 'string' && m[i] !== undefined) return m[i].trim();
    }
    return '';
  };

  const title = get(/<meta[^>]*name=["']title["'][^>]*content=["']([^"']+)["'][^>]*>|<title>([^<]+)<\/title>/i);
  const date  = get(/<meta[^>]*name=["']date["'][^>]*content=["']([^"']+)["'][^>]*>/i);
  const tagsRaw = get(/<meta[^>]*name=["'](?:tags|keywords)["'][^>]*content=["']([^"']+)["'][^>]*>/i);
  const tags = tagsRaw ? tagsRaw.split(',').map(s => s.trim()).filter(Boolean) : [];

  return { title, date, tags };
}

function toWebPath(abs){
  return abs.replace(ROOT + path.sep, '').split(path.sep).join('/');
}

// ---------- RSS ----------
function decode(s){
  return s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
function xml(s){
  return String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The article's inner HTML, made safe to show outside the site
function feedContent(html, url){
  const m = html.match(/<article[^>]*>([\s\S]*)<\/article>/i);
  return (m ? m[1] : '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<div id="post-meta"><\/div>/i, '')
    .replace(/<iframe\b[\s\S]*?<\/iframe>/gi, `<p><a href="${url}">View the interactive version on the blog</a></p>`)
    .replace(/\b(src|href)=(["'])(.*?)\2/gi, (all, attr, q, val) => {
      try { return `${attr}=${q}${xml(new URL(decode(val), url).href)}${q}`; }
      catch { return all; }
    })
    .trim();
}
function summarize(content){
  const text = decode(content.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  return text.length > 280 ? text.slice(0, 280).replace(/\s+\S*$/, '') + '…' : text;
}

function writeFeed(posts){
  // Noon UTC, so the date reads the same in US time zones
  const rfc822 = d => new Date(`${d}T12:00:00Z`).toUTCString();
  const items = posts.filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p.date)
    && !p.tags.some(t => FEED_EXCLUDE_TAGS.includes(t.toLowerCase())));

  const body = items.map(p => {
    const url = new URL(p.path, SITE_URL).href;
    const content = feedContent(fs.readFileSync(path.join(ROOT, p.path), 'utf8'), url);
    return [
      '    <item>',
      `      <title>${xml(decode(p.title))}</title>`,
      `      <link>${xml(url)}</link>`,
      `      <guid isPermaLink="true">${xml(url)}</guid>`,
      `      <pubDate>${rfc822(p.date)}</pubDate>`,
      ...p.tags.map(t => `      <category>${xml(t)}</category>`),
      `      <description>${xml(summarize(content))}</description>`,
      `      <content:encoded>${xml(content)}</content:encoded>`,
      '    </item>'
    ].join('\n');
  });

  fs.writeFileSync(FEED_FILE, [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
    '  <channel>',
    `    <title>${xml(FEED_TITLE)}</title>`,
    `    <link>${SITE_URL}</link>`,
    `    <atom:link href="${SITE_URL}feed.xml" rel="self" type="application/rss+xml" />`,
    `    <description>${xml(FEED_DESCRIPTION)}</description>`,
    '    <language>en</language>',
    ...(items.length ? [`    <lastBuildDate>${rfc822(items[0].date)}</lastBuildDate>`] : []),
    ...body,
    '  </channel>',
    '</rss>',
    ''
  ].join('\n'));
  console.log(`Wrote ${FEED_FILE} with ${items.length} posts.`);
}

function main(){
  if(!fs.existsSync(POSTS_DIR)){
    console.error('No posts/ directory found.');
    process.exit(1);
  }

  const files = walk(POSTS_DIR);
  const posts = files.map(f => {
    let html = '';
    try { html = fs.readFileSync(f, 'utf8'); }
    catch(err){ console.warn('Could not read', f, err.message); }

    const meta = extract(html);
    return {
      title: meta.title || path.basename(f, '.html'),
      path: toWebPath(f),
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      date: meta.date || ''
    };
  }).sort((a,b)=> new Date(b.date||0) - new Date(a.date||0));

  const out = { generated: new Date().toISOString(), posts };
  fs.writeFileSync(OUT_FILE, JSON.stringify(out, null, 2));
  console.log(`Wrote ${OUT_FILE} with ${posts.length} posts.`);
  writeFeed(posts);
}

main();
