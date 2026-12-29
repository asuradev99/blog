(function () {
  // Early font restore — runs before DOMContentLoaded to prevent flash
  try { const f = localStorage.getItem('blogFont'); if (f) document.documentElement.style.fontFamily = f; } catch (_) {}

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const normalizePath = p => String(p || '').replace(/^\/+/, '').replace(/\\+/g, '/');
  const byDateDesc = (a, b) => new Date(b.date || 0) - new Date(a.date || 0);
  const qs = () => new URLSearchParams(location.search);

  // ---------- SPA settings ----------
    
  // ---------- Root‑safe linking ----------
  function getSiteBase() {
    const p = location.pathname;
    const idx = p.indexOf('/posts/');
    if (idx !== -1) return p.slice(0, idx + 1); // keep trailing slash
    const last = p.lastIndexOf('/');
    return p.slice(0, last + 1);
  }
  function toRootHref(rel) { rel = String(rel || '').replace(/^\/+/, ''); console.log(getSiteBase()+rel); return getSiteBase() + rel; }
  function currentRelPath() { const base = getSiteBase(); let rel = location.pathname; if (rel.startsWith(base)) rel = rel.slice(base.length); return normalizePath(rel); }

  // ---------- Runtime layout/style injection ----------
  function applyRuntimeStyles() {
    if ($('#runtime-style')) {
      console.log("[site] Runtime styles already applied");
      return;

    } else {
      console.log("[site] Runtime styles not yet applied");
    }
    const s = document.createElement('style');
    s.id = 'runtime-style';
    s.textContent = `
      html, body { height: 100%; overflow: hidden; }
      body { font-size: 18px; }
      .topbar { position: fixed; left: 0; right: 0; top: 0; z-index: 10; display: grid; grid-template-columns: auto 1fr auto auto; align-items: center; gap: 12px; padding: 8px 12px; }
      .topbar .brand { text-decoration: none; font-weight: 700; }
      .topbar .actions { display: inline-flex; gap: 8px; align-items: center; }
      .layout { height: calc(100vh - var(--topbar-h, 54px)); display: grid; gap: 0; grid-template-columns: var(--left-w,260px) 1fr var(--right-w,220px); }
      #content { overflow-y: auto; -webkit-overflow-scrolling: touch; scrollbar-gutter: stable both-edges; }
      .sidebar { overflow-y: auto; overflow-x: hidden; }
      body > .layout { margin-top: var(--topbar-h, 54px); }

      /* Transparent scrollbar (track transparent, thumb only on hover) */
      #content::-webkit-scrollbar { width: 10px; background: transparent; }
      #content::-webkit-scrollbar-track { background: transparent; }
      #content::-webkit-scrollbar-thumb { background-color: rgba(255,255,255,0); border-radius: 8px; border: 3px solid transparent; background-clip: content-box; }
      #content:hover::-webkit-scrollbar-thumb { background-color: rgba(255,255,255,0.18); }
      /* Firefox */
      #content { scrollbar-width: thin; scrollbar-color: transparent transparent; }
      #content:hover { scrollbar-color: rgba(255,255,255,0.18) transparent; }

      /* Content-only footer styling */
      .content-footer.footer { text-align: center; padding: 18px 0; opacity: .8; }
      .ghost { background: transparent; color: var(--muted, #9aa4b2); border: 1px solid var(--border, #1f2635); padding: 6px 10px; border-radius: 8px; cursor: pointer; }
      .rss-link { text-decoration: none; font-size: 14px; }
      .ghost:hover { color: var(--text,#e5e7eb); border-color: var(--accent-2,#7dd3fc); }
    `;
    document.head.appendChild(s);
  }
  function measureChrome() {
    const top = $('.topbar');
    const topH = top ? Math.ceil(top.getBoundingClientRect().height) : 54;
    document.documentElement.style.setProperty('--topbar-h', topH + 'px');
  }

  // Ensure a footer exists inside #content, remove any global footer
  function ensureContentFooter() {
    $$('.footer').forEach(f => { if (!f.closest('#content')) f.remove(); });
    const content = $('#content'); if (!content) return;
    let cf = content.querySelector('.content-footer.footer');
    if (!cf) {
      cf = document.createElement('div');
      cf.className = 'content-footer footer muted';
      cf.innerHTML = `© <span class="year"></span> • Built with Claude Code + ChatGPT 5 + MathJax`;
      content.appendChild(cf);
    }
    const yEl = cf.querySelector('.year'); if (yEl) yEl.textContent = new Date().getFullYear();
  }

  // ---------- Minimal shell injector (for bare post pages) ----------
  function ensureShell() {
    if ($('.layout')) {
      $$('.topnav').forEach(el => el.remove());
      return;
    }
    const header = document.createElement('header');
    header.className = 'topbar';
    header.innerHTML = `
      <a class="brand" href="${toRootHref('index.html')}">My Minimal Blog</a>
      <form id="search-form" class="searchbar center" role="search" autocomplete="off">
        <input id="search-input" type="search" placeholder="Search… (use tag:foo tag:bar)" aria-label="Search posts" />
        <button id="search-clear" type="button" class="ghost tiny" aria-label="Clear search">×</button>
      </form>
      <div class="topbar-actions">
        <a class="ghost rss-link" href="${toRootHref('feed.xml')}" title="Subscribe via RSS">RSS</a>
        <select id="font-select" aria-label="Choose font">
          <option value="">System Default</option>
          <option value="Consolas, monospace">Consolas</option>
          <option value="'Source Code Pro', monospace">Source Code Pro</option>
        </select>
      </div>`;

    const feed = document.createElement('link');
    feed.rel = 'alternate'; feed.type = 'application/rss+xml';
    feed.title = "Ethan's Personal Blog"; feed.href = toRootHref('feed.xml');
    document.head.appendChild(feed);

    const bodyNodes = Array.from(document.body.childNodes);

    // Re-inserting an <iframe> makes it reload and aborts any request it
    // already had in flight, so park each src and restore it once the node
    // is in its final place. That way every frame loads exactly once.
    const parkedFrames = [];
    bodyNodes.forEach(n => {
      if (n.nodeType !== 1) return;
      const frames = n.tagName === 'IFRAME' ? [n] : Array.from(n.querySelectorAll('iframe'));
      frames.forEach(f => {
        const src = f.getAttribute('src');
        if (!src) return;
        parkedFrames.push([f, src]);
        f.removeAttribute('src');
      });
    });

    const layout = document.createElement('div');
    layout.id = 'app';
    layout.className = 'layout post-page';
    layout.innerHTML = `
      <aside id="sidebar-left" class="sidebar left">
        <div class="sidebar-title">Posts</div>
        <div id="tree"></div>
      </aside>
      <main id="content" class="content"></main>
      <aside id="sidebar-right" class="sidebar right">
        <div class="sidebar-title">Tags</div>
        <ul id="tag-list" class="tag-list"></ul>
      </aside>`;

    document.body.innerHTML = '';
    document.body.appendChild(header);
    document.body.appendChild(layout);

    const main = $('#content');
    let article = bodyNodes.find(n => n.nodeType === 1 && n.id === 'post-article');
    if (!article) {
      article = document.createElement('article');
      article.id = 'post-article';
      article.className = 'article';
      const frag = document.createDocumentFragment();
      bodyNodes.forEach(n => frag.appendChild(n));
      article.appendChild(frag);
    }
    if (!article.querySelector('h1')) {
      const h1 = document.createElement('h1');
      const metaTitle = document.querySelector('meta[name="title"]')?.getAttribute('content');
      h1.textContent = metaTitle || document.title || 'Untitled';
      article.insertBefore(h1, article.firstChild);
    }
    if (!$('#post-meta', article)) {
      const metaDiv = document.createElement('div');
      metaDiv.id = 'post-meta';
      const after = article.querySelector('h1');
      (after || article).insertAdjacentElement('afterend', metaDiv);
    }
    main.appendChild(article);
    parkedFrames.forEach(([f, src]) => f.setAttribute('src', src));
    ensureContentFooter();
  }

  // ---------- Manifest loader (JSON-only; no posts.js fallback) ----------
  async function loadManifest() {
    const url = toRootHref('posts/index.json');
    try {
      const bust = (url.includes('?') ? '&' : '?') + 'v=' + Date.now();
      const res = await fetch(url + bust, { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed to load posts/index.json');
      const data = await res.json();
      const arr = Array.isArray(data) ? data : (data.posts || []);
      return Array.isArray(arr) ? arr : [];
    } catch (err) {
      console.error('[site] Manifest load error:', err);
      const status = document.querySelector('#search-status');
      if (status) { status.style.display = 'block'; status.textContent = 'Could not load posts/index.json'; }
      return [];
    }
  }

  // ---------- Intro visibility helpers ----------
  function setIntroVisible(visible) { $$('#intro, #intro-section, .intro, .intro-block').forEach(el => { if (el) el.style.display = visible ? '' : 'none'; }); }
  function updateIntroVisibility() { const p = qs(); const hasTag = !!p.get('tag'); const q = (p.get('q') || '').trim(); const showIntro = !(hasTag || q); setIntroVisible(showIntro); }

  // ---------- Sidebar (flat list — no directories) ----------
  function buildLeftTree(posts) {
    const mount = $('#tree'); if (!mount) return;
    mount.innerHTML = '';
    const ul = document.createElement('ul');
    ul.className = 'tree flat';
    const activeRel = currentRelPath();
    const files = (posts || []).slice().sort(byDateDesc);
    files.forEach(p => {
      const li = document.createElement('li'); li.className = 'file';
      const a = document.createElement('a'); a.href = toRootHref(p.path); a.textContent = p.title || (p.path.split('/').pop() || '').replace(/\.html$/, '');
      const isActive = normalizePath(p.path) === activeRel; if (isActive) a.classList.add('active');
      a.className = 'node' + (isActive ? ' active' : '');
      li.appendChild(a); ul.appendChild(li);
    });
    mount.appendChild(ul);
  }

  // ---------- Tags (right sidebar) ----------
  function buildRightTags(posts) { const map = new Map(); (posts || []).forEach(p => (p.tags || []).forEach(t => map.set(t, (map.get(t) || 0) + 1))); const list = $('#tag-list'); if (!list) return; list.innerHTML = '';[...map.entries()].sort((a, b) => a[0].localeCompare(b[0])).forEach(([tag, count]) => { const li = document.createElement('li'); const a = document.createElement('a'); a.href = toRootHref(`index.html?tag=${encodeURIComponent(tag)}`); a.textContent = tag; a.addEventListener('click', (ev) => { if (ev.shiftKey || ev.ctrlKey || ev.metaKey) { ev.preventDefault(); const inp = $('#search-input'); if (inp) { inp.value = (inp.value + ` tag:${tag}`).trim(); runSearchFromUI(); } } }); const c = document.createElement('span'); c.className = 'count'; c.textContent = count; li.appendChild(a); li.appendChild(c); list.appendChild(li); }); }
  function chip(tag) { const a = document.createElement('a'); a.className = 'tag-chip'; a.href = toRootHref(`index.html?tag=${encodeURIComponent(tag)}`); a.textContent = `#${tag}`; a.addEventListener('click', (ev) => { if (ev.shiftKey || ev.ctrlKey || ev.metaKey) { ev.preventDefault(); const inp = $('#search-input'); if (inp) { inp.value = (inp.value + ` tag:${tag}`).trim(); runSearchFromUI(); } } }); return a; }

  // ---------- Index page ----------
  function renderList(posts) { const list = $('#recent-list'); if (!list) return; list.innerHTML = ''; posts.forEach(p => { const li = document.createElement('li'); li.className = 'post-item'; const link = document.createElement('a'); link.className = 'post-item-link'; link.href = toRootHref(p.path); const title = document.createElement('span'); title.className = 'post-title'; title.textContent = p.title; const meta = document.createElement('div'); meta.className = 'meta'; const date = document.createElement('span'); date.textContent = p.date ? new Date(p.date).toLocaleDateString() : ''; meta.appendChild(date); (p.tags || []).forEach(t => meta.appendChild(chip(t))); link.appendChild(title); link.appendChild(meta); li.appendChild(link); list.appendChild(li); }); }
  function buildIndex(posts) { const tag = qs().get('tag'); const sorted = (posts || []).slice().sort(byDateDesc); const shown = tag ? sorted.filter(p => (p.tags || []).includes(tag)) : sorted; if ($('#main-title')) $('#main-title').textContent = tag ? `Posts tagged “${tag}”` : 'Recent Posts'; if ($('#tag-context')) $('#tag-context').innerHTML = tag ? `<a class="tag-chip" href="${toRootHref('index.html')}">Clear tag</a>` : ''; renderList(shown); updateIntroVisibility(); ensureContentFooter(); }

  // ---------- Daily prev/next (defined by tag "daily") ----------
  const hasDailyTag = (p) => (p && (p.tags || []).some(t => String(t).toLowerCase() === 'daily'));
  function addDailyNav(posts, entry) {
    if (!entry || !hasDailyTag(entry)) return;
    const daily = (posts || [])
      .filter(hasDailyTag)
      .slice()
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))); // ascending by date string

    const idx = daily.findIndex(x => x.path === entry.path);
    if (idx === -1) return;
    const prev = daily[idx - 1];
    const next = daily[idx + 1];

    const article = $('#post-article');
    const h1 = article?.querySelector('h1');

    const nav = document.createElement('div');
    nav.className = 'daily-nav';
    nav.style.display = 'flex';
    nav.style.justifyContent = 'flex-start';
    nav.style.gap = '10px';
    const parts = [];
    if (prev) parts.push(`<a class="prev" href="${toRootHref(prev.path)}">← ${prev.title || prev.date || ''}</a>`);
    if (next) parts.push(`<a class="next" href="${toRootHref(next.path)}">${next.title || next.date || ''} →</a>`);
    nav.innerHTML = parts.join(' <span class="sep">•</span> ');

    if (h1) h1.insertAdjacentElement('afterend', nav); else article?.insertAdjacentElement('afterbegin', nav);
  }

  // ---------- Post page augment ----------
  function enhancePostPage(posts) {
    const article = $('#post-article'); if (!article) return;
    let metaWrap = $('#post-meta', article); if (!metaWrap) { metaWrap = document.createElement('div'); metaWrap.id = 'post-meta'; const h1 = article.querySelector('h1'); (h1 || article).insertAdjacentElement('afterend', metaWrap); }

    const rel = currentRelPath();
    const entry = (posts || []).find(p => normalizePath(p.path) === rel);

    const tagsFromMeta = () => { const m = document.querySelector('meta[name="tags"], meta[name="keywords"]'); return m ? m.getAttribute('content').split(',').map(s => s.trim()).filter(Boolean) : []; };
    const dateFromMeta = () => document.querySelector('meta[name="date"], time[datetime]')?.getAttribute('content') || '';

    // Remove any existing legacy backlink and don't add a new one
    $$('.backlink', article).forEach(el => el.remove());

    metaWrap.innerHTML = '';
    const isDaily = hasDailyTag(entry);
    const dateText = entry?.date || dateFromMeta();
    if (dateText && !isDaily) { const d = document.createElement('span'); d.className = 'muted'; d.textContent = new Date(dateText).toLocaleDateString(); metaWrap.appendChild(d); }
    const tags = entry?.tags || tagsFromMeta(); tags.forEach(t => metaWrap.appendChild(chip(t)));

    addDailyNav(posts, entry);
    ensureContentFooter();
  }

  // ---------- MathJax ----------
  function ensureMathJax() { if (window.MathJax) { if (window.MathJax.typesetPromise) window.MathJax.typesetPromise(); return; } if (document.querySelector('script[data-mathjax]')) return; window.MathJax = { tex: { inlineMath: [["$", "$"], ["\\(", "\\)"]], displayMath: [["$$", "$$"], ["\\[", "\\]"]] }, options: { skipHtmlTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code'] } }; const s = document.createElement('script'); s.async = true; s.src = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js'; s.setAttribute('data-mathjax', 'true'); document.head.appendChild(s); }

  // ---------- Search (titles + full content, multi‑tag) + LINK GRAPH ----------
  function relFromUrl(urlObj) {
    const base = getSiteBase();
    let path = urlObj.pathname;
    if (path.startsWith(base)) path = path.slice(base.length);
    return normalizePath(path);
  }

  async function buildSearchIndex(posts) {
    if (location.protocol === 'file:') {
      // Minimal index when running off file://
      window.SEARCH_INDEX = (posts || []).map(p => ({ ...p, _text: (p.title || '').toLowerCase(), _links: [] }));
      window.LINK_GRAPH = { nodes: posts.slice(), edges: [] };
      return;
    }

    const status = $('#search-status');
    const show = m => { if (status) { status.style.display = 'block'; status.textContent = m; } };
    const hide = () => { if (status) { status.style.display = 'none'; status.textContent = ''; } };

    const signature = JSON.stringify({ n: posts.length, last: posts[0]?.date || '' });
    const cached = localStorage.getItem('SEARCH_INDEX_V2');
    const cachedSig = localStorage.getItem('SEARCH_INDEX_SIG_V2');
    if (cached && cachedSig === signature) { try { const blob = JSON.parse(cached); window.SEARCH_INDEX = blob.index; window.LINK_GRAPH = blob.graph; return; } catch (e) { } }

    show('Building search index…');
    const parser = new DOMParser();
    const pathsSet = new Set((posts || []).map(p => normalizePath(p.path)));

    const index = await Promise.all((posts || []).map(async p => {
      try {
        const res = await fetch(toRootHref(p.path), { cache: 'no-store' });
        const html = await res.text();
        const doc = parser.parseFromString(html, 'text/html');
        const target = doc.querySelector('#post-article') || doc.querySelector('article') || doc.body;
        const content = (target?.textContent || '').replace(/\s+/g, ' ').trim();
        // collect links
        const aTags = Array.from(doc.querySelectorAll('a[href]'));
        const baseUrl = new URL(toRootHref(p.path), location.href);
        const links = [];
        aTags.forEach(a => {
          try {
            const href = a.getAttribute('href'); if (!href) return;
            const abs = new URL(href, baseUrl);
            const rel = relFromUrl(abs);
            if (/^posts\/.+\.html$/i.test(rel) && pathsSet.has(rel)) {
              if (!links.includes(rel)) links.push(rel);
            }
          } catch (_) {/* ignore */ }
        });
        return { ...p, _text: (p.title + ' ' + content).toLowerCase(), _links: links };
      } catch (e) { return { ...p, _text: (p.title || '').toLowerCase(), _links: [] }; }
    }));

    // Build undirected edge list (unique) and include Daily adjacency
    const key = (a, b) => {
      const aa = normalizePath(a), bb = normalizePath(b);
      return aa < bb ? aa + '|' + bb : bb + '|' + aa;
    };
    const seen = new Set();
    const edges = [];
    index.forEach(p => {
      (p._links || []).forEach(to => {
        const k = key(p.path, to);
        if (!seen.has(k)) { seen.add(k); edges.push({ source: p.path, target: to }); }
      });
    });
    const daily = index.filter(hasDailyTag).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    for (let i = 0; i < daily.length - 1; i++) {
      const a = daily[i].path, b = daily[i + 1].path; const k = key(a, b);
      if (!seen.has(k)) { seen.add(k); edges.push({ source: a, target: b }); }
    }

    window.SEARCH_INDEX = index;
    window.LINK_GRAPH = { nodes: posts.slice(), edges };
    try { localStorage.setItem('SEARCH_INDEX_V2', JSON.stringify({ index, graph: window.LINK_GRAPH })); localStorage.setItem('SEARCH_INDEX_SIG_V2', signature); } catch (e) { }
    hide();
  }

  function parseQuery(q) { const terms = []; const tags = []; (q || '').split(/\s+/).filter(Boolean).forEach(tok => { if (/^tag:/i.test(tok)) tags.push(tok.slice(4).toLowerCase()); else if (/^#/.test(tok)) tags.push(tok.slice(1).toLowerCase()); else terms.push(tok.toLowerCase()); }); return { terms, tags }; }
  function searchPosts(q) { const { terms, tags } = parseQuery(q); const src = window.SEARCH_INDEX || window.POSTS || []; const andMatch = (text, need) => need.every(t => text.includes(t)); return src.filter(p => { const text = (p._text || (p.title || '').toLowerCase()); const ptags = (p.tags || []).map(s => s.toLowerCase()); const hasTerms = terms.length ? andMatch(text, terms) : true; const hasTags = tags.length ? tags.every(t => ptags.includes(t)) : true; return hasTerms && hasTags; }).sort(byDateDesc); }
  function runSearchFromUI() { const input = $('#search-input'); if (!input) return; const q = input.value.trim(); const list = $('#recent-list'); if (!list) { const dest = q ? `index.html?q=${encodeURIComponent(q)}` : 'index.html'; location.href = toRootHref(dest); return; } if (!q) { if ($('#main-title')) $('#main-title').textContent = 'Recent Posts'; if ($('#tag-context')) $('#tag-context').innerHTML = ''; renderList((window.POSTS || []).slice().sort(byDateDesc)); history.replaceState(null, '', toRootHref('index.html')); updateIntroVisibility(); ensureContentFooter(); return; } const results = searchPosts(q); if ($('#main-title')) $('#main-title').textContent = 'Search results'; if ($('#tag-context')) $('#tag-context').textContent = `${results.length} result${results.length !== 1 ? 's' : ''} for “${q}”`; renderList(results); const url = new URL(location.href); url.search = `?q=${encodeURIComponent(q)}`; history.replaceState(null, '', url); updateIntroVisibility(); ensureContentFooter(); }
  function wireSearchUI() { const form = $('#search-form'); const input = $('#search-input'); const clearBtn = $('#search-clear'); if (form && input) { form.addEventListener('submit', e => { e.preventDefault(); runSearchFromUI(); }); input.addEventListener('keydown', e => { if (e.key === 'Escape') { input.value = ''; runSearchFromUI(); } }); clearBtn?.addEventListener('click', () => { input.value = ''; runSearchFromUI(); }); window.addEventListener('keydown', e => { if (e.key === '/' && document.activeElement !== input) { e.preventDefault(); input.focus(); } }); const q = qs().get('q'); if (q) { input.value = q; } } }

  // ---------- Font selector ----------
  const FONT_KEY = 'blogFont';
  function applyFont(val) { document.body.style.fontFamily = val || ''; }
  function wireFont() {
    const sel = $('#font-select');
    if (!sel) return;
    const saved = localStorage.getItem(FONT_KEY) || '';
    applyFont(saved);
    sel.value = saved;
    sel.addEventListener('change', () => {
      const v = sel.value;
      applyFont(v);
      if (v) localStorage.setItem(FONT_KEY, v);
      else localStorage.removeItem(FONT_KEY);
    });
  }

  // ---------- Footer year + layout measuring ----------
  function wireChrome() {
    applyRuntimeStyles();
    measureChrome();
    window.addEventListener('resize', measureChrome);
  }

  // ---------- Init ----------
  async function init(){
    applyRuntimeStyles();
    ensureShell();
    $$('.topnav').forEach(el=>el.remove());

    const posts = await loadManifest();
    window.POSTS = posts;
    await buildSearchIndex(posts);
    buildLeftTree(posts);
    buildRightTags(posts);

    const q = qs().get('q');
    const hasIndex = !!$('#recent-list');
    if(hasIndex){ if(q){ if($('#main-title')) $('#main-title').textContent = 'Search results'; runSearchFromUI(); } else { buildIndex(posts); } updateIntroVisibility(); }
    else if(q) { location.href = toRootHref(`index.html?q=${encodeURIComponent(q)}`); return; }

    enhancePostPage(posts);
    wireSearchUI();
    wireFont();
    wireChrome();            // (this now calls GraphView.init)
    ensureMathJax();
    measureChrome();
    ensureContentFooter();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
