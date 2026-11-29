/**
 * The README's example output must be real.
 *
 * A README that shows output the tool does not produce is a small lie that
 * nobody checks until a user does. This test runs the command the README
 * tells people to run and checks the numbers it claims.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { runSpecgate, runQuality } from '../src/index.js';
import { renderText } from '../src/report.js';
import { renderQualityText } from '../src/quality/report.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, '..');
const readme = fs.readFileSync(path.join(repoRoot, 'README.md'), 'utf8');

const EXAMPLE = path.join(repoRoot, 'examples', 'invoice-export');
const QUALITY_EXAMPLE = path.join(repoRoot, 'examples', 'quality-spec');

test('the README shows the coverage score the tool actually produces', () => {
  const report = runSpecgate({ root: EXAMPLE, specFiles: ['SPEC.md'] });
  const out = renderText(report);
  assert.match(
    out,
    new RegExp(`Requirement coverage: ${report.summary.score}%`),
    'the rendered output does not contain its own score'
  );
  // The README quotes "Requirement coverage: 80%  (5 criteria)".
  assert.ok(
    readme.includes(`Requirement coverage: ${report.summary.score}%  (${report.summary.total} criteria)`),
    `the README should show "Requirement coverage: ${report.summary.score}%  (${report.summary.total} criteria)"`
  );
});

test('the README shows the quality score the tool actually produces', () => {
  const report = runQuality({ root: QUALITY_EXAMPLE, specFiles: ['SPEC.md'] });
  const out = renderQualityText(report);
  assert.match(out, new RegExp(`Spec quality: ${report.summary.score}%`));
  assert.ok(
    readme.includes(`Spec quality: ${report.summary.score}%  (${report.summary.total} criteria)`),
    `the README should show "Spec quality: ${report.summary.score}%  (${report.summary.total} criteria)"`
  );
});

test('every dimension score in the README matches the tool', () => {
  const report = runQuality({ root: QUALITY_EXAMPLE, specFiles: ['SPEC.md'] });
  for (const d of report.dimensions) {
    if (d.score === null) continue;
    // The README lists each dimension with its score, e.g.
    // "  E3 Verifiable                                   72% ███████░░░"
    const line = readme
      .split('\n')
      .find((l) => l.includes(`${d.code} ${d.name}`) && l.includes('%'));
    assert.ok(line, `the README does not show dimension ${d.code} ${d.name}`);
    assert.ok(
      line.includes(`${String(d.score).padStart(3)}%`),
      `the README shows ${d.code} ${d.name} as "${line.trim()}" but the tool reports ${d.score}%`
    );
  }
});

test('every README version reference points at the current version', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  const v = pkg.version;
  // Release URLs and action pins must match the version being released, or
  // the README tells people to install something else.
  const stale = [];
  for (const m of readme.matchAll(/specgate[@/-]v?(\d+\.\d+\.\d+)/g)) {
    if (m[1] !== v) stale.push(m[0]);
  }
  for (const m of readme.matchAll(/specgate:(\d+\.\d+\.\d+)/g)) {
    if (m[1] !== v) stale.push(m[0]);
  }
  assert.deepEqual(stale, [], `the README references a different version than ${v}: ${stale.join(', ')}`);
});
