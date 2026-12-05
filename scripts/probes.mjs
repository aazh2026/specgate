/**
 * Reproduce the eight matching-layer probes from FINDINGS.md.
 *
 * Each probe builds a throwaway repository, runs specgate against it and
 * prints what specgate said next to what it should have said. The point is
 * not a test suite (that lives in test/probes.test.js) but a readable
 * before/after table you can paste into a release note.
 *
 *   node scripts/probes.mjs
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { runSpecgate } from '../src/index.js';

function repo(files, tmpBase) {
  const root = fs.mkdtempSync(path.join(tmpBase || os.tmpdir(), 'specgate-probe-'));
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(root, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return root;
}

/**
 * Run specgate on a synthetic repo and return the first criterion.
 *
 * The fixture repo is disposable, so it is removed again. Leaving it behind
 * leaked one directory per probe on every run: 473 of them, 356 MB, in TMPDIR.
 */
function run(files, specFile = 'SPEC.md', tmpBase) {
  const root = repo(files, tmpBase);
  // AC-2: a probe never leaves its temporary repository behind
  try {
    const report = runSpecgate({ root, specFiles: [specFile] });
    const c = report.criteria[0];
    return {
      status: c ? c.status : 'none',
      score: report.summary.score,
      evidence: c && c.evidence ? c.evidence.file : null,
    };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const CSV_IMPL =
  'export function exportInvoicesAsCsv(rows) { return rows.map(r => r.id).join(","); }';

const probes = [
  {
    n: 1,
    name: 'CSV implementation, spec says PDF',
    expect: 'uncovered',
    files: {
      'SPEC.md': '## Acceptance Criteria\n- [ ] AC-1: User can export invoices as PDF\n',
      'src/export.js': CSV_IMPL,
    },
  },
  {
    n: 2,
    name: 'CSV implementation, spec says XLSX',
    expect: 'uncovered',
    files: {
      'SPEC.md': '## Acceptance Criteria\n- [ ] AC-1: User can export invoices as XLSX\n',
      'src/export.js': CSV_IMPL,
    },
  },
  {
    n: 3,
    name: 'No currency filter, spec demands one',
    expect: 'uncovered',
    files: {
      'SPEC.md': '## Acceptance Criteria\n- [ ] AC-1: The invoice list supports a currency filter\n',
      'src/invoices.js': 'export function listInvoices(rows) { return rows; }',
    },
  },
  {
    n: 4,
    name: 'Tag collision: AC-1 cited in a changelog comment',
    expect: 'not covered',
    files: {
      'SPEC.md': '## Acceptance Criteria\n- [ ] AC-1: User can export invoices as PDF\n',
      // The tag is a real comment marker, but it *cites* the criterion
      // instead of implementing it. This is the collision that made
      // specgate report 100% for an unimplemented requirement.
      'src/changelog.js':
        '// CHANGELOG\n// AC-1 fixed in v2\nexport const changelog = [];\n',
    },
  },
  {
    n: 5,
    name: 'Chinese criterion',
    expect: 'inferred',
    files: {
      'SPEC.md': '## 验收标准\n- [ ] AC-1: 用户可以将发票导出为CSV\n',
      'src/export.js': CSV_IMPL,
    },
  },
  {
    n: 6,
    name: 'Synonym: spec says billing, code says invoice',
    expect: 'inferred',
    files: {
      'SPEC.md': '## Acceptance Criteria\n- [ ] AC-1: User can export billing records to CSV\n',
      'src/export.js': CSV_IMPL,
    },
  },
  {
    n: 7,
    name: 'Monorepo: web requirement, api evidence',
    expect: 'evidence inside apps/web',
    files: {
      'apps/web/SPEC.md':
        '## Acceptance Criteria\n- [ ] AC-1: The web app lists invoices with a currency filter\n',
      'apps/api/routes.js':
        'export function webInvoiceRoutes(app) { app.get("/invoices", (q) => listInvoices(q.currency)); }\nexport function listInvoices(rows) { return rows; }\n',
      'apps/web/src/list.js':
        'export function renderInvoiceList(rows) { return rows; }\n',
    },
    specFile: 'apps/web/SPEC.md',
  },
  {
    n: 8,
    name: 'Wording length must not change the verdict',
    expect: 'stable verdict',
    files: {
      'SPEC.md': '## Acceptance Criteria\n- [ ] AC-1: User can export invoices as PDF\n',
      'src/export.js': CSV_IMPL,
    },
    variants: [
      'User can export invoices as PDF',
      'User can export invoices as PDF with a filter',
      'User can export invoices as PDF with a filter and a header row',
      'User can export invoices as PDF with a filter and a header row and a timestamp',
    ],
  },
];

let red = 0;
const rows = [];

for (const p of probes) {
  let actual;
  if (p.variants) {
    actual = p.variants.map((text) => {
      const files = { ...p.files };
      files['SPEC.md'] = '## Acceptance Criteria\n- [ ] AC-1: ' + text + '\n';
      return run(files).status;
    });
  } else {
    actual = run(p.files, p.specFile);
  }
  const verdict =
    p.n === 4
      ? actual.status !== 'covered'
        ? 'pass'
        : 'FAIL'
      : p.n === 7
        ? actual.evidence && actual.evidence.startsWith('apps/web/')
          ? 'pass'
          : 'FAIL'
        : p.n === 8
          ? new Set(actual).size === 1
            ? 'pass'
            : 'FAIL'
          : actual.status === p.expect
            ? 'pass'
            : 'FAIL';
  if (verdict === 'FAIL') red += 1;
  rows.push({
    probe: p.n,
    name: p.name,
    expect: p.expect,
    actual:
      typeof actual === 'string'
        ? actual
        : Array.isArray(actual)
          ? actual.join('/')
          : actual.status,
    evidence: typeof actual === 'string' || Array.isArray(actual) ? '-' : actual.evidence || '-',
    verdict,
  });
}

for (const r of rows) {
  console.log(
    String(r.probe).padEnd(3) +
      r.verdict.padEnd(7) +
      r.name.padEnd(46) +
      'expect=' + String(r.expect).padEnd(22) +
      'actual=' + String(r.actual).padEnd(30) +
      'ev=' + r.evidence
  );
}
console.log('\n' + (red === 0 ? 'all probes pass' : red + ' probe(s) still failing'));
