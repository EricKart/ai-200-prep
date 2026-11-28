// Reads the course content from the repo, in one shape every download uses.
import fs from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
export const SITE = 'https://aryantripathi.dev/ai-200';
export const REPO = 'https://github.com/EricKart/ai-200-prep';

/** Lesson Markdown without the GitHub-only parts: title block, "In this lesson", "Check yourself", footer. */
export function lessonBody(md) {
  return md
    .replace(/^# .*\n+(?:>.*\n)+\n?/, '')
    .replace(/\*\*In this lesson\*\*\n+(?:\d+\. .*\n)+\n?/, '')
    .replace(/\n## Check yourself[\s\S]*$/, '\n')
    .replace(/\n---\n+Part of \*\*AI-200 Prep\*\*[\s\S]*$/, '\n')
    .trim();
}

/** A repo document split into title, intro (the header blockquote) and body, footer dropped. */
export function doc(md) {
  const title = /^# (.+)$/m.exec(md)?.[1] ?? '';
  const head = /^# .*\n+((?:>.*\n)+)?\n?/.exec(md);
  const intro = (head?.[1] ?? '').split('\n').map((l) => l.replace(/^>\s?/, '')).filter((l) => l && !/^Part of \[AI-200 Prep\]/.test(l)).join(' ');
  const body = md.slice(head ? head[0].length : 0).replace(/\n---\n+Part of \*\*AI-200 Prep\*\*[\s\S]*$/, '\n').trim();
  return { title, intro, body };
}

/** Decision rows ("You need… | Answer | Don't confuse with") from a cheat sheet. */
export function decisions(md) {
  const out = [];
  let section = '';
  let inTable = false;
  for (const line of md.split('\n')) {
    if (line.startsWith('## ')) { section = line.slice(3).trim(); inTable = false; continue; }
    if (/^\|\s*You need/i.test(line)) { inTable = true; continue; }
    if (!inTable) continue;
    if (!line.startsWith('|')) { inTable = false; continue; }
    if (/^\|\s*-/.test(line)) continue;
    const c = line.split('|').slice(1, -1).map((x) => x.trim());
    if (c.length >= 2) out.push({ section, need: c[0], answer: c[1], confuse: c[2] ?? '' });
  }
  return out;
}

/** Bullets inside every "> [!WARNING] **Exam traps**" box of a lesson, per section. */
export function traps(md) {
  const out = [];
  let section = '';
  const lines = md.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('## ')) section = lines[i].slice(3).trim();
    if (/^> \[!WARNING\]/.test(lines[i])) {
      const items = [];
      for (let j = i + 1; j < lines.length && lines[j].startsWith('>'); j++) {
        const m = /^>\s*- (.+)$/.exec(lines[j]);
        if (m) items.push(m[1]);
      }
      if (items.length) out.push({ section, items });
    }
  }
  return out;
}

export function load() {
  const course = JSON.parse(read('course.json'));
  const modules = [];
  for (const p of course.paths) {
    for (const m of p.modules) {
      const lessonMd = read(`content/lessons/${m.id}.md`);
      const bank = JSON.parse(read(`content/questions/${m.id}.json`));
      modules.push({
        id: m.id, lp: p.n, n: m.n, title: m.title, minutes: m.minutes, learnUrl: m.learnUrl, slug: m.slug,
        units: m.units.filter((u) => !u.exercise), exercise: m.units.find((u) => u.exercise),
        siteUrl: `${SITE}/lp-${p.n}/${m.slug}`,
        lessonMd, lesson: lessonBody(lessonMd), traps: traps(lessonMd),
        questions: bank.questions,
      });
    }
  }
  const sheetIds = [...course.paths.map((p) => `lp${p.n}`), 'which-service', 'limits-and-defaults', 'cli-commands', 'kql']
    .filter((s) => fs.existsSync(path.join(ROOT, `content/cheatsheets/${s}.md`)));
  const sheets = sheetIds.map((id) => ({ id, ...doc(read(`content/cheatsheets/${id}.md`)), raw: read(`content/cheatsheets/${id}.md`) }));
  const mocks = fs.readdirSync(path.join(ROOT, 'mocks')).filter((f) => f.endsWith('.json')).sort()
    .map((f) => ({ id: f.replace(/\.json$/, ''), ...JSON.parse(read(`mocks/${f}`)) }));
  const guides = ['study-plan-2-weeks', 'study-plan-4-weeks', 'exam-day'].map((id) => ({ id, ...doc(read(`guides/${id}.md`)) }));
  let rev = 'local';
  try {
    rev = read('.git/HEAD').trim();
    if (rev.startsWith('ref:')) rev = read(`.git/${rev.slice(5)}`).trim();
    rev = rev.slice(0, 7);
  } catch { /* not a checkout */ }
  return { course, modules, sheets, mocks, guides, rev, built: new Date().toISOString().slice(0, 10) };
}
