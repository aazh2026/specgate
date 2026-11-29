/**
 * Tests for the spec-quality engine.
 *
 * The most important tests in this file are the ones about *stability*.
 * The old coverage matcher produced a score that depended on how many words
 * the author wrote, which made the whole tool untrustworthy. These tests
 * exist to make sure that defect cannot come back.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { runQuality } from '../src/index.js';
import { scoreSpec, scoreCriterion, buildContext } from '../src/quality/score.js';
import { CHECKS } from '../src/quality/checks.js';
import { DIMENSIONS, PRACTICES, CATEGORIES } from '../src/quality/framework.js';
import { renderQualityText, renderQualityJson, renderQualitySarif } from '../src/quality/report.js';

/** Build a throwaway repo with one spec file. */
function repo(spec, name = 'SPEC.md') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'specgate-quality-'));
  fs.writeFileSync(path.join(root, name), spec);
  return root;
}

/** Run the engine over a spec string. */
function quality(spec, name = 'SPEC.md') {
  const root = repo(spec, name);
  try {
    return runQuality({ root, specFiles: [name] });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/** The failed checks for one criterion, by check id. */
function failures(criterion) {
  const map = new Map();
  for (const c of criterion.checks) {
    if (!c.pass) map.set(c.check, c);
  }
  return map;
}

// ---------------------------------------------------------------------------
// The framework data
// ---------------------------------------------------------------------------

test('framework defines ten dimensions across four categories', () => {
  assert.equal(DIMENSIONS.length, 10);
  assert.deepEqual(
    [...new Set(DIMENSIONS.map((d) => d.category))].sort(),
    ['C', 'E', 'I', 'P']
  );
  for (const d of DIMENSIONS) {
    assert.ok(d.code, 'dimension has a code');
    assert.ok(d.name, 'dimension has a name');
    assert.ok(d.def, 'dimension has a definition');
    assert.ok(d.weight > 0, 'dimension has a positive weight');
  }
});

test('dimension weights sum to 1', () => {
  const total = DIMENSIONS.reduce((s, d) => s + d.weight, 0);
  assert.ok(Math.abs(total - 1) < 1e-9, `weights sum to ${total}, expected 1`);
});

test('framework defines 40 practices, each mapped to a real dimension', () => {
  assert.equal(PRACTICES.length, 40);
  const codes = new Set(DIMENSIONS.map((d) => d.code));
  for (const p of PRACTICES) {
    assert.ok(codes.has(p.dim), `practice ${p.id} points at unknown dimension ${p.dim}`);
    assert.ok(p.name, `practice ${p.id} has a name`);
  }
});

test('every practice id is unique', () => {
  const ids = PRACTICES.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every check names a practice that exists', () => {
  const practiceIds = new Set(PRACTICES.map((p) => p.id));
  for (const [checkId, check] of Object.entries(CHECKS)) {
    assert.ok(practiceIds.has(check.practice), `${checkId} names unknown practice ${check.practice}`);
  }
});

test('categories are named for all four EPIC categories', () => {
  assert.equal(CATEGORIES.E, 'Expressive');
  assert.equal(CATEGORIES.P, 'Precise');
  assert.equal(CATEGORIES.I, 'Interpretable');
  assert.equal(CATEGORIES.C, 'Compartmentalized');
});

// ---------------------------------------------------------------------------
// Stability — the defect that made the old matcher useless
// ---------------------------------------------------------------------------

test('adding harmless words does not change the score', () => {
  const variants = [
    '# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n',
    '# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF file format\n',
    '# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF file format from the admin panel\n',
    '# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF file format from the admin panel on a slow network\n',
  ];

  const scores = variants.map((v) => quality(v).summary.score);
  const spread = Math.max(...scores) - Math.min(...scores);
  assert.ok(
    spread <= 5,
    `score drifted by ${spread} points across meaning-preserving rewrites: ${scores.join(', ')}`
  );
});

test('a synonym does not change the score', () => {
  const a = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n').summary.score;
  const b = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices in PDF format\n').summary.score;
  assert.ok(Math.abs(a - b) <= 5, `synonym changed score: ${a} vs ${b}`);
});

test('the same spec always produces the same score', () => {
  const spec = '# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n';
  const runs = [quality(spec).summary.score, quality(spec).summary.score, quality(spec).summary.score];
  assert.equal(runs[0], runs[1]);
  assert.equal(runs[1], runs[2]);
});

test('the quality score does not depend on the codebase at all', () => {
  const spec = '# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n';
  const bare = quality(spec).summary.score;

  // Same spec, but now with source files that could have been "evidence".
  const root = repo(spec);
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'src', 'export.js'),
    '// AC-1: The admin must export invoices as PDF\nexport function f() { return "pdf"; }\n'
  );
  const withCode = runQuality({ root, specFiles: ['SPEC.md'] }).summary.score;

  assert.equal(bare, withCode, 'adding code changed the quality score');
  fs.rmSync(root, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// Individual checks
// ---------------------------------------------------------------------------

test('flags a vague quality adjective', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The system must be fast\n');
  const f = failures(r.criteria[0]);
  assert.ok(f.has('ambiguity.vagueTerm'));
  assert.match(f.get('ambiguity.vagueTerm').message, /fast/);
});

test('does not flag a quantified requirement as vague', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The system must respond within 200 ms\n');
  assert.ok(!failures(r.criteria[0]).has('ambiguity.vagueTerm'));
});

test('flags "should" as weak modality and suggests "must"', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin should be able to export invoices\n');
  const f = failures(r.criteria[0]);
  assert.ok(f.has('ambiguity.modality'));
  assert.match(f.get('ambiguity.modality').message, /should/);
});

test('accepts "must" as normative modality', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must be able to export invoices\n');
  assert.ok(!failures(r.criteria[0]).has('ambiguity.modality'));
});

test('flags a compound criterion', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF and email them to the account owner\n');
  const f = failures(r.criteria[0]);
  assert.ok(f.has('singular.compound'));
  assert.match(f.get('singular.compound').message, /obligations/);
});

test('accepts a single-obligation criterion', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  assert.ok(!failures(r.criteria[0]).has('singular.compound'));
});

test('flags implementation detail leaking into a product requirement', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The system must use Redis to cache invoice exports\n');
  const f = failures(r.criteria[0]);
  assert.ok(f.has('scope.implementation'));
  assert.match(f.get('scope.implementation').message, /redis/i);
});

test('flags project-management content in a requirement', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF, assigned to Alice for sprint 3\n');
  const f = failures(r.criteria[0]);
  assert.ok(f.has('scope.projectConcern'));
});

test('flags a requirement with no stated outcome', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must be able to export invoices\n');
  const f = failures(r.criteria[0]);
  assert.ok(f.has('verifiable.criteria'));
});

test('accepts a requirement that states an outcome', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices, which returns a CSV file\n');
  assert.ok(!failures(r.criteria[0]).has('verifiable.criteria'));
});

test('flags a missing failure path', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  assert.ok(failures(r.criteria[0]).has('verifiable.negativeCase'));
});

test('accepts a requirement that handles failure', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The system must reject the export when the storage backend is unavailable\n');
  assert.ok(!failures(r.criteria[0]).has('verifiable.negativeCase'));
});

test('flags a hedged requirement', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The system must export invoices as PDF, etc.\n');
  // The hedge check runs through `ambiguity.vagueTerm`'s sibling list; the
  // important thing is that the hedge text is detected somewhere.
  const all = r.criteria[0].checks.map((c) => c.message).join(' ');
  assert.match(all, /etc/i);
});

test('flags a duplicate criterion id', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n- [ ] AC-1: The admin must import invoices from CSV\n');
  const dupes = r.criteria.filter((c) => failures(c).has('conforming.uniqueId'));
  assert.ok(dupes.length >= 1, 'a duplicated id was not flagged');
});

test('flags a missing scope section', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  assert.ok(failures(r.criteria[0]).has('ambiguity.scope'));
});

test('accepts a spec that declares scope', () => {
  const r = quality('# Spec\n\n## Scope\n\nIn scope: PDF export.\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  assert.ok(!failures(r.criteria[0]).has('ambiguity.scope'));
});

test('accepts a spec that declares assumptions', () => {
  const r = quality('# Spec\n\n## Assumptions\n\nThe storage backend is available.\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  assert.ok(!failures(r.criteria[0]).has('dependency.declared'));
});

// ---------------------------------------------------------------------------
// Scoring shape
// ---------------------------------------------------------------------------

test('score is between 0 and 100', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  assert.ok(r.summary.score >= 0 && r.summary.score <= 100);
});

test('a well-written spec scores higher than a careless one', () => {
  const careless = quality(
    '# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The system should be fast and reliable, etc.\n'
  );
  const careful = quality(
    [
      '# Invoice Export — Specification',
      '',
      '## Scope',
      '',
      'In scope: CSV export of invoices for the account owner.',
      '',
      '## Assumptions',
      '',
      '- The storage backend is reachable.',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The admin must export invoices as CSV; the response returns a file with a header row.',
      '- [ ] AC-2: The system must reject the export when the storage backend is unavailable.',
      '',
    ].join('\n')
  );
  assert.ok(
    careful.summary.score > careless.summary.score,
    `careful ${careful.summary.score} should beat careless ${careless.summary.score}`
  );
});

test('every dimension is reported', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  assert.equal(r.dimensions.length, 10);
  for (const d of r.dimensions) {
    assert.ok(typeof d.score === 'number' || d.score === null);
  }
});

test('dimensions with nothing to score are excluded from the average, not counted as zero', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  const scored = r.dimensions.filter((d) => d.score !== null);
  assert.ok(scored.length > 0);
  assert.ok(r.summary.dimensionsScored <= r.summary.dimensionsTotal);
});

test('defect counts match the check results', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  let errors = 0;
  for (const c of r.criteria) {
    for (const ch of c.checks) {
      if (!ch.pass && ch.severity === 'error') errors += 1;
    }
  }
  assert.equal(r.summary.defects.error, errors);
});

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------

test('text report shows the score and the dimensions', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  const out = renderQualityText(r, { verbose: true });
  assert.match(out, /Spec quality: \d+%/);
  assert.match(out, /Unambiguous/);
  assert.match(out, /Verifiable/);
});

test('json report is valid and carries the dimension scores', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  const parsed = JSON.parse(renderQualityJson(r));
  assert.equal(parsed.mode, 'quality');
  assert.equal(parsed.dimensions.length, 10);
  assert.ok(typeof parsed.score === 'number');
  assert.ok(Array.isArray(parsed.criteria[0].checks));
});

test('sarif report is valid 2.1.0', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  const parsed = JSON.parse(renderQualitySarif(r));
  assert.equal(parsed.version, '2.1.0');
  assert.ok(parsed.runs[0].results.length > 0);
  assert.ok(parsed.runs[0].tool.driver.rules.length > 0);
});

test('sarif results carry the practice id', () => {
  const r = quality('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  const parsed = JSON.parse(renderQualitySarif(r));
  const withPractice = parsed.runs[0].results.find((x) => x.properties && x.properties.practice);
  assert.ok(withPractice, 'no sarif result carried a practice id');
  assert.match(withPractice.properties.practice, /^[EIPC]\d\.\d$/);
});

// ---------------------------------------------------------------------------
// Discrimination — the tool must tell a good spec from a bad one
//
// These tests exist because the first version of this engine passed every
// test it had while failing most of its checks on every spec. It reported a
// number; the number did not mean anything.
// ---------------------------------------------------------------------------

/** A spec written the way the framework asks for. */
const WELL_WRITTEN = [
  '# Export — Specification',
  '',
  '## Scope',
  '',
  'In scope: session revocation. Out of scope: session creation.',
  '',
  '## Assumptions',
  '',
  '- The session store is reachable.',
  '',
  '## Constraints',
  '',
  '- Revocation must complete within 100 ms.',
  '',
  '## Plan',
  '',
  'Implemented as a single service method.',
  '',
  '## Tasks',
  '',
  '- [ ] Task 1: implement the revoke method',
  '',
  '## Data Model',
  '',
  'Sessions table: id, user_id, revoked_at.',
  '',
  '## Acceptance Criteria',
  '',
  '- [ ] AC-1: The operator must revoke a session; the response returns 204 within 100 ms',
  '- [ ] AC-2: The system must reject the request when the token is invalid; the response returns 401 within 50 ms',
  '',
].join('\n');

/** A spec written the way the framework complains about. */
const CARELESSLY_WRITTEN = [
  '# Export',
  '',
  '## Acceptance Criteria',
  '',
  '- [ ] AC-1: The system should be fast and reliable, etc. The operator can revoke a session using Redis.',
  '- [ ] AC-2: It works properly and is user-friendly.',
  '',
].join('\n');

test('a well-written spec scores clearly higher than a careless one', () => {
  const good = quality(WELL_WRITTEN).summary.score;
  const bad = quality(CARELESSLY_WRITTEN).summary.score;
  assert.ok(
    good > bad + 20,
    `expected the good spec to win by a wide margin, got ${good} vs ${bad}`
  );
});

test('the good spec reaches a respectable score', () => {
  const r = quality(WELL_WRITTEN);
  assert.ok(
    r.summary.score >= 70,
    `a spec written to the framework should score at least 70, got ${r.summary.score}`
  );
});

test('the criteria-level dimensions discriminate between good and careless specs', () => {
  const good = quality(WELL_WRITTEN);
  const bad = quality(CARELESSLY_WRITTEN);
  const badByCode = new Map(bad.dimensions.map((d) => [d.code, d]));

  // Not every dimension has to discriminate: Conforming measures whether a
  // spec follows a template, and two specs can follow the same template
  // equally well. What must hold is that the dimensions which *do* measure
  // the writing quality — Unambiguous, Verifiable, Scope Discipline — all
  // separate the two.
  const MUST_DISCRIMINATE = ['E1', 'E3', 'C1'];
  for (const code of MUST_DISCRIMINATE) {
    const g = good.dimensions.find((d) => d.code === code);
    const b = badByCode.get(code);
    assert.ok(
      g.score > b.score,
      `dimension ${code} (${g.name}) did not discriminate: good=${g.score} bad=${b.score}`
    );
  }
});

test('the careless spec scores badly on the dimensions that matter', () => {
  const bad = quality(CARELESSLY_WRITTEN);
  const byCode = new Map(bad.dimensions.map((d) => [d.code, d]));
  assert.ok(byCode.get('E1').score < 40, `Unambiguous should be low, got ${byCode.get('E1').score}`);
  assert.ok(byCode.get('E3').score < 40, `Verifiable should be low, got ${byCode.get('E3').score}`);
});

test('a spec with one id shape is not flagged as inconsistent', () => {
  const r = quality(WELL_WRITTEN);
  const c = r.criteria.find((x) => x.id === 'AC-1');
  assert.ok(!failures(c).has('consistent.notation'));
});

test('a spec with mixed id shapes is flagged as inconsistent', () => {
  const r = quality(
    [
      '# Spec',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The operator must revoke a session; the response returns 204',
      '- [ ] REQ_2: The system must reject the request; the response returns 401',
      '',
    ].join('\n')
  );
  const c = r.criteria.find((x) => x.id === 'AC-1');
  assert.ok(failures(c).has('consistent.notation'));
});

test('a single-document spec cannot fail the navigation check', () => {
  const r = quality(WELL_WRITTEN);
  const c = r.criteria.find((x) => x.id === 'AC-1');
  assert.ok(!failures(c).has('comprehensible.navigation'));
});

test('a quantified limit counts as a quality constraint', () => {
  const r = quality(WELL_WRITTEN);
  const c = r.criteria.find((x) => x.id === 'AC-1');
  assert.ok(!failures(c).has('complete.quality'));
});

test('a requirement and its outcome joined by a semicolon is one obligation', () => {
  const r = quality(WELL_WRITTEN);
  const c = r.criteria.find((x) => x.id === 'AC-1');
  assert.ok(
    !failures(c).has('singular.compound'),
    'the recommended "requirement; outcome" form was flagged as compound'
  );
});

test('two coordinated verbs are two obligations', () => {
  const r = quality(
    [
      '# Spec',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The admin must export invoices as CSV and email them to the account owner',
      '',
    ].join('\n')
  );
  const c = r.criteria[0];
  assert.ok(failures(c).has('singular.compound'));
});

test('a criterion naming one actor is not flagged as multi-property security', () => {
  const r = quality(WELL_WRITTEN);
  const c = r.criteria.find((x) => x.id === 'AC-1');
  assert.ok(!failures(c).has('singular.security'));
});

test('an actor nobody enumerated is still recognised as a subject', () => {
  const r = quality(
    [
      '# Spec',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The auditor must review the export log; the response lists the entries',
      '',
    ].join('\n')
  );
  const c = r.criteria[0];
  assert.ok(!failures(c).has('comprehensible.context'));
});

test('planning artefacts are not counted as acceptance criteria', async () => {
  const { parseSpec } = await import('../src/spec/parse.js');
  const parsed = parseSpec(WELL_WRITTEN, { file: 'SPEC.md' });
  const ids = parsed.criteria.map((c) => c.id);
  assert.ok(!ids.includes('Task 1'), `task leaked into criteria: ${ids.join(', ')}`);
  assert.deepEqual(ids, ['AC-1', 'AC-2']);
});

test('a criterion score is not dragged down by document-level defects', () => {
  // Same criterion text; one spec has a scope section, the other does not.
  const criterion = '- [ ] AC-1: The operator must revoke a session; the response returns 204 within 100 ms';
  const withScope = quality(
    ['# S', '', '## Scope', '', 'Revocation only.', '', '## Acceptance Criteria', '', criterion, ''].join('\n')
  );
  const withoutScope = quality(
    ['# S', '', '## Acceptance Criteria', '', criterion, ''].join('\n')
  );
  const a = withScope.criteria[0].score;
  const b = withoutScope.criteria[0].score;
  assert.equal(a, b, `criterion score changed with the document: ${a} vs ${b}`);
});

test('a criterion score does not depend on how many criteria the spec has', () => {
  const one = quality(
    ['# S', '', '## Acceptance Criteria', '', '- [ ] AC-1: The operator must revoke a session; the response returns 204', ''].join('\n')
  );
  const many = quality(
    [
      '# S',
      '',
      '## Acceptance Criteria',
      '',
      ...Array.from(
        { length: 8 },
        (_, i) => `- [ ] AC-${i + 1}: The operator must revoke a session; the response returns 204`
      ),
      '',
    ].join('\n')
  );
  assert.equal(one.criteria[0].score, many.criteria[0].score);
});

// ---------------------------------------------------------------------------
// Style bias — the tool must not punish a requirement for how it is written
//
// A whole class of bugs in this engine came from one mistake: matching a
// fixed list of verb forms, which happened to be the active voice. A
// requirement written in the passive voice — which ISO/IEC/IEEE 29148
// actually recommends, because it puts the behaviour rather than the
// implementer in the subject position — was reported as stating no outcome
// and as having no modality.
//
// The score must not depend on the author's choice between active and
// passive voice.
// ---------------------------------------------------------------------------

test('the active and passive voice of one requirement score the same', () => {
  const active = quality(
    [
      '# S',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The system stores the invoice in the database',
      '',
    ].join('\n')
  );
  const passive = quality(
    [
      '# S',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The invoice is stored in the database',
      '',
    ].join('\n')
  );
  assert.equal(
    active.criteria[0].score,
    passive.criteria[0].score,
    `active=${active.criteria[0].score} passive=${passive.criteria[0].score}`
  );
});

test('a passive requirement is not reported as having no outcome', () => {
  const r = quality(
    [
      '# S',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The rate limit state is stored in Redis with a 60 second TTL',
      '',
    ].join('\n')
  );
  const c = r.criteria[0];
  assert.ok(!failures(c).has('verifiable.criteria'), 'passive voice was reported as stating no outcome');
});

test('a passive requirement is not reported as having no modality', () => {
  const r = quality(
    [
      '# S',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The invoice is stored in the database',
      '',
    ].join('\n')
  );
  const c = r.criteria[0];
  assert.ok(!failures(c).has('ambiguity.modality'), 'passive voice was reported as having no modality');
});

test('"should" is still flagged in the passive voice', () => {
  const r = quality(
    [
      '# S',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The invoice should be stored in the database',
      '',
    ].join('\n')
  );
  assert.ok(failures(r.criteria[0]).has('ambiguity.modality'));
});

test('a passive failure path is recognised', () => {
  const r = quality(
    [
      '# S',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The request is rejected when the token is invalid',
      '',
    ].join('\n')
  );
  assert.ok(!failures(r.criteria[0]).has('verifiable.negativeCase'));
});

test('a requirement that only names a thing is still reported as stating no outcome', () => {
  const r = quality(
    [
      '# S',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: Export',
      '',
    ].join('\n')
  );
  assert.ok(failures(r.criteria[0]).has('verifiable.criteria'));
});

test('a criterion with no modal at all is not flagged as having no modality', () => {
  const r = quality(
    [
      '# S',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The system stores the invoice in the database',
      '',
    ].join('\n')
  );
  assert.ok(!failures(r.criteria[0]).has('ambiguity.modality'));
});

// ---------------------------------------------------------------------------
// Parsing — a criterion that wraps onto the next line keeps its whole text
// ---------------------------------------------------------------------------

test('a criterion that wraps onto the next line keeps the continuation', async () => {
  const { parseSpec } = await import('../src/index.js');
  const spec = [
    '# Spec',
    '',
    '## Acceptance Criteria',
    '',
    '- [ ] AC-1: The admin must export invoices as CSV; the response returns a file',
    '      whose first line is the header row.',
    '',
  ].join('\n');
  const parsed = parseSpec(spec, { file: 'SPEC.md' });
  assert.equal(parsed.criteria.length, 1);
  assert.match(parsed.criteria[0].text, /header row/);
});

test('a wrapped criterion still points at its bullet line', async () => {
  const { parseSpec } = await import('../src/index.js');
  const spec = [
    '# Spec',
    '',
    '## Acceptance Criteria',
    '',
    '- [ ] AC-1: The admin must export invoices as CSV; the response returns a file',
    '      whose first line is the header row.',
    '',
    '- [ ] AC-2: A second criterion on its own line.',
    '',
  ].join('\n');
  const parsed = parseSpec(spec, { file: 'SPEC.md' });
  assert.equal(parsed.criteria.length, 2);
  assert.equal(parsed.criteria[0].line, 5);
  assert.equal(parsed.criteria[1].line, 8);
});

test('a continuation line is not parsed as its own criterion', async () => {
  const { parseSpec } = await import('../src/index.js');
  const spec = [
    '# Spec',
    '',
    '## Acceptance Criteria',
    '',
    '- [ ] AC-1: The admin must export invoices as CSV; the response returns a file',
    '      whose first line is the header row.',
    '',
  ].join('\n');
  const parsed = parseSpec(spec, { file: 'SPEC.md' });
  assert.equal(parsed.criteria.length, 1);
});

test('the quality engine sees the whole wrapped criterion', () => {
  const r = quality(
    [
      '# Spec',
      '',
      '## Acceptance Criteria',
      '',
      '- [ ] AC-1: The admin must export invoices as CSV; the response returns a file',
      '      whose first line is the header row.',
      '',
    ].join('\n')
  );
  const c = r.criteria[0];
  assert.match(c.text, /header row/);
  // The outcome clause is present, so the "no stated outcome" check passes.
  assert.ok(!failures(c).has('verifiable.criteria'));
});

// ---------------------------------------------------------------------------
// The coverage mode still works
// ---------------------------------------------------------------------------

test('coverage mode is unaffected by the quality engine', async () => {
  const { runSpecgate } = await import('../src/index.js');
  const root = repo('# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: The admin must export invoices as PDF\n');
  try {
    const r = runSpecgate({ root, specFiles: ['SPEC.md'] });
    assert.ok(r.summary);
    assert.equal(r.summary.total, 1);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('coverage and quality modes agree on the criterion set', async () => {
  const { runSpecgate } = await import('../src/index.js');
  const spec = '# Spec\n\n## Acceptance Criteria\n\n- [ ] AC-1: One\n- [ ] AC-2: Two\n- [ ] AC-3: Three\n';
  const root = repo(spec);
  try {
    const cov = runSpecgate({ root, specFiles: ['SPEC.md'] });
    const qua = runQuality({ root, specFiles: ['SPEC.md'] });
    assert.equal(cov.criteria.length, qua.criteria.length);
    assert.deepEqual(
      cov.criteria.map((c) => c.id).sort(),
      qua.criteria.map((c) => c.id).sort()
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
