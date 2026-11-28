// Markdown → HTML for the downloads. Mermaid blocks become placeholders filled with pre-rendered SVG,
// GitHub alerts become callouts, and relative links become absolute (site for course pages, GitHub otherwise),
// so they still work inside a downloaded file.
import path from 'node:path';
import { Marked } from 'marked';
import { REPO, SITE } from './content.mjs';

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Inline Markdown for short strings (question text, options, hints): `code`, **bold**, *italic*. */
export function inline(s) {
  return String(s ?? '')
    .split(/(`[^`]*`)/)
    .map((part) => part.startsWith('`') && part.endsWith('`') && part.length > 1
      ? `<code>${esc(part.slice(1, -1))}</code>`
      : esc(part).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>'))
    .join('');
}

/** Absolute URL for a link found in repo file `from`. */
export function absolute(from, href, modules) {
  if (/^(https?:|mailto:|#)/.test(href)) return href;
  const [rel, hash = ''] = href.split('#');
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), rel)).replace(/\/$/, '');
  const anchor = hash ? `#${hash}` : '';
  let m;
  if ((m = /^content\/lessons\/(lp\d+m\d+)\.md$/.exec(target))) {
    const mod = modules.find((x) => x.id === m[1]);
    if (mod) return mod.siteUrl + anchor;
  }
  if ((m = /^practice\/(lp\d+m\d+)\.md$/.exec(target))) {
    const mod = modules.find((x) => x.id === m[1]);
    if (mod) return `${mod.siteUrl}/practice`;
  }
  if ((m = /^content\/cheatsheets\/([\w-]+)\.md$/.exec(target)) && m[1] !== 'README') return `${SITE}/cheatsheets/${m[1]}${anchor}`;
  if ((m = /^guides\/([\w-]+)\.md$/.exec(target)) && m[1] !== 'coverage') return `${SITE}/guides/${m[1]}${anchor}`;
  if (target === 'labs' || target === 'labs/README.md') return `${SITE}/labs`;
  if (target === 'README.md' || target === 'content/lessons') return SITE;
  const isDir = rel.endsWith('/') || !path.posix.extname(target);
  return `${REPO}/${isDir ? 'tree' : 'blob'}/main/${target}${anchor}`;
}

const slug = (s) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-');

/**
 * Render Markdown. Returns { html, diagrams } where diagrams are the Mermaid sources in order; the HTML holds
 * <figure data-diagram="k"> placeholders for them (fill with fillDiagrams).
 */
export function render(md, { from = '', modules = [], idPrefix = '' } = {}) {
  const diagrams = [];
  const marked = new Marked({ gfm: true });
  marked.use({
    renderer: {
      code({ text, lang }) {
        if (lang === 'mermaid') {
          let chart = text;
          let title = '';
          const fm = /^---\s*\ntitle:\s*(.+?)\s*\n---\s*\n/.exec(chart);
          if (fm) { title = fm[1]; chart = chart.slice(fm[0].length); }
          diagrams.push({ chart, title });
          return `<figure class="diagram" data-diagram="${diagrams.length - 1}"><figcaption>${esc(title || 'Diagram')}</figcaption><div class="svg"></div></figure>\n`;
        }
        return `<pre><code>${esc(text)}</code></pre>\n`;
      },
      html({ text }) {
        return /^<!--/.test(text.trim()) ? '' : text; // widget markers and build comments
      },
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        return `<h${depth} id="${idPrefix}${slug(inner)}">${inner}</h${depth}>\n`;
      },
      link({ href, title, tokens }) {
        const text = this.parser.parseInline(tokens);
        return `<a href="${esc(absolute(from, href, modules))}"${title ? ` title="${esc(title)}"` : ''}>${text}</a>`;
      },
    },
  });
  let html = marked.parse(md);
  // GitHub alerts → callouts. "**Exam traps**" right after the marker becomes the title.
  html = html.replace(/<blockquote>\s*<p>\[!(WARNING|NOTE|TIP|IMPORTANT|CAUTION)\]\s*(?:<strong>([^<]*)<\/strong>)?\s*/g, (_, kind, title) => {
    const k = kind === 'TIP' ? 'tip' : kind === 'NOTE' ? 'note' : 'warning';
    return `<blockquote class="callout ${k}"><p class="callout-title">${esc(title || (k === 'tip' ? 'Tip' : k === 'note' ? 'Note' : 'Watch out'))}</p><p>`;
  }).replace(/<p class="callout-title">([^<]*)<\/p><p>\s*<\/p>/g, '<p class="callout-title">$1</p>');
  return { html, diagrams };
}

/** Put rendered SVGs into the placeholders. svgs[k] matches diagrams[k]. */
export function fillDiagrams(html, svgs) {
  return html.replace(/<figure class="diagram" data-diagram="(\d+)">(<figcaption>.*?<\/figcaption>)<div class="svg"><\/div><\/figure>/g,
    (_, k, cap) => `<figure class="diagram">${cap}<div class="svg">${svgs[Number(k)] ?? ''}</div></figure>`);
}
