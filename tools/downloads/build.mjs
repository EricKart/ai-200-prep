#!/usr/bin/env node
// Builds every download into dist/downloads:
//   PDFs (cheat sheets, notes per learning path, exam traps, practice workbook, 3 mock papers, course map,
//   printable flashcards), the offline interactive study pack (one HTML file), flashcards for Anki (CSV),
//   and the question bank (CSV + JSON). Run: cd tools/downloads && npm ci && npm run build
//   Options: --only pack|pdf|data   (skip the rest while working on one)
import fs from 'node:fs';
import path from 'node:path';
import { load, decisions, ROOT } from './content.mjs';
import { fillDiagrams, esc, inline } from './md.mjs';
import { close, pdf, renderDiagrams } from './browser.mjs';
import * as docs from './docs.mjs';
import { buildPack } from './pack.mjs';

const OUT = path.join(ROOT, 'dist', 'downloads');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const want = (k) => !only || only === k;
fs.mkdirSync(OUT, { recursive: true });
const d = load();
const files = [];
const note = (name, what) => {
  const size = fs.statSync(path.join(OUT, name)).size;
  files.push({ name, what, size });
  console.log(`${name.padEnd(42)} ${(size / 1024).toFixed(0).padStart(6)} KB  ${what}`);
};

async function printDoc(name, built, what) {
  const svgs = built.charts.length ? await renderDiagrams(built.charts) : [];
  await pdf(fillDiagrams(built.html, svgs), path.join(OUT, name), { landscape: built.landscape });
  note(name, what);
}

// ── data exports ─────────────────────────────────────────────────────────────
const csvCell = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const plain = (s) => String(s ?? '').replace(/`/g, '').replace(/\*\*/g, '');
const cards = decisions(d.sheets.find((s) => s.id === 'which-service').raw);

if (want('data')) {
  // Anki: Basic note type, fields Front;Back;Tags (HTML allowed). Import: File → Import, "Fields separated by: Semicolon".
  const anki = ['#separator:Semicolon', '#html:true', '#tags column:3', ...cards.map((c) => [
    csvCell(`<div style="font-size:12px;color:#8A8982">${esc(c.section)}</div><div>You need: ${inline(c.need)}</div>`),
    csvCell(`<b>${inline(c.answer)}</b>${c.confuse ? `<div style="margin-top:6px;color:#6B6A63">Don't confuse with: ${inline(c.confuse)}</div>` : ''}`),
    csvCell(`AI-200 ${(/\((LP[\d–-]+)\)/.exec(c.section)?.[1] ?? '').replace(/[–-]/g, '_')}`),
  ].join(';'))].join('\n');
  fs.writeFileSync(path.join(OUT, 'AI-200-Flashcards-Anki.txt'), anki + '\n');
  note('AI-200-Flashcards-Anki.txt', `${cards.length} flashcards for Anki`);

  const rows = [['id', 'learning_path', 'module', 'unit', 'type', 'pool', 'scenario', 'difficulty', 'question', 'options', 'answer', 'reasons', 'hint', 'explanation', 'learn_url'].join(',')];
  const all = [];
  for (const m of d.modules) {
    for (const q of m.questions) {
      const unit = m.units.find((u) => u.u === q.unit);
      let options = '', answer = '', reasons = '';
      if (q.type === 'single' || q.type === 'multi') {
        options = q.options.map((o, i) => `${'ABCDEFG'[i]}) ${plain(o.text)}`).join(' | ');
        answer = [].concat(q.answer).map((i) => 'ABCDEFG'[i]).join(',');
        reasons = q.options.map((o, i) => `${'ABCDEFG'[i]}: ${plain(o.why)}`).join(' | ');
      } else if (q.type === 'yesno') {
        options = q.rows.map((r, i) => `${i + 1}) ${plain(r.text)}`).join(' | ');
        answer = q.rows.map((r) => (r.answer ? 'Yes' : 'No')).join(',');
        reasons = q.rows.map((r, i) => `${i + 1}: ${plain(r.why)}`).join(' | ');
      } else if (q.type === 'match') {
        options = `Choices: ${q.choices.map(plain).join(' / ')} || ${q.items.map((it, i) => `${i + 1}) ${plain(it.text)}`).join(' | ')}`;
        answer = q.items.map((it) => plain(q.choices[it.answer])).join(',');
        reasons = q.items.map((it, i) => `${i + 1}: ${plain(it.why)}`).join(' | ');
      } else if (q.type === 'order') {
        options = q.steps.map(plain).join(' | ');
        answer = 'Steps are listed in the correct order';
      }
      rows.push([q.id, m.lp, m.title, unit?.title ?? q.unit, q.type, q.pool, q.scenario, q.difficulty, plain(q.q), options, answer, reasons, plain(q.hint), plain(q.explain), unit?.url ?? m.learnUrl].map(csvCell).join(','));
      all.push({ ...q, module: m.id, moduleTitle: m.title, learnUrl: unit?.url ?? m.learnUrl });
    }
  }
  fs.writeFileSync(path.join(OUT, 'AI-200-Questions.csv'), '﻿' + rows.join('\r\n') + '\r\n'); // BOM so Excel reads UTF-8
  note('AI-200-Questions.csv', `${all.length} questions for Excel or Sheets`);
  fs.writeFileSync(path.join(OUT, 'AI-200-Questions.json'), JSON.stringify({ source: 'https://github.com/EricKart/ai-200-prep', licence: 'CC BY-NC-SA 4.0', built: d.built, commit: d.rev, mocks: d.mocks, questions: all }, null, 1));
  note('AI-200-Questions.json', `${all.length} questions + mock lists, for developers`);
}

// ── PDFs ─────────────────────────────────────────────────────────────────────
if (want('pdf')) {
  await printDoc('AI-200-Course-Map.pdf', docs.courseMap(d), 'one-page course map');
  await printDoc('AI-200-Cheat-Sheets.pdf', docs.cheatsheetBook(d), `all ${d.sheets.length} cheat sheets`);
  await printDoc('AI-200-Exam-Traps.pdf', docs.trapsBooklet(d), 'every exam trap');
  for (const p of d.course.paths) await printDoc(`AI-200-LP${p.n}-Notes.pdf`, docs.lpNotes(d, p.n), `notes: ${p.short}`);
  await printDoc('AI-200-Practice-Workbook.pdf', docs.workbook(d), 'practice questions with hints and answer keys');
  for (const m of d.mocks) await printDoc(`AI-200-${m.id.replace(/^mock-/, 'Mock-Exam-')}.pdf`, docs.mockPaper(d, m), `${m.title} on paper`);
  // Printable flashcards: fronts, then backs mirrored for long-edge duplex printing.
  const per = 8;
  const pages = [];
  for (let i = 0; i < cards.length; i += per) {
    const set = cards.slice(i, i + per);
    while (set.length < per) set.push(null);
    const cell = (c, back) => `<div class="card">${c ? (back ? `<div class="k">Answer</div><div class="a">${inline(c.answer)}</div>${c.confuse ? `<div class="c">Don't confuse with: ${inline(c.confuse)}</div>` : ''}` : `<div class="k">${esc(c.section)}</div><div class="n">You need… ${inline(c.need)}</div>`) : ''}</div>`;
    pages.push(`<div class="sheet">${set.map((c) => cell(c, false)).join('')}</div>`);
    const mirrored = [];
    for (let r = 0; r < per / 2; r++) mirrored.push(set[r * 2 + 1], set[r * 2]);
    pages.push(`<div class="sheet">${mirrored.map((c) => cell(c, true)).join('')}</div>`);
  }
  const fcCss = `.sheet { display: grid; grid-template-columns: 1fr 1fr; grid-auto-rows: 64mm; gap: 0; break-after: page; }
  .card { border: 1px dashed #D4D2C8; padding: 6mm; display: flex; flex-direction: column; gap: 3mm; }
  .card .k { font-size: 7pt; letter-spacing: .1em; text-transform: uppercase; color: #C4622D; font-weight: 700; }
  .card .n { font: 600 12pt/1.35 Georgia, serif; color: #1C1C1A; } .card .a { font: 700 12pt/1.35 Georgia, serif; color: #1C1C1A; } .card .c { font-size: 9pt; color: #6B6A63; margin-top: auto; }`;
  await printDoc('AI-200-Flashcards-Print.pdf', { charts: [], html: docs.page('AI-200 flashcards', `<style>${fcCss}</style>${pages.join('')}`) }, `${cards.length} cut-out flashcards (print double-sided, flip on long edge)`);
}

// ── Offline study pack ───────────────────────────────────────────────────────
if (want('pack')) {
  const html = await buildPack(d, cards);
  fs.writeFileSync(path.join(OUT, 'AI-200-Study-Pack.html'), html);
  note('AI-200-Study-Pack.html', 'offline interactive study pack');
}

await close();
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ built: d.built, commit: d.rev, files }, null, 1));
console.log(`\n${files.length} files in dist/downloads`);
