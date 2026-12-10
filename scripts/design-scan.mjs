#!/usr/bin/env node
/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

/*
 * design-scan: heuristic audit for the visual vocabulary that makes a product site
 * read as "generated landing page" instead of an engineering documentation portal.
 *
 * It is a lint, not a judge. A hit is a prompt to look at the screen, not a defect.
 *
 *   node scripts/design-scan.mjs [--json]
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const SKIP = new Set(['node_modules', 'dist', 'dev/corpus', '.git', 'worker/dist', 'data']);

const TARGETS = /\.(tsx|ts|vue|css|html)$/;

/*
 * `weight` feeds the verdict. Only patterns that are strongly associated with
 * template landing pages carry weight; house style (mono eyebrows, motion) does not.
 */
const CHECKS = [
  {
    id: 'gradient-text',
    label: 'Gradient / clipped headline text',
    re: /\bbg-clip-text\b|\btext-transparent\b/,
    weight: 3,
    advice: 'Use solid ink. Clipped gradients are the single loudest template tell.',
  },
  {
    id: 'violet-palette',
    label: 'Violet / indigo / fuchsia palette',
    re: /\b(?:bg|from|to|via)-(?:purple|indigo|fuchsia|violet)-\d{2,3}\b/,
    weight: 2,
    advice: 'Keep the palette monochrome; accent color should come from status, not branding.',
  },
  {
    id: 'multi-stop-gradient',
    label: 'Decorative multi-stop gradient fill',
    re: /\bbg-gradient-to-[a-z]+\b/,
    weight: 2,
    advice: 'Prefer flat surfaces or a single hairline. Gradients read as generated chrome.',
  },
  {
    id: 'blurred-orb',
    label: 'Blurred colour orb / glow blob',
    re: /\bblur-(?:2xl|3xl)\b|\bblur-\[(?:[6-9]\d|\d{3,})px\]/,
    weight: 3,
    advice: 'Delete the orbs. They carry no information and date the layout instantly.',
  },
  {
    id: 'grid-backdrop',
    label: 'Grid / dot backdrop behind content',
    re: /\b(?:grid|dot)-backdrop\b/,
    weight: 2,
    advice: 'A rule or a margin is enough; decorative graph paper is a template prop.',
  },
  {
    id: 'bento-grid',
    label: 'Bento-style feature grid',
    re: /\bbento\b/,
    weight: 2,
    advice: 'Feature bento grids imply marketing, not reference material.',
  },
  {
    id: 'oversized-radii',
    label: 'Oversized corner radius (2rem+)',
    re: /\brounded-(?:3xl|\[(?:2|3|4)rem\])\b/,
    weight: 1,
    advice: 'Large radii on big containers make a portal look like a SaaS hero.',
  },
  {
    id: 'glow-shadow',
    label: 'Glow / coloured shadow',
    re: /\bshadow-\[0_0\b|\bdrop-shadow-\[/,
    weight: 1,
    advice: 'Use neutral elevation; coloured glow is decorative.',
  },
  {
    id: 'fake-social-proof',
    label: 'Invented social proof',
    re: /\btrusted by\b|\bused by\b|\b\d{1,3}(?:,\d{3})+\+?\s+(?:users|teams|companies)\b/i,
    weight: 3,
    advice: 'Remove invented numbers. State only what the index can prove.',
  },
  {
    id: 'ai-copy',
    label: 'AI marketing vocabulary',
    re: /\bAI-powered\b|\bpowered by AI\b|\bsupercharge\b|\brevolutionary\b|\bnext-gen\b|\beffortless\b|\bgame-chang\w*\b|\bunlock the power\b/i,
    weight: 2,
    advice: 'Describe the artefact (manual, contract, digest), not the promise.',
  },
  {
    id: 'emoji-decoration',
    label: 'Emoji used as UI decoration',
    re: /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u,
    weight: 1,
    advice: 'Icons belong to the icon set, not the copy.',
  },
  {
    id: 'pill-overuse',
    label: 'Pill-shaped everything',
    re: /\brounded-full\b/,
    weight: 1,
    advice: 'Reserve full radius for avatars, dots and genuine chips.',
  },
  {
    id: 'all-caps-eyebrow',
    label: 'Mono all-caps eyebrow',
    re: /uppercase tracking-\[0?\.\d/,
    weight: 1,
    advice: 'One eyebrow is fine. Thirty-six is a texture.',
  },
  {
    id: 'transition-all',
    label: 'Blanket transition-all',
    re: /\btransition-all\b/,
    weight: 1,
    advice: 'Name the properties; blanket transitions jank on layout changes.',
  },
];

function walk(dir, out) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const rel = relative(ROOT, path);
    if (SKIP.has(rel) || SKIP.has(entry)) continue;
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else if (TARGETS.test(entry)) out.push(path);
  }
}

const files = [];
walk(join(ROOT, 'src'), files);
if (statSync(join(ROOT, 'index.html'), { throwIfNoEntry: false })) {
  files.push(join(ROOT, 'index.html'));
}

const results = CHECKS.map((check) => ({ ...check, hits: [] }));

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const lines = text.split('\n');
  for (const result of results) {
    lines.forEach((line, i) => {
      if (result.re.test(line)) {
        result.hits.push(`${relative(ROOT, file)}:${i + 1}`);
      }
    });
  }
}

const json = process.argv.includes('--json');
const maxWeight = CHECKS.reduce((sum, check) => sum + check.weight * 4, 0);
const rawScore = results.reduce(
  (sum, result) => sum + result.weight * Math.min(result.hits.length, 4),
  0,
);
const score = Math.round((rawScore / maxWeight) * 100);

const verdict =
  score >= 55
    ? 'reads as a generated landing page'
    : score >= 30
      ? 'mixed: portal content wrapped in landing-page chrome'
      : 'reads as a documentation portal';

if (json) {
  console.log(
    JSON.stringify(
      {
        files: files.length,
        score,
        verdict,
        signals: results.map(({ id, label, hits, weight }) => ({
          id,
          label,
          weight,
          count: hits.length,
          hits: hits.slice(0, 5),
        })),
      },
      null,
      2,
    ),
  );
} else {
  const width = Math.max(...CHECKS.map((check) => check.label.length));
  console.log(`\nDesign scan — ${files.length} files\n`);
  console.log(`  verdict  ${verdict}`);
  console.log(`  score    ${score}/100 heuristics\n`);

  for (const result of results) {
    const count = result.hits.length;
    const mark = count === 0 ? 'ok ' : result.weight >= 2 ? '!! ' : '~  ';
    const where = count > 0 ? `  ${result.hits.slice(0, 2).join(', ')}` : '';
    console.log(
      `${mark}${result.label.padEnd(width)} ${String(count).padStart(3)}${where}`,
    );
  }

  const actionable = results
    .filter((result) => result.hits.length > 0 && result.weight >= 2)
    .sort((a, b) => b.weight * b.hits.length - a.weight * a.hits.length);

  if (actionable.length > 0) {
    console.log('\nWorth fixing:\n');
    for (const result of actionable) {
      console.log(`  - ${result.label}`);
      console.log(`    ${result.advice}`);
    }
  }

  console.log('');
}
