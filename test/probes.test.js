import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.join(here, '..', 'scripts', 'probes.mjs');

// AC-2: a probe never leaves its temporary repository behind
test('the probe script leaves no temporary repositories behind', () => {
  // Every probe builds a throwaway repository. When those were not removed
  // again, each run left one directory in TMPDIR: 473 of them, 356 MB, after
  // a few dozen runs.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'specgate-probe-test-'));
  try {
    execFileSync(process.execPath, [script], {
      encoding: 'utf8',
      env: { ...process.env, TMPDIR: tmp },
    });
    const leftovers = fs.readdirSync(tmp).filter((n) => n.startsWith('specgate-probe-'));
    assert.deepEqual(
      leftovers,
      [],
      `the probe script leaked ${leftovers.length} temporary repositories: ${leftovers.join(', ')}`
    );
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
