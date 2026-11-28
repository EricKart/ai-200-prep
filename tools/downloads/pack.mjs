// The offline study pack: one HTML file with every lesson (diagrams included as SVG), practice with hints,
// the diagnostic, 3 timed mocks, flashcards, cheat sheets, exam traps, study plans and search. No network needed.
// Progress is saved in the browser (localStorage) for the file's location.
import fs from 'node:fs';
import path from 'node:path';
import { render, fillDiagrams } from './md.mjs';
import { renderDiagrams } from './browser.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname);

export async function buildPack(d, cards) {
  const charts = [];
  const pieces = [];
  const add = (md, from, idPrefix) => {
    const r = render(md, { from, modules: d.modules, idPrefix });
    const base = charts.length;
    charts.push(...r.diagrams.map((x) => x.chart));
    pieces.push({ base });
    return r.html.replace(/data-diagram="(\d+)"/g, (_, k) => `data-diagram="${base + Number(k)}"`);
  };
  const modules = d.modules.map((m) => ({
    id: m.id, lp: m.lp, n: m.n, title: m.title, minutes: m.minutes, learnUrl: m.learnUrl, siteUrl: m.siteUrl,
    units: m.units.map((u) => ({ u: u.u, title: u.title, url: u.url })),
    exercise: m.exercise ? { title: m.exercise.title, url: m.exercise.url } : null,
    html: add(m.lesson, `content/lessons/${m.id}.md`, `${m.id}-`),
    traps: m.traps,
    questions: m.questions,
  }));
  const sheets = d.sheets.map((s) => ({ id: s.id, title: s.title, html: add(s.body, `content/cheatsheets/${s.id}.md`, `${s.id}-`) }));
  const guides = d.guides.map((g) => ({ id: g.id, title: g.title, intro: g.intro, html: add(g.body, `guides/${g.id}.md`, `${g.id}-`) }));
  const svgs = await renderDiagrams(charts);
  for (const x of [...modules, ...sheets, ...guides]) x.html = fillDiagrams(x.html, svgs);

  const data = {
    meta: { built: d.built, rev: d.rev, site: 'https://aryantripathi.dev/ai-200', repo: 'https://github.com/EricKart/ai-200-prep' },
    areas: d.course.skillAreas,
    paths: d.course.paths.map((p) => ({ n: p.n, title: p.title, short: p.short, area: p.skillArea, minutes: p.minutes, learnUrl: p.learnUrl })),
    modules, sheets, guides, cards,
    mocks: d.mocks.map((m) => ({ id: m.id, title: m.title, minutes: m.minutes, questions: m.questions })),
  };
  const css = fs.readFileSync(path.join(HERE, 'pack', 'pack.css'), 'utf8');
  const js = fs.readFileSync(path.join(HERE, 'pack', 'pack.js'), 'utf8');
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>AI-200 Study Pack</title>
<meta name="description" content="The free AI-200 Prep course, offline: lessons, diagrams, practice with hints, mock exams, flashcards and cheat sheets.">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%23C4622D'/%3E%3Ctext x='16' y='22' font-family='Georgia' font-size='15' font-weight='700' text-anchor='middle' fill='white'%3EAI%3C/text%3E%3C/svg%3E">
<style>${css}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div id="app"></div>
<noscript><p style="padding:2rem;font-family:sans-serif">This study pack needs JavaScript. The same content is free at https://aryantripathi.dev/ai-200</p></noscript>
<script id="data" type="application/json">${json}</script>
<script>${js}</script>
</body>
</html>
`;
}
