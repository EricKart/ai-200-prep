/* AI-200 Study Pack: offline app. Plain JS, no libraries. Data is embedded in <script id="data">. */
(() => {
  'use strict';
  const D = JSON.parse(document.getElementById('data').textContent);
  const app = document.getElementById('app');
  const PASS = 0.7;

  // ── helpers ────────────────────────────────────────────────────────────────
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inl = (s) => String(s ?? '').split(/(`[^`]*`)/).map((p) => (p.length > 1 && p[0] === '`' && p.endsWith('`')
    ? `<code>${esc(p.slice(1, -1))}</code>`
    : esc(p).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>'))).join('');
  const plain = (s) => String(s ?? '').replace(/[`*]/g, '');
  const pct = (x) => `${Math.round(x * 100)}%`;
  const shuffle = (n) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
  const L = 'ABCDEFGH';

  // ── saved progress (this browser, this file) ───────────────────────────────
  const KEY = 'ai200-pack-v1';
  let S = { read: {}, best: {}, last: null, cards: {}, runs: {} };
  try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* storage blocked */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked */ } };

  // ── lookups ────────────────────────────────────────────────────────────────
  const modById = new Map(D.modules.map((m) => [m.id, m]));
  const qById = new Map();
  D.modules.forEach((m) => m.questions.forEach((q) => qById.set(q.id, Object.assign({ mod: m.id }, q))));
  const modsOf = (lp) => D.modules.filter((m) => m.lp === lp);
  const practiceOf = (m) => m.questions.filter((q) => q.pool === 'practice');
  const passed = (id) => (S.best[id] ?? 0) >= PASS;

  /** Normalize a repo question to one of: single, multi, yesno, match (order becomes match). */
  function norm(q) {
    if (q.type === 'single' || q.type === 'multi') return { kind: q.type, opts: q.options.map((o) => ({ t: o.text, w: o.why })), a: q.answer };
    if (q.type === 'yesno') return { kind: 'yesno', rows: q.rows.map((r) => ({ t: r.text, a: r.answer, w: r.why })) };
    if (q.type === 'match') return { kind: 'match', choices: q.choices, rows: q.items.map((i) => ({ t: i.text, a: i.answer, w: i.why })) };
    // order: show the steps in a fixed mixed order; pick each one's position
    const n = q.steps.length;
    const shown = [...Array(n).keys()].sort((x, y) => ((x * 7 + 3) % n) - ((y * 7 + 3) % n));
    return { kind: 'match', order: true, choices: q.steps.map((_, i) => ORD[i]), rows: shown.map((i) => ({ t: q.steps[i], a: i, w: '' })) };
  }
  const answered = (n, a) => {
    if (a == null) return false;
    if (n.kind === 'single') return typeof a === 'number';
    if (n.kind === 'multi') return Array.isArray(a) && a.length === n.a.length;
    return Array.isArray(a) && a.every((v) => v !== null && v !== undefined);
  };
  const right = (n, a) => {
    if (!answered(n, a)) return false;
    if (n.kind === 'single') return a === n.a;
    if (n.kind === 'multi') return [...a].sort().join() === [...n.a].sort().join();
    return n.rows.every((r, i) => a[i] === r.a);
  };
  const empty = (n) => (n.kind === 'yesno' || n.kind === 'match' ? n.rows.map(() => null) : null);

  // ── shell ──────────────────────────────────────────────────────────────────
  const ICON = {
    search: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none"><circle cx="9" cy="9" r="6" stroke="currentColor" stroke-width="1.8"/><path d="m14 14 4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    menu: '<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    moon: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none"><path d="M16 12.5A7 7 0 0 1 7.5 4a7 7 0 1 0 8.5 8.5Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    print: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none"><path d="M5 8V3h10v5M5 15H3V8h14v7h-2M6 12h8v5H6z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>',
  };
  function ring(frac, size = 26, ok = false) {
    const r = size / 2 - 2, c = 2 * Math.PI * r;
    return `<svg class="ring${ok ? ' ok' : ''}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle class="bg" cx="${size / 2}" cy="${size / 2}" r="${r}"/><circle class="fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - frac)}"/></svg>`;
  }
  app.innerHTML = `
    <header class="top">
      <button class="iconbtn menubtn" data-act="nav" aria-label="Open the course menu">${ICON.menu}</button>
      <a class="brand" href="#/"><span class="logo">AI</span><span class="t">AI-200 Study Pack<small>Offline · progress saved on this device</small></span></a>
      <label class="search"><span class="sr" hidden>Search</span>${ICON.search}<input id="q" type="search" placeholder="Search lessons, traps, cards, questions" autocomplete="off"></label>
      <button class="iconbtn" data-act="theme" aria-label="Switch light or dark">${ICON.moon}</button>
      <button class="iconbtn no-print" data-act="print" aria-label="Print this page">${ICON.print}</button>
    </header>
    <div class="shell"><nav class="side" id="side" aria-label="Course"></nav><div class="scrim" data-act="nav"></div><main id="main" tabindex="-1"></main></div>`;
  const main = document.getElementById('main');
  const side = document.getElementById('side');
  let openLP = 1;

  function drawSide(path) {
    const cur = /^\/m\/(lp(\d+)m\d+)/.exec(path);
    if (cur) openLP = Number(cur[2]);
    side.innerHTML = D.paths.map((p) => {
      const ms = modsOf(p.n);
      const done = ms.filter((m) => passed(m.id)).length;
      const open = openLP === p.n;
      return `<div class="group"><button class="lpbtn" data-act="lp" data-n="${p.n}" aria-expanded="${open}"><span class="num">${ring(done / ms.length, 32, done === ms.length)}${p.n}</span><span style="flex:1">${esc(p.short)}<small style="display:block;font-weight:500;color:var(--ink4);font-size:12px">${done}/${ms.length} passed</small></span><span aria-hidden="true">${open ? '▾' : '▸'}</span></button>
        ${open ? `<ul class="mods">${ms.map((m) => `<li><a href="#/m/${m.id}" class="${cur && cur[1] === m.id ? 'on' : ''}"><span class="dot ${passed(m.id) ? 'pass' : S.read[m.id] ? 'read' : ''}"></span>${m.n}. ${esc(m.title)}</a></li>`).join('')}<li><a href="#/sheet/lp${p.n}">Cheat sheet</a></li></ul>` : ''}</div>`;
    }).join('') + `<div class="label">Test yourself</div><div class="links">
      <a href="#/diagnostic" class="${path === '/diagnostic' ? 'on' : ''}">🎯 Diagnostic (1 per module)</a>
      ${D.mocks.map((m, i) => `<a href="#/mock/${m.id}" class="${path === `/mock/${m.id}` ? 'on' : ''}">⏱️ Mock exam ${i + 1}${S.best[m.id] != null ? ` <span class="pill ${passed(m.id) ? 'ok' : ''}">${pct(S.best[m.id])}</span>` : ''}</a>`).join('')}
      </div><div class="label">Review</div><div class="links">
      <a href="#/cards" class="${path === '/cards' ? 'on' : ''}">🃏 Flashcards</a>
      <a href="#/sheets" class="${path.startsWith('/sheet') ? 'on' : ''}">📄 Cheat sheets</a>
      <a href="#/traps" class="${path === '/traps' ? 'on' : ''}">⚠️ Exam traps</a>
      <a href="#/plans" class="${path.startsWith('/plan') ? 'on' : ''}">🗓️ Study plans and exam day</a>
      </div>`;
  }

  // ── router ─────────────────────────────────────────────────────────────────
  let stopTimer = null;
  const qBox = () => document.getElementById('q');
  function route() {
    const path = decodeURIComponent(location.hash.slice(1) || '/');
    if (stopTimer) { stopTimer(); stopTimer = null; }
    document.body.classList.remove('nav-open');
    if (!path.startsWith('/search/') && document.activeElement !== qBox()) qBox().value = '';
    drawSide(path);
    let m;
    if ((m = /^\/m\/(lp\d+m\d+)\/practice$/.exec(path))) practice(m[1]);
    else if ((m = /^\/m\/(lp\d+m\d+)$/.exec(path))) lesson(m[1]);
    else if (path === '/diagnostic') diagnostic();
    else if ((m = /^\/mock\/([\w-]+)$/.exec(path))) mock(m[1]);
    else if (path === '/cards') cards();
    else if (path === '/sheets') sheetsList();
    else if ((m = /^\/sheet\/([\w-]+)$/.exec(path))) sheet(m[1]);
    else if (path === '/traps') traps();
    else if (path === '/plans') plansList();
    else if ((m = /^\/plan\/([\w-]+)$/.exec(path))) plan(m[1]);
    else if ((m = /^\/search\/(.*)$/.exec(path))) search(m[1]);
    else home();
    window.scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
  window.addEventListener('hashchange', route);

  const foot = () => `<div class="foot">AI-200 Prep, a free course by Aryan Tripathi · online with saved progress at <a href="${D.meta.site}">aryantripathi.dev/ai-200</a> · source on <a href="${D.meta.repo}">GitHub</a> · built ${D.meta.built} (${D.meta.rev}). Written from the public Microsoft Learn course AI-200T00; not affiliated with Microsoft. Content CC BY-NC-SA 4.0.</div>`;

  // ── home ───────────────────────────────────────────────────────────────────
  function home() {
    const total = D.modules.length;
    const read = D.modules.filter((m) => S.read[m.id]).length;
    const pass = D.modules.filter((m) => passed(m.id)).length;
    const known = Object.values(S.cards).filter((v) => v === 'got').length;
    const last = S.last && modById.get(S.last);
    main.innerHTML = `<div class="wide fade">
      <div class="eyebrow e">Free course · Exam AI-200 · Works offline</div>
      <h1 style="font-size:clamp(2rem,5vw,3.2rem);margin:.3em 0 .2em">Pass AI-200, even offline.</h1>
      <p class="lede" style="max-width:640px">All ${total} modules of Microsoft's AI-200T00 in plain words, with every diagram. Practise with hints, take the diagnostic and 3 timed mocks, and review with flashcards and cheat sheets. Your progress is saved on this device.</p>
      ${last ? `<a class="card" href="#/m/${last.id}" style="margin:18px 0;display:flex;gap:14px;align-items:center;background:var(--ink);color:var(--bg);border-color:var(--ink)"><span style="font-size:22px">▶</span><span><span class="eyebrow" style="color:inherit;opacity:.7">Continue</span><br><b>${esc(last.title)}</b></span></a>` : ''}
      <div class="grid g3" style="margin:22px 0">
        <div class="card stat"><b>${read}/${total}</b><span>Lessons read</span><div class="bar" style="margin-top:8px"><i style="width:${(read / total) * 100}%"></i></div></div>
        <div class="card stat"><b>${pass}/${total}</b><span>Modules passed (70%+)</span><div class="bar ok" style="margin-top:8px"><i style="width:${(pass / total) * 100}%"></i></div></div>
        <div class="card stat"><b>${known}/${D.cards.length}</b><span>Flashcards known</span><div class="bar" style="margin-top:8px"><i style="width:${(known / D.cards.length) * 100}%"></i></div></div>
      </div>
      <h2>Start here</h2>
      <div class="grid g3">
        <a class="card" href="#/diagnostic"><div class="eyebrow e">Step 1</div><h3 style="margin:.3em 0">Take the diagnostic</h3><p style="margin:0;font-size:14px">${total} questions, one per module. See where you stand.</p></a>
        <a class="card" href="#/plans"><div class="eyebrow e">Step 2</div><h3 style="margin:.3em 0">Pick a study plan</h3><p style="margin:0;font-size:14px">2 weeks if you build on Azure already, 4 if you're newer.</p></a>
        <a class="card" href="#/m/${D.modules[0].id}"><div class="eyebrow e">Step 3</div><h3 style="margin:.3em 0">Start learning path 1</h3><p style="margin:0;font-size:14px">Read a lesson, then practise it. Repeat for each module.</p></a>
      </div>
      ${D.areas.map((a) => `<h2 style="margin-top:1.6em">${esc(a.title)} <span class="pill">${esc(a.weight)} of the exam</span></h2>
        <div class="grid g2">${D.paths.filter((p) => p.area === a.n).map((p) => {
          const ms = modsOf(p.n); const done = ms.filter((m) => passed(m.id)).length;
          return `<div class="card"><div class="row" style="justify-content:space-between"><span class="eyebrow">Learning path ${p.n}</span><span style="position:relative;display:grid;place-items:center">${ring(done / ms.length, 34, done === ms.length)}<b style="position:absolute;font:600 10px var(--mono)">${done}/${ms.length}</b></span></div>
            <h3 style="margin:.2em 0 .5em">${esc(p.title)}</h3><ol style="margin:0;padding-left:1.2em;font-size:14px">${ms.map((m) => `<li><a href="#/m/${m.id}">${esc(m.title)}</a>${passed(m.id) ? ' <span class="pill ok">✓</span>' : S.best[m.id] != null ? ` <span class="pill">${pct(S.best[m.id])}</span>` : ''}</li>`).join('')}</ol>
            <div class="row" style="margin-top:10px"><a class="btn" href="#/sheet/lp${p.n}">Cheat sheet</a></div></div>`;
        }).join('')}</div>`).join('')}
      <h2 style="margin-top:1.6em">Mock exams</h2>
      <div class="grid g3">${D.mocks.map((m, i) => `<a class="card" href="#/mock/${m.id}"><h3 style="margin:0 0 .3em">Mock exam ${i + 1}</h3><p style="margin:0;font-size:14px">${m.questions.length} questions · ${m.minutes} min · weighted like the exam</p>${S.best[m.id] != null ? `<p style="margin:.4em 0 0"><span class="pill ${passed(m.id) ? 'ok' : ''}">Best ${pct(S.best[m.id])}</span></p>` : ''}</a>`).join('')}</div>
      <h2 style="margin-top:1.6em">Review tools</h2>
      <div class="grid g3">
        <a class="card" href="#/cards"><h3 style="margin:0 0 .3em">🃏 Flashcards</h3><p style="margin:0;font-size:14px">${D.cards.length} "which one?" decisions. Flip, mark, repeat the misses.</p></a>
        <a class="card" href="#/traps"><h3 style="margin:0 0 .3em">⚠️ Exam traps</h3><p style="margin:0;font-size:14px">${D.modules.reduce((n, m) => n + m.traps.reduce((a, t) => a + t.items.length, 0), 0)} traps the exam likes to test, searchable.</p></a>
        <a class="card" href="#/sheets"><h3 style="margin:0 0 .3em">📄 Cheat sheets</h3><p style="margin:0;font-size:14px">One page per learning path, plus "Which service?".</p></a>
      </div>
      <p class="no-print" style="margin-top:28px;font-size:14px"><button class="btn" data-act="reset">Reset all progress on this device</button></p>
      ${foot()}</div>`;
  }

  // ── lesson ─────────────────────────────────────────────────────────────────
  function tabs(id, onPractice) {
    return `<div class="tabs" role="tablist"><a href="#/m/${id}" class="${onPractice ? '' : 'on'}" role="tab">Lesson</a><a href="#/m/${id}/practice" class="${onPractice ? 'on' : ''}" role="tab">Practice</a></div>`;
  }
  function pager(id) {
    const i = D.modules.findIndex((m) => m.id === id);
    const prev = D.modules[i - 1], next = D.modules[i + 1];
    return `<nav class="pager no-print">${prev ? `<a class="card" href="#/m/${prev.id}"><span class="eyebrow">← Previous</span><br>${esc(prev.title)}</a>` : '<span></span>'}${next ? `<a class="card" href="#/m/${next.id}"><span class="eyebrow">Next →</span><br>${esc(next.title)}</a>` : `<a class="card" href="#/mock/${D.mocks[0].id}"><span class="eyebrow">Done →</span><br>Mock exam 1</a>`}</nav>`;
  }
  function lesson(id) {
    const m = modById.get(id);
    const p = D.paths.find((x) => x.n === m.lp);
    S.last = id; save();
    const n = practiceOf(m).length;
    main.innerHTML = `<article class="wrap fade">
      <div class="row" style="justify-content:space-between"><span class="eyebrow">LP${p.n} · ${esc(p.short)} · Module ${m.n} of ${modsOf(p.n).length}</span>${tabs(id, false)}</div>
      <h1 style="font-size:clamp(1.8rem,4vw,2.6rem);margin:.4em 0 .2em">${esc(m.title)}</h1>
      <p style="font-size:14px;color:var(--ink3)">${m.units.length} sections · ${n} practice questions · <a href="${m.learnUrl}" target="_blank" rel="noopener">Official Learn module ↗</a>${m.exercise ? ` · <a href="${m.exercise.url}" target="_blank" rel="noopener">Learn exercise ↗</a>` : ''}</p>
      <div class="units">${m.units.map((u, i) => `<a href="#" data-jump="${esc(u.title)}"><b>${i + 1}</b>${esc(u.title)}</a>`).join('')}</div>
      <div class="prose">${m.html}</div>
      <div class="card no-print" style="margin-top:36px"><div class="eyebrow e">Finished reading?</div><h2 style="margin:.3em 0 .4em;border:0;padding:0">Practise this module</h2>
        <p style="margin:0 0 12px">${n} questions in lesson order, each with a hint and a reason for every option.</p>
        <div class="row"><a class="btn p" href="#/m/${id}/practice" data-act="markread" data-id="${id}">Mark as read and practise →</a><button class="btn" data-act="toggleread" data-id="${id}">${S.read[id] ? '✓ Read' : 'Mark as read'}</button>${S.best[id] != null ? `<span class="pill ${passed(id) ? 'ok' : ''}">Best ${pct(S.best[id])}</span>` : ''}</div></div>
      ${pager(id)}${foot()}</article>`;
  }

  // ── test runner (practice, diagnostic, mocks) ──────────────────────────────
  function runner(cfg) {
    // cfg: { key, title, eyebrow, intro, ids, minutes, learning, links }
    const qs = cfg.ids.map((id) => qById.get(id)).filter(Boolean);
    const N = qs.map(norm);
    let st = S.runs[cfg.key];
    const fresh = () => ({ i: 0, perm: N.map((n) => (n.opts ? shuffle(n.opts.length) : null)), ans: N.map(empty), chk: N.map(() => false), flag: N.map(() => false), deadline: cfg.minutes ? Date.now() + cfg.minutes * 60000 : null, done: false });
    if (st && (st.ans.length !== qs.length)) st = null;
    let phase = st && !st.done ? 'intro-resume' : 'intro';
    let wrongOnly = false;
    const persist = () => { S.runs[cfg.key] = st; save(); };

    function intro() {
      const scen = qs.filter((q) => q.scenario).length / qs.length;
      main.innerHTML = `<div class="wrap fade">${cfg.head}
        <div class="card" style="margin-top:18px"><div class="eyebrow e">${esc(cfg.eyebrow)}</div><h2 style="margin:.3em 0 .6em;border:0;padding:0">${phase === 'intro-resume' ? 'Pick up where you stopped' : S.best[cfg.key] != null ? 'Ready for another go?' : 'Ready when you are'}</h2>
        <div class="grid g3" style="grid-template-columns:repeat(4,1fr)"><div class="stat"><b style="font-size:1.3rem">${qs.length}</b><span>Questions</span></div><div class="stat"><b style="font-size:1.3rem">${cfg.minutes ? cfg.minutes + ' min' : 'Untimed'}</b><span>Time</span></div><div class="stat"><b style="font-size:1.3rem">${pct(scen)}</b><span>Scenario</span></div><div class="stat"><b style="font-size:1.3rem">70%</b><span>Pass mark</span></div></div>
        <p style="font-size:14px;color:var(--ink3);margin:14px 0">${cfg.learning ? 'Answer at your own pace. Stuck? Open the hint first. Press Check to see the right answer and why each option is right or wrong.' : 'Exam conditions: no answers until you submit. Flag questions to come back to them.' + (cfg.minutes ? ' It submits itself when time runs out.' : '')} Questions with several statements score only when every statement is right.</p>
        ${S.best[cfg.key] != null ? `<p style="font-size:14px">Best so far: <b>${pct(S.best[cfg.key])}</b>${passed(cfg.key) ? ' <span class="pill ok">passed</span>' : ''}</p>` : ''}
        <div class="row">${phase === 'intro-resume' ? `<button class="btn p" data-r="resume">Resume (${st.ans.filter((a, k) => answered(N[k], a)).length}/${qs.length} answered)</button><button class="btn" data-r="start">Start over</button>` : `<button class="btn p" data-r="start">Start</button>`}</div></div>${cfg.after || ''}${foot()}</div>`;
    }

    function qHtml(k, reveal, interactive) {
      const q = qs[k], n = N[k], a = st.ans[k];
      const ok = reveal ? right(n, a) : null;
      let body = '';
      if (n.kind === 'single' || n.kind === 'multi') {
        const order = st.perm[k] || n.opts.map((_, i) => i);
        body = order.map((oi, pos) => {
          const chosen = n.kind === 'single' ? a === oi : (a || []).includes(oi);
          const correct = n.kind === 'single' ? n.a === oi : n.a.includes(oi);
          const cls = reveal ? (correct ? 'good' : chosen ? 'bad' : '') : chosen ? 'on' : '';
          return `<button class="opt ${n.kind === 'multi' ? 'multi' : ''} ${cls}" data-opt="${oi}" ${interactive && !reveal ? '' : 'disabled'} aria-pressed="${chosen}"><span class="k">${L[pos]}</span><span>${inl(n.opts[oi].t)}${reveal ? `<span class="why">${inl(n.opts[oi].w)}</span>` : ''}</span></button>`;
        }).join('');
      } else if (n.kind === 'yesno') {
        body = `<table class="yn"><tbody>${n.rows.map((r, i) => `<tr><td>${inl(r.t)}${reveal ? `<div style="font-size:13px;margin-top:4px;color:${a && a[i] === r.a ? 'var(--ok)' : 'var(--bad)'}"><b>${r.a ? 'Yes' : 'No'}.</b> ${inl(r.w)}</div>` : ''}</td>${[true, false].map((v) => `<td class="c"><label>${v ? 'Yes' : 'No'}<br><input type="radio" name="yn${k}-${i}" data-yn="${i}" value="${v}" ${a && a[i] === v ? 'checked' : ''} ${interactive && !reveal ? '' : 'disabled'}></label></td>`).join('')}</tr>`).join('')}</tbody></table>`;
      } else {
        body = `<table class="yn match"><tbody>${n.rows.map((r, i) => `<tr><td>${inl(r.t)}${reveal ? `<div style="font-size:13px;margin-top:4px;color:${a && a[i] === r.a ? 'var(--ok)' : 'var(--bad)'}"><b>${esc(plain(n.choices[r.a]))}.</b> ${inl(r.w)}</div>` : ''}</td><td style="width:42%"><select data-match="${i}" ${interactive && !reveal ? '' : 'disabled'} aria-label="Answer for item ${i + 1}"><option value="">Choose…</option>${n.choices.map((c, ci) => `<option value="${ci}" ${a && a[i] === ci ? 'selected' : ''}>${esc(plain(c))}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>`;
      }
      const m = modById.get(q.mod);
      const unit = m.units.find((u) => u.u === q.unit);
      return `<div class="q ${reveal && interactive ? (ok ? 'right' : 'wrong') : ''}">
        <div class="row" style="font-size:12px;justify-content:space-between"><span class="row" style="gap:6px"><span style="font-family:var(--mono);color:var(--ink4)">Q${k + 1}/${qs.length}</span>${q.scenario ? '<span class="pill">Scenario</span>' : ''}${n.kind === 'multi' ? `<span class="pill e">Choose ${n.a.length}</span>` : ''}${n.order ? '<span class="pill e">Put in order</span>' : ''}</span>${reveal ? `<span class="verdict ${ok ? 'ok' : 'no'}">${ok ? 'Correct' : 'Not quite'}</span>` : ''}</div>
        <div class="stem">${inl(q.q)}</div>${q.code ? `<pre><code>${esc(q.code)}</code></pre>` : ''}${body}
        ${cfg.learning && !reveal && q.hint ? `<div class="hint"><button class="btn" data-r="hint">Show a hint</button><div class="box" hidden>${inl(q.hint)}</div></div>` : ''}
        ${reveal && q.explain ? `<div class="explain">${inl(q.explain)}</div>` : ''}
        ${reveal ? `<p style="font-size:12px;color:var(--ink4);margin:10px 0 0">From <a href="${unit ? unit.url : m.learnUrl}" target="_blank" rel="noopener">${esc(unit ? unit.title : m.title)}</a> · ${esc(m.title)} · ${esc(q.id)}</p>` : ''}
      </div>`;
    }

    function run() {
      const k = st.i, n = N[k];
      const done = st.ans.filter((a, j) => answered(N[j], a)).length;
      const last = k === qs.length - 1;
      main.innerHTML = `<div class="wrap has-actions">
        <div class="runbar"><div class="row" style="justify-content:space-between"><span style="font-size:14px">Question <b>${k + 1}</b> of ${qs.length} · ${done} answered</span><span class="row">${st.deadline ? `<span id="timer" style="font-family:var(--mono)"></span>` : ''}${cfg.learning ? '' : `<button class="btn" data-r="flag" style="padding:4px 10px">${st.flag[k] ? '⚑ Flagged' : '⚐ Flag'}</button>`}</span></div><div class="bar" style="margin-top:8px"><i style="width:${(done / qs.length) * 100}%"></i></div></div>
        <div class="fade">${qHtml(k, cfg.learning && st.chk[k], true)}</div>
        <div class="actions sticky"><button class="btn" data-r="prev" ${k === 0 ? 'disabled' : ''}>←<span class="hide-sm"> Previous</span></button>${cfg.learning && !st.chk[k] ? `<button class="btn" data-r="check" ${answered(n, st.ans[k]) ? '' : 'disabled'}>Check</button>` : ''}<button class="btn p" data-r="${last ? 'submit' : 'next'}">${last ? 'Submit' : 'Next →'}</button></div>
        <div id="confirm"></div>
        <div class="qnav">${qs.map((_, j) => `<button data-go="${j}" class="${j === k ? 'cur' : answered(N[j], st.ans[j]) ? 'done' : ''} ${st.flag[j] ? 'flag' : ''}" aria-label="Question ${j + 1}">${j + 1}</button>`).join('')}</div>
        <p class="no-print" style="font-size:12px;color:var(--ink4);margin-top:14px"><span class="hide-sm"><span class="kbd">A</span>–<span class="kbd">D</span> choose · <span class="kbd">Enter</span> ${cfg.learning ? 'check / next' : 'next'} · <span class="kbd">←</span> <span class="kbd">→</span> move</span>${last ? '' : ' <button class="btn" data-r="submit" style="padding:2px 8px;font-size:12px">Submit now</button>'}</p>
      </div>`;
      tick();
    }
    function tick() {
      if (!st.deadline) return;
      const el = () => document.getElementById('timer');
      const show = () => {
        const left = Math.max(0, st.deadline - Date.now());
        const s = Math.floor(left / 1000);
        if (el()) { el().textContent = `${Math.floor(s / 3600) ? Math.floor(s / 3600) + ':' : ''}${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; el().style.color = left < 300000 ? 'var(--bad)' : ''; }
        if (left <= 0) finish();
      };
      show();
      if (!stopTimer) { const t = setInterval(show, 1000); stopTimer = () => clearInterval(t); }
    }
    function finish() {
      if (stopTimer) { stopTimer(); stopTimer = null; }
      const score = qs.filter((_, j) => right(N[j], st.ans[j])).length / qs.length;
      S.best[cfg.key] = Math.max(S.best[cfg.key] ?? 0, score);
      st.done = true; st.score = score; persist();
      drawSide(location.hash.slice(1));
      results();
    }
    function results() {
      const rights = qs.map((_, j) => right(N[j], st.ans[j]));
      const c = rights.filter(Boolean).length;
      const byMod = new Map();
      qs.forEach((q, j) => { const r = byMod.get(q.mod) || [0, 0]; r[0] += rights[j] ? 1 : 0; r[1]++; byMod.set(q.mod, r); });
      main.innerHTML = `<div class="wrap fade">${cfg.head}
        <div class="card" style="margin-top:18px"><div class="eyebrow e">Result</div><div class="row" style="margin:.2em 0"><b style="font:700 3rem var(--serif);color:var(--ink)">${pct(c / qs.length)}</b><span class="verdict ${c / qs.length >= PASS ? 'ok' : 'no'}">${c / qs.length >= PASS ? 'Passed' : 'Below the 70% pass mark'}</span></div><p>${c} of ${qs.length} correct</p>
        ${byMod.size > 1 ? `<table class="yn" style="font-size:14px"><tbody>${[...byMod].map(([id, r]) => `<tr><td><a href="#/m/${id}">${esc(modById.get(id).title)}</a></td><td class="c" style="width:70px;font-family:var(--mono);color:${r[0] / r[1] >= PASS ? 'var(--ok)' : 'var(--bad)'}">${r[0]}/${r[1]}</td></tr>`).join('')}</tbody></table>` : ''}
        <div class="row" style="margin-top:14px"><button class="btn" data-r="start">Retake</button>${c < qs.length ? `<button class="btn" data-r="wrongonly">${wrongOnly ? 'Show all' : `Show only the ${qs.length - c} I missed`}</button>` : ''}${(cfg.links || []).map((l, i) => `<a class="btn ${i === 0 ? 'p' : ''}" href="${l.href}">${esc(l.label)}</a>`).join('')}</div></div>
        <div style="margin-top:20px;display:grid;gap:14px">${qs.map((_, j) => (wrongOnly && rights[j] ? '' : qHtml(j, true, false))).join('')}</div>${foot()}</div>`;
    }
    function draw() { if (phase.startsWith('intro')) intro(); else if (phase === 'run') run(); else results(); }

    main.onclick = (e) => {
      const t = e.target.closest('[data-r],[data-opt],[data-go]');
      if (!t) return;
      if (t.dataset.go) { st.i = Number(t.dataset.go); persist(); return run(); }
      if (t.dataset.opt !== undefined) {
        const k = st.i, n = N[k], oi = Number(t.dataset.opt);
        if (n.kind === 'single') st.ans[k] = oi;
        else { const cur = st.ans[k] || []; st.ans[k] = cur.includes(oi) ? cur.filter((x) => x !== oi) : cur.length < n.a.length ? [...cur, oi] : cur; }
        persist(); return run();
      }
      const r = t.dataset.r;
      if (r === 'start') { st = fresh(); phase = 'run'; persist(); return run(); }
      if (r === 'resume') { phase = 'run'; return run(); }
      if (r === 'hint') { t.hidden = true; t.nextElementSibling.hidden = false; return; }
      if (r === 'flag') { st.flag[st.i] = !st.flag[st.i]; persist(); return run(); }
      if (r === 'prev') { st.i = Math.max(0, st.i - 1); persist(); return run(); }
      if (r === 'next') { st.i = Math.min(qs.length - 1, st.i + 1); persist(); return run(); }
      if (r === 'check') { st.chk[st.i] = true; persist(); return run(); }
      if (r === 'wrongonly') { wrongOnly = !wrongOnly; return results(); }
      if (r === 'submit') {
        const left = qs.length - st.ans.filter((a, j) => answered(N[j], a)).length;
        if (!left) return finish();
        document.getElementById('confirm').innerHTML = `<div class="card" style="margin-top:12px;border-color:var(--ember)">${left} question${left === 1 ? ' is' : 's are'} unanswered and will count as wrong.<div class="row" style="margin-top:10px"><button class="btn p" data-r="really">Submit anyway</button><button class="btn" data-r="keep">Keep going</button></div></div>`;
        return;
      }
      if (r === 'really') return finish();
      if (r === 'keep') { document.getElementById('confirm').innerHTML = ''; }
    };
    main.onchange = (e) => {
      const t = e.target;
      const k = st.i;
      if (t.dataset.yn !== undefined) { const a = [...(st.ans[k] || N[k].rows.map(() => null))]; a[Number(t.dataset.yn)] = t.value === 'true'; st.ans[k] = a; persist(); return run(); }
      if (t.dataset.match !== undefined) { const a = [...(st.ans[k] || N[k].rows.map(() => null))]; a[Number(t.dataset.match)] = t.value === '' ? null : Number(t.value); st.ans[k] = a; persist(); return run(); }
    };
    keyHandler = (e) => {
      if (phase !== 'run' || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const k = st.i, n = N[k];
      if (e.key === 'ArrowRight' && k < qs.length - 1) { st.i++; persist(); return run(); }
      if (e.key === 'ArrowLeft' && k > 0) { st.i--; persist(); return run(); }
      if (e.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
        e.preventDefault();
        if (cfg.learning && !st.chk[k] && answered(n, st.ans[k])) { st.chk[k] = true; persist(); return run(); }
        if (k < qs.length - 1) { st.i++; persist(); return run(); }
        return;
      }
      const idx = /^[a-f]$/i.test(e.key) ? e.key.toLowerCase().charCodeAt(0) - 97 : /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : -1;
      if (idx < 0 || !st.perm[k] || (cfg.learning && st.chk[k])) return;
      const oi = st.perm[k][idx];
      if (oi === undefined) return;
      if (n.kind === 'single') st.ans[k] = oi;
      else { const cur = st.ans[k] || []; st.ans[k] = cur.includes(oi) ? cur.filter((x) => x !== oi) : cur.length < n.a.length ? [...cur, oi] : cur; }
      persist(); run();
    };
    if (!st) st = fresh();
    draw();
  }
  let keyHandler = null;
  document.addEventListener('keydown', (e) => keyHandler && keyHandler(e));

  function practice(id) {
    const m = modById.get(id);
    const p = D.paths.find((x) => x.n === m.lp);
    const i = D.modules.findIndex((x) => x.id === id);
    const next = D.modules[i + 1];
    S.last = id; save();
    runner({
      key: id, eyebrow: 'Practice', learning: true, minutes: null, ids: practiceOf(m).map((q) => q.id),
      head: `<div class="row" style="justify-content:space-between"><span class="eyebrow">Practice · LP${p.n} · Module ${m.n}</span>${tabs(id, true)}</div><h1 style="font-size:clamp(1.7rem,4vw,2.4rem);margin:.4em 0 .2em">${esc(m.title)}</h1><p style="color:var(--ink3)">None of these questions appear in the mock exams.</p>`,
      links: [next ? { href: `#/m/${next.id}`, label: `Next: ${next.title} →` } : { href: `#/mock/${D.mocks[0].id}`, label: 'Take mock exam 1 →' }, { href: `#/m/${id}`, label: 'Back to the lesson' }, { href: `#/sheet/lp${m.lp}`, label: `LP${m.lp} cheat sheet` }],
    });
  }
  function diagnostic() {
    const ids = D.modules.map((m) => (practiceOf(m).find((q) => q.scenario && q.type === 'single') || practiceOf(m)[0]).id);
    runner({ key: 'diagnostic', eyebrow: 'Diagnostic', learning: false, minutes: 40, ids,
      head: `<span class="eyebrow">Start here</span><h1 style="font-size:clamp(1.7rem,4vw,2.4rem);margin:.4em 0 .2em">Diagnostic: where do you stand?</h1><p>One question from every module. Don't study first: the point is to find your weak areas. Your results show the score per module, so you know where to start.</p>`,
      links: [{ href: '#/', label: 'Back to the course map' }] });
  }
  function mock(id) {
    const mk = D.mocks.find((m) => m.id === id);
    if (!mk) return home();
    const i = D.mocks.indexOf(mk);
    runner({ key: id, eyebrow: 'Mock exam', learning: false, minutes: mk.minutes, ids: mk.questions,
      head: `<span class="eyebrow">AI-200 mock exam</span><h1 style="font-size:clamp(1.7rem,4vw,2.4rem);margin:.4em 0 .2em">${esc(mk.title)}</h1><p>Weighted by skill area like the real exam. None of these questions appear in practice or in the other mocks. Aim for 75%+ on two mocks before you book.</p>`,
      links: D.mocks[i + 1] ? [{ href: `#/mock/${D.mocks[i + 1].id}`, label: `Mock exam ${i + 2} →` }, { href: '#/', label: 'Course map' }] : [{ href: '#/', label: 'Course map' }] });
  }

  // ── flashcards ─────────────────────────────────────────────────────────────
  function cards() {
    const sections = [...new Set(D.cards.map((c) => c.section))];
    let filter = null, deck = [], pos = 0, flipped = false, marks = {};
    const short = (s) => s.replace(/:.*$/, '').replace(/\s*\(LP.*\)$/, '');
    const start = (only) => { const pool = only || D.cards.map((_, i) => i).filter((i) => !filter || D.cards[i].section === filter); deck = shuffle(pool.length).map((k) => pool[k]); pos = 0; flipped = false; marks = {}; draw(); };
    function draw() {
      const known = Object.values(S.cards).filter((v) => v === 'got').length;
      const c = D.cards[deck[pos]];
      const got = Object.values(marks).filter((v) => v === 'got').length;
      const missed = deck.filter((i) => marks[i] === 'missed');
      main.innerHTML = `<div class="wrap fade"><span class="eyebrow e">Review</span><h1 style="margin:.3em 0 .2em">Flashcards</h1><p>${D.cards.length} "which one?" decisions from the cheat sheets. See the need, recall the answer, then flip. You know ${known} of them so far.</p>
        <div class="chips" style="margin:14px 0"><button class="chip ${!filter ? 'on' : ''}" data-f="">All</button>${sections.map((s) => `<button class="chip ${filter === s ? 'on' : ''}" data-f="${esc(s)}">${esc(short(s))}</button>`).join('')}</div>
        <div class="bar"><i style="width:${(Math.min(pos, deck.length) / deck.length) * 100}%"></i></div><p style="font-size:13px;color:var(--ink3)">${Math.min(pos + 1, deck.length)} / ${deck.length} · ${got} got it · ${missed.length} missed</p>
        ${pos < deck.length ? `<div class="flip ${flipped ? 'on' : ''}" data-c="flip" role="button" tabindex="0" aria-label="Flip the card"><div class="in"><div class="face"><span class="eyebrow">${esc(c.section)} · You need…</span><div class="big">${inl(c.need)}</div><span style="margin-top:auto;font-size:12px;color:var(--ink4)">Tap or press Space to flip</span></div><div class="face back"><span class="eyebrow e">Answer</span><div class="big" style="font-weight:700">${inl(c.answer)}</div>${c.confuse ? `<p style="margin-top:auto;font-size:14px"><b>Don't confuse with:</b> ${inl(c.confuse)}</p>` : ''}</div></div></div>
          <div class="grid" style="grid-template-columns:1fr 1fr;margin-top:14px"><button class="btn" data-c="missed" style="justify-content:center;border-color:var(--bad);color:var(--bad)">Missed it <span class="kbd">1</span></button><button class="btn" data-c="got" style="justify-content:center;border-color:var(--ok);color:var(--ok)">Got it <span class="kbd">2</span></button></div>`
        : `<div class="card fade" style="text-align:center;margin-top:14px"><b style="font:700 2.6rem var(--serif);color:var(--ink)">${got}/${deck.length}</b><p>${missed.length ? `${missed.length} to go over again.` : 'You knew every card.'}</p><div class="row" style="justify-content:center">${missed.length ? `<button class="btn p" data-c="again">Study the ${missed.length} I missed</button>` : ''}<button class="btn" data-c="restart">Shuffle all again</button></div></div>`}
        ${foot()}</div>`;
      main.onclick = (e) => {
        const t = e.target.closest('[data-c],[data-f]');
        if (!t) return;
        if (t.dataset.f !== undefined) { filter = t.dataset.f || null; return start(); }
        const a = t.dataset.c;
        if (a === 'flip') { flipped = !flipped; return draw(); }
        if (a === 'got' || a === 'missed') { marks[deck[pos]] = a; S.cards[deck[pos]] = a; save(); flipped = false; pos++; return draw(); }
        if (a === 'again') return start(deck.filter((i) => marks[i] === 'missed'));
        if (a === 'restart') return start();
      };
    }
    keyHandler = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (e.key === ' ' && pos < deck.length) { e.preventDefault(); flipped = !flipped; draw(); }
      else if ((e.key === '1' || e.key === '2') && pos < deck.length) { const a = e.key === '1' ? 'missed' : 'got'; marks[deck[pos]] = a; S.cards[deck[pos]] = a; save(); flipped = false; pos++; draw(); }
    };
    start();
  }

  // ── cheat sheets, traps, plans ─────────────────────────────────────────────
  function sheetsList() {
    keyHandler = null; main.onclick = null;
    main.innerHTML = `<div class="wide fade"><span class="eyebrow e">Review</span><h1 style="margin:.3em 0 .4em">Cheat sheets</h1><div class="grid g3">${D.sheets.map((s) => `<a class="card" href="#/sheet/${s.id}"><h3 style="margin:0 0 .3em">${esc(s.title)}</h3><p style="margin:0;font-size:14px">${s.id === 'which-service' ? 'Every "which one?" decision in the course.' : 'Decisions, must-remember facts, commands.'}</p></a>`).join('')}</div>${foot()}</div>`;
  }
  function sheet(id) {
    keyHandler = null; main.onclick = null;
    const s = D.sheets.find((x) => x.id === id);
    if (!s) return sheetsList();
    main.innerHTML = `<article class="wrap fade"><div class="row" style="justify-content:space-between"><span class="eyebrow e">Cheat sheet</span><button class="btn no-print" data-act="print">Print this sheet</button></div><h1 style="margin:.3em 0 .4em">${esc(s.title)}</h1><div class="prose">${s.html}</div>${foot()}</article>`;
  }
  function traps(q = '', lp = 0) {
    keyHandler = null;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const total = D.modules.reduce((n, m) => n + m.traps.reduce((a, t) => a + t.items.length, 0), 0);
    let shown = 0;
    const blocks = D.modules.filter((m) => !lp || m.lp === lp).map((m) => {
      const items = m.traps.flatMap((t) => t.items.filter((i) => words.every((w) => plain(i).toLowerCase().includes(w))).map((i) => ({ s: t.section, i })));
      shown += items.length;
      return items.length ? `<div class="card" style="margin-bottom:12px"><div class="eyebrow">LP${m.lp} · ${esc(m.title)}</div><ul style="margin:.5em 0 0;padding-left:1.2em">${items.map((x) => `<li style="margin:.4em 0">${inl(x.i)} <span style="font-size:12px;color:var(--ink4)">· ${esc(x.s)}</span></li>`).join('')}</ul><a href="#/m/${m.id}" style="font-size:13px">Open the lesson →</a></div>` : '';
    }).join('');
    main.innerHTML = `<div class="wrap fade"><span class="eyebrow e">Review</span><h1 style="margin:.3em 0 .2em">Exam traps</h1><p>The wrong beliefs and near-miss answers the exam likes to test, from every lesson. Read them the night before.</p>
      <input id="tq" type="search" value="${esc(q)}" placeholder="Filter traps, e.g. digest, port, cooldown" style="width:100%;height:42px;border-radius:10px;border:1px solid var(--line2);background:var(--panel);color:var(--ink);padding:0 12px;font:inherit;margin:8px 0 10px">
      <div class="chips" style="margin-bottom:14px"><button class="chip ${!lp ? 'on' : ''}" data-lp="0">All</button>${D.paths.map((p) => `<button class="chip ${lp === p.n ? 'on' : ''}" data-lp="${p.n}">LP${p.n}</button>`).join('')}</div>
      <p style="font-size:13px;color:var(--ink3)">${shown} of ${total} traps</p>${blocks || '<p class="empty">No trap matches. Try a shorter word.</p>'}${foot()}</div>`;
    const input = document.getElementById('tq');
    input.oninput = () => { const v = input.value; traps(v, lp); const el = document.getElementById('tq'); el.focus(); el.setSelectionRange(v.length, v.length); };
    main.onclick = (e) => { const t = e.target.closest('[data-lp]'); if (t) traps(q, Number(t.dataset.lp)); };
  }
  function plansList() {
    keyHandler = null; main.onclick = null;
    main.innerHTML = `<div class="wide fade"><span class="eyebrow e">Plan</span><h1 style="margin:.3em 0 .4em">Study plans and exam day</h1><div class="grid g3">${D.guides.map((g) => `<a class="card" href="#/plan/${g.id}"><h3 style="margin:0 0 .3em">${esc(g.title)}</h3><p style="margin:0;font-size:14px">${inl(g.intro.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'))}</p></a>`).join('')}</div>${foot()}</div>`;
  }
  function plan(id) {
    keyHandler = null; main.onclick = null;
    const g = D.guides.find((x) => x.id === id);
    if (!g) return plansList();
    main.innerHTML = `<article class="wrap fade"><span class="eyebrow e">Plan</span><h1 style="margin:.3em 0 .4em">${esc(g.title)}</h1><div class="prose">${g.html}</div>${foot()}</article>`;
  }

  // ── search ─────────────────────────────────────────────────────────────────
  let index = null;
  function buildIndex() {
    const div = document.createElement('div');
    index = [];
    D.modules.forEach((m) => {
      div.innerHTML = m.html;
      div.querySelectorAll('figure, svg').forEach((x) => x.remove());
      let section = '';
      [...div.children].forEach((el) => {
        if (el.tagName === 'H2') section = el.textContent;
        const text = el.textContent.trim();
        if (text) index.push({ type: 'Lesson', title: `${m.title}${section ? ' › ' + section : ''}`, text, href: `#/m/${m.id}`, jump: section });
      });
      m.traps.forEach((t) => t.items.forEach((i) => index.push({ type: 'Exam trap', title: `${m.title} › ${t.section}`, text: plain(i), href: `#/m/${m.id}`, jump: t.section })));
      m.questions.filter((q) => q.pool === 'practice').forEach((q) => index.push({ type: 'Question', title: m.title, text: plain(q.q), href: `#/m/${m.id}/practice` }));
    });
    D.cards.forEach((c) => index.push({ type: 'Flashcard', title: c.section, text: `${plain(c.need)} → ${plain(c.answer)}`, href: '#/cards' }));
  }
  function search(q) {
    keyHandler = null; main.onclick = null;
    if (!index) buildIndex();
    const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
    const hits = words.length ? index.filter((x) => words.every((w) => (x.text + ' ' + x.title).toLowerCase().includes(w))).slice(0, 80) : [];
    const mark = (s) => { let out = esc(s.length > 240 ? s.slice(0, 240) + '…' : s); words.forEach((w) => { out = out.replace(new RegExp(`(${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'), '<mark>$1</mark>'); }); return out; };
    main.innerHTML = `<div class="wrap fade"><span class="eyebrow e">Search</span><h1 style="margin:.3em 0 .4em">${words.length ? `${hits.length}${hits.length === 80 ? '+' : ''} results for “${esc(q)}”` : 'Search the course'}</h1>
      ${hits.map((h) => `<a class="card" href="${h.href}" ${h.jump ? `data-jump-after="${esc(h.jump)}"` : ''} style="margin-bottom:10px"><div class="row" style="gap:8px"><span class="pill e">${h.type}</span><span style="font-size:13px;color:var(--ink3)">${esc(h.title)}</span></div><p style="margin:.4em 0 0;font-size:15px">${mark(h.text)}</p></a>`).join('') || (words.length ? '<p class="empty">Nothing found. Try another word.</p>' : '<p>Type in the search box at the top.</p>')}${foot()}</div>`;
  }

  // ── global events ──────────────────────────────────────────────────────────
  let pendingJump = null;
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-act],[data-jump],[data-jump-after]');
    if (!a) return;
    if (a.dataset.jumpAfter) { pendingJump = a.dataset.jumpAfter; return; }
    if (a.dataset.jump !== undefined) {
      e.preventDefault();
      const h = [...main.querySelectorAll('.prose h2')].find((x) => x.textContent.trim() === a.dataset.jump);
      if (h) h.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const act = a.dataset.act;
    if (act === 'nav') document.body.classList.toggle('nav-open');
    else if (act === 'theme') {
      const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.dataset.theme = dark ? 'light' : 'dark';
      try { localStorage.setItem(KEY + '-theme', document.documentElement.dataset.theme); } catch (err) { /* blocked */ }
    } else if (act === 'print') window.print();
    else if (act === 'lp') { const n = Number(a.dataset.n); openLP = openLP === n ? 0 : n; drawSide(location.hash.slice(1) || '/'); }
    else if (act === 'markread') { S.read[a.dataset.id] = true; save(); }
    else if (act === 'toggleread') { S.read[a.dataset.id] = !S.read[a.dataset.id]; save(); route(); }
    else if (act === 'reset') { if (confirm('Reset all progress saved by this study pack on this device?')) { S = { read: {}, best: {}, last: null, cards: {}, runs: {} }; save(); route(); } }
  });
  window.addEventListener('hashchange', () => {
    if (!pendingJump) return;
    const want = pendingJump; pendingJump = null;
    setTimeout(() => { const h = [...main.querySelectorAll('.prose h2')].find((x) => x.textContent.trim() === want); if (h) h.scrollIntoView(); }, 30);
  });
  const q = document.getElementById('q');
  let qt;
  q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { location.hash = q.value.trim() ? `#/search/${encodeURIComponent(q.value.trim())}` : '#/'; }, 250); });
  document.addEventListener('keydown', (e) => { if (e.key === '/' && document.activeElement.tagName !== 'INPUT') { e.preventDefault(); q.focus(); } if (e.key === 'Escape') document.body.classList.remove('nav-open'); });
  try { const t = localStorage.getItem(KEY + '-theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) { /* blocked */ }

  // views that don't set their own key handler clear it
  const wrapNoKeys = (fn) => (...args) => { keyHandler = null; main.onclick = null; main.onchange = null; return fn(...args); };
  home = wrapNoKeys(home); lesson = wrapNoKeys(lesson);
  route();
})();
