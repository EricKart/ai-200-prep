// Headless Chrome for two jobs: rendering Mermaid diagrams to SVG (once, cached) and printing PDFs.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright-core';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const CACHE = path.join(HERE, '.cache', 'svg');

function chromePath() {
  const tries = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium'];
  const p = tries.find((x) => x && fs.existsSync(x));
  if (!p) throw new Error('Google Chrome not found. Set CHROME_PATH.');
  return p;
}

let browser;
export async function open() {
  browser ??= await chromium.launch({ executablePath: chromePath(), headless: true });
  return browser;
}
export async function close() {
  await browser?.close();
  browser = undefined;
}

// Same palette as the site's diagrams.
const THEME = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', fontSize: '13px',
  background: '#FFFFFF', primaryColor: '#FDF3EC', primaryBorderColor: '#C4622D', primaryTextColor: '#1C1C1A',
  secondaryColor: '#F2F1EC', secondaryBorderColor: '#D4D2C8', secondaryTextColor: '#1C1C1A', tertiaryColor: '#FFFFFF',
  tertiaryBorderColor: '#E8E6DF', tertiaryTextColor: '#48473F', lineColor: '#8A8982', textColor: '#1C1C1A',
  mainBkg: '#FDF3EC', nodeBorder: '#C4622D', clusterBkg: '#F2F1EC', clusterBorder: '#D4D2C8', edgeLabelBackground: '#FFFFFF',
  actorBkg: '#FDF3EC', actorBorder: '#C4622D', actorTextColor: '#1C1C1A', actorLineColor: '#D4D2C8', signalColor: '#48473F',
  signalTextColor: '#1C1C1A', noteBkgColor: '#F2F1EC', noteBorderColor: '#D4D2C8', noteTextColor: '#48473F',
};

/** Mermaid sources → SVG strings, rendered in Chrome with the bundled Mermaid. Cached by content hash. */
export async function renderDiagrams(charts) {
  fs.mkdirSync(CACHE, { recursive: true });
  const key = (c) => crypto.createHash('sha1').update(JSON.stringify(THEME) + c).digest('hex').slice(0, 16);
  const out = charts.map((c) => {
    const f = path.join(CACHE, `${key(c)}.svg`);
    return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
  });
  const todo = charts.map((c, i) => (out[i] === null ? i : -1)).filter((i) => i >= 0);
  if (!todo.length) return out;
  const page = await (await open()).newPage();
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ path: path.join(HERE, 'node_modules/mermaid/dist/mermaid.min.js') });
  await page.evaluate((theme) => {
    window.mermaid.initialize({ startOnLoad: false, theme: 'base', themeVariables: theme, securityLevel: 'strict', htmlLabels: false,
      flowchart: { curve: 'basis', htmlLabels: false, padding: 12, wrappingWidth: 220 } });
  }, THEME);
  for (const i of todo) {
    const svg = await page.evaluate(async ([id, src]) => (await window.mermaid.render(id, src)).svg, [`d${i}`, charts[i]]);
    // Fixed ids would collide when many diagrams share one page: make them unique per diagram.
    const k = key(charts[i]);
    const unique = svg.replace(new RegExp(`\\bd${i}\\b`, 'g'), `dg-${k}`);
    fs.writeFileSync(path.join(CACHE, `${k}.svg`), unique);
    out[i] = unique;
  }
  await page.close();
  return out;
}

/** HTML string → PDF file. Footer carries the page number and the course link. */
export async function pdf(html, file, { landscape = false, footer = 'AI-200 Prep · aryantripathi.dev/ai-200' } = {}) {
  const page = await (await open()).newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.pdf({
    path: file, format: 'A4', landscape, printBackground: true,
    margin: { top: '14mm', bottom: '16mm', left: '13mm', right: '13mm' },
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: `<div style="width:100%;font:8px -apple-system,Segoe UI,sans-serif;color:#8A8982;padding:0 13mm;display:flex;justify-content:space-between"><span>${footer}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`,
  });
  await page.close();
}
