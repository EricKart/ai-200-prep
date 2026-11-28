// HTML for every printable download. Each function returns { html, charts } where charts are Mermaid sources
// to render; build.mjs fills them in and prints the PDF.
import { decisions, SITE, REPO } from './content.mjs';
import { esc, inline, render } from './md.mjs';

export const CSS = `
@page { size: A4; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; font: 10pt/1.55 -apple-system, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif; color: #2B2A26; }
h1, h2, h3, h4 { font-family: "Iowan Old Style", Georgia, "Times New Roman", serif; color: #1C1C1A; line-height: 1.2; break-after: avoid; }
h1 { font-size: 22pt; margin: 0 0 4pt; }
h2 { font-size: 14.5pt; margin: 18pt 0 6pt; padding-top: 6pt; border-top: 1px solid #E8E6DF; }
h3 { font-size: 11.5pt; margin: 12pt 0 4pt; }
p { margin: 0 0 6pt; } ul, ol { margin: 0 0 6pt; padding-left: 16pt; } li { margin: 1.5pt 0; }
a { color: #A04E22; text-decoration: none; }
strong { color: #1C1C1A; }
code { font: 8.6pt ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; background: #F2F1EC; padding: 0.5pt 3pt; border-radius: 3pt; overflow-wrap: anywhere; }
pre { background: #1C1C1A; color: #EDEBE4; padding: 7pt 9pt; border-radius: 5pt; white-space: pre-wrap; overflow-wrap: anywhere; break-inside: avoid; font-size: 8.4pt; }
pre code { background: none; color: inherit; padding: 0; }
table { width: 100%; border-collapse: collapse; margin: 4pt 0 10pt; font-size: 8.8pt; break-inside: auto; }
th { text-align: left; font-size: 7.5pt; letter-spacing: .06em; text-transform: uppercase; color: #6B6A63; border-bottom: 1.5px solid #C4622D; padding: 3pt 5pt; }
td { border-bottom: 1px solid #E8E6DF; padding: 3.5pt 5pt; vertical-align: top; } tr { break-inside: avoid; }
tbody tr:nth-child(even) td { background: #FAFAF8; }
.callout { margin: 8pt 0; padding: 7pt 10pt; border-left: 3px solid #C4622D; background: #FDF3EC; border-radius: 0 5pt 5pt 0; break-inside: avoid; }
.callout.tip, .callout.note { border-color: #6B8F71; background: #F1F5F0; }
.callout-title { font-weight: 700; font-size: 8pt; letter-spacing: .08em; text-transform: uppercase; color: #A04E22; margin-bottom: 3pt; }
.callout.tip .callout-title, .callout.note .callout-title { color: #4A6B50; }
blockquote { margin: 6pt 0; padding-left: 10pt; border-left: 2px solid #D4D2C8; color: #48473F; }
figure.diagram { margin: 10pt 0; padding: 8pt; border: 1px solid #E8E6DF; border-radius: 6pt; break-inside: avoid; text-align: center; }
figure.diagram figcaption { text-align: left; font-size: 7.5pt; letter-spacing: .08em; text-transform: uppercase; color: #C4622D; font-weight: 700; margin-bottom: 4pt; }
figure.diagram svg { max-width: 100%; height: auto; max-height: 210mm; }
.cover { height: 255mm; display: flex; flex-direction: column; justify-content: space-between; break-after: page; padding: 10mm 4mm; }
.cover .eyebrow { font-size: 8.5pt; letter-spacing: .14em; text-transform: uppercase; color: #C4622D; font-weight: 700; }
.cover h1 { font-size: 34pt; margin: 8pt 0 10pt; }
.cover .lede { font-size: 12.5pt; color: #48473F; max-width: 150mm; }
.cover .meta { font-size: 9pt; color: #6B6A63; border-top: 2px solid #C4622D; padding-top: 8pt; }
.cover .meta b { color: #1C1C1A; }
.toc { columns: 2; column-gap: 12mm; font-size: 9.5pt; } .toc li { break-inside: avoid; }
.page { break-before: page; }
.eyebrow { font-size: 8pt; letter-spacing: .12em; text-transform: uppercase; color: #8A8982; font-weight: 600; }
.module-head { break-before: page; }
.module-head .learn { font-size: 8.5pt; color: #6B6A63; }
.q { break-inside: avoid; margin: 0 0 10pt; padding: 8pt 10pt; border: 1px solid #E8E6DF; border-radius: 6pt; }
.q .stem { font-weight: 500; color: #1C1C1A; margin-bottom: 4pt; }
.q .tag { display: inline-block; font-size: 7pt; color: #6B6A63; border: 1px solid #D4D2C8; border-radius: 3pt; padding: 0 3pt; margin-right: 4pt; text-transform: uppercase; letter-spacing: .05em; }
.q ol.opts { list-style: upper-alpha; margin: 2pt 0 0; } .q ol.opts li::marker { font-weight: 700; color: #C4622D; }
.q .hint { margin-top: 5pt; font-size: 8.5pt; color: #6B6A63; } .q .hint b { color: #A04E22; }
.q table.yn td.box, .q table.yn th.box { width: 12mm; text-align: center; }
.blank { display: inline-block; width: 16mm; border-bottom: 1px solid #8A8982; }
.key { font-size: 8.6pt; } .key .item { break-inside: avoid; padding: 4pt 0; border-bottom: 1px solid #E8E6DF; }
.key .ans { font-weight: 700; color: #3F7A4A; } .key .why { color: #48473F; } .key .wrong { color: #6B6A63; }
.trap-mod { break-inside: avoid; margin-bottom: 8pt; }
`;

const brand = (rev, built) => `<div class="meta"><b>AI-200 Prep</b>, a free course by Aryan Tripathi · <a href="${SITE}">aryantripathi.dev/ai-200</a> · <a href="${REPO}">github.com/EricKart/ai-200-prep</a><br>Built ${built} from commit ${rev}. Written from the public Microsoft Learn course AI-200T00; not affiliated with Microsoft. Content licence CC BY-NC-SA 4.0.</div>`;

export function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}</body></html>`;
}

function cover({ eyebrow, title, lede, rev, built, extra = '' }) {
  return `<section class="cover"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1><p class="lede">${lede}</p>${extra}</div>${brand(rev, built)}</section>`;
}

/** Collects Mermaid sources across many rendered fragments, renumbering placeholders globally. */
function collector() {
  const charts = [];
  return {
    charts,
    add({ html, diagrams }) {
      const base = charts.length;
      charts.push(...diagrams.map((d) => d.chart));
      return html.replace(/data-diagram="(\d+)"/g, (_, k) => `data-diagram="${base + Number(k)}"`);
    },
  };
}

// ── Cheat sheet book ─────────────────────────────────────────────────────────
export function cheatsheetBook(d) {
  const c = collector();
  const toc = d.sheets.map((s) => `<li>${esc(s.title)}</li>`).join('');
  const body = d.sheets.map((s) => `<section class="page"><div class="eyebrow">AI-200 cheat sheet</div><h1>${esc(s.title)}</h1>${c.add(render(s.body, { from: `content/cheatsheets/${s.id}.md`, modules: d.modules, idPrefix: `${s.id}-` }))}</section>`).join('');
  return {
    charts: c.charts,
    html: page('AI-200 cheat sheets', cover({ eyebrow: 'AI-200 Prep · Print and keep', title: 'AI-200 cheat sheets', lede: `Every learning path on one page: which-one decisions, must-remember facts and limits, and the commands you'll see. Plus "Which service?" across the whole course.<ol class="toc" style="margin-top:14pt">${toc}</ol>`, rev: d.rev, built: d.built }) + body),
  };
}

// ── Notes per learning path ──────────────────────────────────────────────────
export function lpNotes(d, lpN) {
  const p = d.course.paths.find((x) => x.n === lpN);
  const area = d.course.skillAreas.find((a) => a.n === p.skillArea);
  const mods = d.modules.filter((m) => m.lp === lpN);
  const c = collector();
  const toc = mods.map((m) => `<li><b>Module ${m.n}.</b> ${esc(m.title)} <span style="color:#8A8982">· ${m.units.length} sections</span></li>`).join('');
  const body = mods.map((m) => `<section class="module-head"><div class="eyebrow">Learning path ${lpN} · Module ${m.n} of ${mods.length}</div><h1>${esc(m.title)}</h1><p class="learn">Microsoft Learn: <a href="${m.learnUrl}">${esc(m.learnUrl.replace(/^https:\/\//, ''))}</a> · Practise online: <a href="${m.siteUrl}/practice">${esc(m.siteUrl.replace(/^https:\/\//, ''))}/practice</a></p>${c.add(render(m.lesson, { from: `content/lessons/${m.id}.md`, modules: d.modules, idPrefix: `${m.id}-` }))}</section>`).join('');
  return {
    charts: c.charts,
    html: page(`AI-200 LP${lpN} notes`, cover({ eyebrow: `AI-200 Prep · Learning path ${lpN} of ${d.course.paths.length} · Skill area ${area.n} (${area.weight} of the exam)`, title: p.title, lede: `Study notes for all ${mods.length} modules, in plain words, with every diagram and exam trap.<ol class="toc" style="columns:1;margin-top:14pt">${toc}</ol>`, rev: d.rev, built: d.built }) + body),
  };
}

// ── Exam traps booklet ───────────────────────────────────────────────────────
export function trapsBooklet(d) {
  const total = d.modules.reduce((n, m) => n + m.traps.reduce((a, t) => a + t.items.length, 0), 0);
  const body = d.course.paths.map((p) => {
    const mods = d.modules.filter((m) => m.lp === p.n);
    return `<section class="page"><div class="eyebrow">Learning path ${p.n}</div><h1>${esc(p.title)}</h1>${mods.map((m) => `<div class="trap-mod"><h2>${m.n}. ${esc(m.title)}</h2>${m.traps.map((t) => `<h3>${esc(t.section)}</h3><ul>${t.items.map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`).join('')}</div>`).join('')}</section>`;
  }).join('');
  return { charts: [], html: page('AI-200 exam traps', cover({ eyebrow: 'AI-200 Prep · Read this the night before', title: 'AI-200 exam traps', lede: `All ${total} exam traps from the 28 lessons, grouped by learning path and section: the wrong beliefs and near-miss answers the exam likes to test.`, rev: d.rev, built: d.built }) + body) };
}

// ── Questions on paper ───────────────────────────────────────────────────────
const LETTERS = 'ABCDEFGH';
function questionHtml(q, n, { hint = true } = {}) {
  const tags = [q.scenario ? 'Scenario' : '', q.type === 'multi' ? `Choose ${q.answer.length}` : '', q.difficulty].filter(Boolean).map((t) => `<span class="tag">${esc(t)}</span>`).join('');
  let body = '';
  if (q.type === 'single' || q.type === 'multi') body = `<ol class="opts">${q.options.map((o) => `<li>${inline(o.text)}</li>`).join('')}</ol>`;
  else if (q.type === 'yesno') body = `<table class="yn"><thead><tr><th>Statement</th><th class="box">Yes</th><th class="box">No</th></tr></thead><tbody>${q.rows.map((r) => `<tr><td>${inline(r.text)}</td><td class="box">☐</td><td class="box">☐</td></tr>`).join('')}</tbody></table>`;
  else if (q.type === 'match') body = `<p style="font-size:8.6pt;color:#6B6A63">Choices: ${q.choices.map((c, i) => `<b>${LETTERS[i]}</b> ${inline(c)}`).join(' · ')}</p><table><tbody>${q.items.map((it) => `<tr><td>${inline(it.text)}</td><td style="width:20mm"><span class="blank"></span></td></tr>`).join('')}</tbody></table>`;
  else if (q.type === 'order') {
    const shown = [...q.steps.keys()].sort((a, b) => ((a * 7 + 3) % q.steps.length) - ((b * 7 + 3) % q.steps.length));
    body = `<p style="font-size:8.6pt;color:#6B6A63">Number the steps in order:</p><table><tbody>${shown.map((i) => `<tr><td style="width:12mm"><span class="blank" style="width:8mm"></span></td><td>${inline(q.steps[i])}</td></tr>`).join('')}</tbody></table>`;
  }
  return `<div class="q"><div>${tags}<span class="tag">${esc(q.id)}</span></div><div class="stem"><b>${n}.</b> ${inline(q.q)}</div>${q.code ? `<pre><code>${esc(q.code)}</code></pre>` : ''}${body}${hint && q.hint ? `<div class="hint"><b>Hint:</b> ${inline(q.hint)}</div>` : ''}</div>`;
}

function keyHtml(q, n) {
  let ans = '';
  let detail = '';
  if (q.type === 'single' || q.type === 'multi') {
    const right = [].concat(q.answer);
    ans = right.map((i) => LETTERS[i]).join(', ');
    detail = q.options.map((o, i) => `<div class="${right.includes(i) ? 'why' : 'wrong'}"><b>${LETTERS[i]}.</b> ${inline(o.why)}</div>`).join('');
  } else if (q.type === 'yesno') {
    ans = q.rows.map((r) => (r.answer ? 'Yes' : 'No')).join(', ');
    detail = q.rows.map((r, i) => `<div class="why"><b>${i + 1}. ${r.answer ? 'Yes' : 'No'}.</b> ${inline(r.why)}</div>`).join('');
  } else if (q.type === 'match') {
    ans = q.items.map((it) => LETTERS[it.answer]).join(', ');
    detail = q.items.map((it, i) => `<div class="why"><b>${i + 1}. ${inline(q.choices[it.answer])}.</b> ${inline(it.why)}</div>`).join('');
  } else if (q.type === 'order') {
    ans = 'In this order';
    detail = `<ol>${q.steps.map((s) => `<li>${inline(s)}</li>`).join('')}</ol>`;
  }
  return `<div class="item"><b>${n}.</b> <span class="ans">${ans}</span> <span style="color:#8A8982">(${esc(q.id)})</span>${detail}${q.explain ? `<div class="why" style="margin-top:2pt">${inline(q.explain)}</div>` : ''}</div>`;
}

export function workbook(d) {
  let count = 0;
  const body = d.course.paths.map((p) => {
    const mods = d.modules.filter((m) => m.lp === p.n);
    const qs = mods.flatMap((m) => m.questions.filter((q) => q.pool === 'practice').map((q) => ({ m, q })));
    let n = 0;
    const questions = mods.map((m) => `<h2>${m.n}. ${esc(m.title)}</h2>${m.questions.filter((q) => q.pool === 'practice').map((q) => questionHtml(q, ++n)).join('')}`).join('');
    n = 0;
    const key = `<section class="page"><div class="eyebrow">Learning path ${p.n} · Answer key</div><h1>Answers and reasons</h1><div class="key">${qs.map(({ q }) => keyHtml(q, ++n)).join('')}</div></section>`;
    count += qs.length;
    return `<section class="page"><div class="eyebrow">Learning path ${p.n}</div><h1>${esc(p.title)}</h1>${questions}</section>${key}`;
  }).join('');
  return { charts: [], html: page('AI-200 practice workbook', cover({ eyebrow: 'AI-200 Prep · Practise on paper', title: 'AI-200 practice workbook', lede: `All ${count} practice questions, in lesson order, each with a hint that points you to the idea without giving the answer. The answer key after each learning path gives the reason for every option. Mark your answers, then check.`, rev: d.rev, built: d.built }) + body) };
}

export function mockPaper(d, mock) {
  const byId = new Map(d.modules.flatMap((m) => m.questions.map((q) => [q.id, q])));
  const qs = mock.questions.map((id) => byId.get(id)).filter(Boolean);
  const body = `<section class="page"><div class="eyebrow">${esc(mock.title)} · ${qs.length} questions · ${mock.minutes} minutes</div><h1>Questions</h1>${qs.map((q, i) => questionHtml(q, i + 1, { hint: false })).join('')}</section><section class="page"><div class="eyebrow">${esc(mock.title)} · Answer key</div><h1>Answers and reasons</h1><p>Score 1 point per question; questions with several statements score only when every statement is right. ${Math.round(qs.length * 0.7)} of ${qs.length} (70%) is roughly the pass mark of 700.</p><div class="key">${qs.map((q, i) => keyHtml(q, i + 1)).join('')}</div></section>`;
  return { charts: [], html: page(`AI-200 ${mock.title}`, cover({ eyebrow: 'AI-200 Prep · Mock exam on paper', title: mock.title, lede: `${qs.length} questions in ${mock.minutes} minutes, weighted by skill area like the real exam. Set a timer, answer everything, then mark it with the key at the back. ${mock.note ? esc(mock.note) : ''}`, rev: d.rev, built: d.built }) + body) };
}

// ── One-page course map (landscape) ──────────────────────────────────────────
export function courseMap(d) {
  const totalQ = d.modules.reduce((n, m) => n + m.questions.length, 0);
  const cols = d.course.skillAreas.map((a) => {
    const paths = d.course.paths.filter((p) => p.skillArea === a.n);
    return `<div class="area"><div class="w">${esc(a.weight)} of the exam</div><h2>${a.n}. ${esc(a.title)}</h2>${paths.map((p) => `<div class="lp"><h3>LP${p.n} · ${esc(p.short)}</h3><ol>${d.modules.filter((m) => m.lp === p.n).map((m) => `<li>${esc(m.title)} <span>${m.questions.length}q</span></li>`).join('')}</ol></div>`).join('')}</div>`;
  }).join('');
  const css = `
  @page { size: A4 landscape; }
  body { font-size: 8.4pt; line-height: 1.38; zoom: 0.9; } li { margin: 0.6pt 0; } .map { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5mm; }
  .top { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #C4622D; padding-bottom: 3mm; margin-bottom: 4mm; }
  .top h1 { font-size: 20pt; margin: 0; } .top .stats { display: flex; gap: 7mm; } .top .stats div { text-align: right; }
  .top .stats b { display: block; font-family: Georgia, serif; font-size: 15pt; color: #1C1C1A; }
  .area { border: 1px solid #E8E6DF; border-radius: 5pt; padding: 3mm; background: #FFFFFF; } .area .w { color: #C4622D; font-weight: 700; font-size: 7.5pt; letter-spacing: .08em; text-transform: uppercase; }
  .area h2 { font-size: 10.5pt; border: 0; margin: 1mm 0 2mm; padding: 0; } .lp { margin-top: 2.5mm; } .lp h3 { font-size: 8.8pt; margin: 0 0 1mm; color: #A04E22; font-family: inherit; }
  .lp ol { margin: 0; padding-left: 4.5mm; } .lp li span { color: #8A8982; font-size: 7.5pt; }
  .steps { display: grid; grid-template-columns: repeat(5, 1fr); gap: 3mm; margin-top: 5mm; } .steps div { border-top: 2px solid #C4622D; padding-top: 1.5mm; }
  .steps b { display: block; color: #1C1C1A; }`;
  const body = `<style>${css}</style><div class="top"><div><div class="eyebrow" style="color:#C4622D">AI-200 Prep · Course map</div><h1>Azure AI Cloud Developer (AI-200)</h1></div><div class="stats"><div><b>${d.course.paths.length}</b>learning paths</div><div><b>${d.modules.length}</b>modules</div><div><b>${totalQ}</b>questions</div><div><b>${d.mocks.length}</b>mock exams</div></div></div><div class="map">${cols}</div><div class="steps"><div><b>1. Diagnostic</b>One question per module shows where you stand.</div><div><b>2. Learn</b>Read a lesson; answer the quick check after each section.</div><div><b>3. Practise</b>Do the module's questions with hints; aim for 70%+.</div><div><b>4. Hands-on</b>The tested lab, or the module's Learn exercise.</div><div><b>5. Mocks</b>75%+ on two mocks, then book the exam.</div></div><p style="margin-top:4mm;color:#6B6A63;font-size:7.8pt">Free course by Aryan Tripathi · ${SITE.replace('https://', '')} · github.com/EricKart/ai-200-prep · Built ${d.built} (${d.rev}). Not affiliated with Microsoft.</p>`;
  return { charts: [], html: page('AI-200 course map', body), landscape: true };
}

export { decisions };
