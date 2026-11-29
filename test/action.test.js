/**
 * Tests for action.yml — the GitHub Action definition.
 *
 * The action is the main distribution channel: it is how most people will
 * ever run this tool. It had no tests at all, which is why it drifted out of
 * sync with the CLI (it knew nothing about quality mode even after the CLI
 * gained it).
 *
 * These tests parse the YAML with a small purpose-built reader rather than
 * pulling in a dependency. The action file is simple enough that a real YAML
 * parser would be overkill, and a zero-dependency package should not grow a
 * dependency to test itself.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, '..');
const actionPath = path.join(repoRoot, 'action.yml');
const action = fs.readFileSync(actionPath, 'utf8');

/** The input names declared under `inputs:`. */
function declaredInputs() {
  const names = [];
  const inInputs = action.slice(action.indexOf('\ninputs:'));
  const outputsIdx = inInputs.indexOf('\noutputs:');
  const block = outputsIdx === -1 ? inInputs : inInputs.slice(0, outputsIdx);
  for (const m of block.matchAll(/^  ([a-z][a-z0-9-]*):$/gm)) {
    names.push(m[1]);
  }
  return names;
}

/** The output names declared under `outputs:`. */
function declaredOutputs() {
  const names = [];
  const inOutputs = action.slice(action.indexOf('\noutputs:'));
  const runsIdx = inOutputs.indexOf('\nruns:');
  const block = runsIdx === -1 ? inOutputs : inOutputs.slice(0, runsIdx);
  for (const m of block.matchAll(/^  ([a-z][a-z0-9-]*):$/gm)) {
    names.push(m[1]);
  }
  return names;
}

test('action.yml exists and declares the expected metadata', () => {
  assert.match(action, /^name:/m);
  assert.match(action, /^description:/m);
  assert.match(action, /^runs:/m);
  assert.match(action, /using: 'composite'/);
});

test('the action declares a mode input', () => {
  const inputs = declaredInputs();
  assert.ok(inputs.includes('mode'), `mode input missing; inputs are ${inputs.join(', ')}`);
});

test('the mode input offers coverage and quality', () => {
  const block = action.slice(action.indexOf('  mode:'), action.indexOf('  min:'));
  assert.match(block, /coverage/);
  assert.match(block, /quality/);
});

test('the action declares a fail-error input for quality mode', () => {
  const inputs = declaredInputs();
  assert.ok(inputs.includes('fail-error'), `fail-error missing; inputs are ${inputs.join(', ')}`);
});

test('the action declares an errors output', () => {
  const outputs = declaredOutputs();
  assert.ok(outputs.includes('errors'), `errors output missing; outputs are ${outputs.join(', ')}`);
});

test('the action passes --mode through to the CLI', () => {
  assert.match(action, /ARGS=\(--mode "\$\{MODE\}"\)/);
});

test('the action passes --fail-error through to the CLI', () => {
  assert.match(action, /--fail-error/);
});

test('the action rejects an unknown mode', () => {
  assert.match(action, /unknown mode/);
});

test('every action input is actually wired into the CLI arguments', () => {
  const wired = {
    mode: /--mode "\$\{MODE\}"/,
    spec: /--spec "\$\{SPEC\}"/,
    min: /--min "\$\{MIN\}"/,
    'fail-uncovered': /--fail-uncovered/,
    'fail-untested': /--fail-untested/,
    'fail-error': /--fail-error/,
    sarif: /--sarif-out "\$\{SARIF_OUT\}"/,
  };
  for (const [name, pattern] of Object.entries(wired)) {
    assert.ok(pattern.test(action), `input "${name}" is declared but never passed to the CLI`);
  }
});

test('the action reads the score from the JSON report the same way the CLI writes it', () => {
  // The CLI writes `score` at the top level and the rest under `summary`.
  // The action must read them from those places, not invent its own shape.
  assert.match(action, /r\.score/);
  assert.match(action, /r\.summary/);
});

test('the action handles both report shapes', () => {
  // `uncovered` only exists in coverage mode and `defects.error` only in
  // quality mode, so both need a fallback.
  assert.match(action, /r\.summary\?\.uncovered \?\? 0/);
  assert.match(action, /r\.summary\?\.defects\?\.error \?\? 0/);
});

// ---------------------------------------------------------------------------
// The self-test's pin on the published action
// ---------------------------------------------------------------------------

/**
 * Compare two `major.minor.patch` versions. Returns a negative number when
 * `a` is older than `b`.
 */
function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

test('the self-test pins a published action version, never a future one', () => {
  const selfTest = fs.readFileSync(
    path.join(repoRoot, '.github', 'workflows', 'self-test.yml'),
    'utf8'
  );
  const pins = [...selfTest.matchAll(/uses:\s*aazh2026\/specgate@v(\d+\.\d+\.\d+)/g)].map(
    (m) => m[1]
  );
  assert.ok(pins.length > 0, 'the self-test does not pin the action at all');

  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  for (const pin of pins) {
    // A pin ahead of the package version points at a tag that has not been
    // created yet, and the job fails with "unable to find version" before
    // anyone notices. That happened when v0.1.8 was pinned during its own
    // release.
    assert.ok(
      compareVersions(pin, pkg.version) <= 0,
      `the self-test pins v${pin} but package.json is ${pkg.version}: ` +
        'a pin newer than the released version cannot resolve'
    );
  }
});

test('the self-test covers both modes', () => {
  const selfTest = fs.readFileSync(
    path.join(repoRoot, '.github', 'workflows', 'self-test.yml'),
    'utf8'
  );
  assert.match(selfTest, /mode:\s*quality/, 'no job exercises quality mode');
  assert.match(selfTest, /examples\/quality-spec/, 'quality mode is not run against the example');
});

test('the publish workflow verifies the package is installable', () => {
  const publish = fs.readFileSync(
    path.join(repoRoot, '.github', 'workflows', 'publish.yml'),
    'utf8'
  );
  // `npm publish` exits 0 before the tarball is served, so the workflow has
  // to check the registry itself.
  assert.match(publish, /registry\.npmjs\.org\/specgate-cli/, 'no registry check after publish');
  assert.match(publish, /tarball/, 'the check must look at the tarball, not just the version metadata');
});
