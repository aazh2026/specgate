import { test } from 'node:test';
import assert from 'node:assert/strict';

import { indexFiles, keyTerms, matchCriterion, singular } from '../src/matcher.js';

// The matching rules that decide whether a file is evidence at all. They are
// separated from test/matcher.test.js because they share one idea: a match
// has to be earned, not assumed.

const PDF_CRITERION = {
  id: 'AC-1',
  normalisedId: 'ac-1',
  text: 'User can export invoices as PDF',
  slug: 'export-invoices-pdf',
};

const CSV_SOURCE =
  'export function exportInvoicesAsCsv(rows) { return rows.map(r => r.id).join(","); }';
const PDF_SOURCE =
  'export function exportInvoicesAsPdf(rows) { return rows.map(r => r.id).join(","); }';

test('a file that produces another output format is not evidence', () => {
  const files = indexFiles([
    { path: 'src/export.js', isTest: false, content: CSV_SOURCE },
  ]);
  const m = matchCriterion(PDF_CRITERION, files);
  assert.equal(m.status, 'uncovered');
  assert.equal(m.evidence, null);
});

test('a file that produces the required format is still evidence', () => {
  const files = indexFiles([
    { path: 'src/export.js', isTest: false, content: PDF_SOURCE },
  ]);
  const m = matchCriterion(PDF_CRITERION, files);
  assert.equal(m.status, 'untested');
  assert.equal(m.evidence.file, 'src/export.js');
});

test('a criterion that accepts two formats is not blocked by either', () => {
  const files = indexFiles([
    { path: 'src/export.js', isTest: false, content: CSV_SOURCE },
  ]);
  const m = matchCriterion(
    { ...PDF_CRITERION, text: 'User can export invoices as CSV or PDF' },
    files
  );
  assert.equal(m.status, 'untested');
});

test('a criterion that names no format is not blocked by one', () => {
  const files = indexFiles([
    { path: 'src/export.js', isTest: false, content: CSV_SOURCE },
  ]);
  const m = matchCriterion(
    { ...PDF_CRITERION, text: 'The export writes invoice rows' },
    files
  );
  assert.equal(m.status, 'untested');
  assert.equal(m.evidence.file, 'src/export.js');
});

test('an explicit tag is still trusted when the file names another format', () => {
  // The tagged tier is a promise by the developer that this file implements
  // the criterion. The format rule is about what a *lexical* match can be
  // taken to mean, and it does not get to overrule that promise.
  const files = indexFiles([
    { path: 'src/export.js', isTest: false, content: `// AC-1\n${CSV_SOURCE}` },
  ]);
  const m = matchCriterion(PDF_CRITERION, files);
  assert.equal(m.status, 'covered');
  assert.equal(m.tier, 'tagged');
});

test('prose matches the singular the code uses', () => {
  const files = indexFiles([
    {
      path: 'src/invoice-service.js',
      isTest: false,
      content: 'export function listInvoices(rows) { return rows; }',
    },
  ]);
  const m = matchCriterion(
    { ...PDF_CRITERION, text: 'The service lists invoices' },
    files
  );
  assert.equal(m.status, 'untested');
});

test('singular folds plurals without mangling other words', () => {
  assert.equal(singular('invoices'), 'invoice');
  assert.equal(singular('lists'), 'list');
  assert.equal(singular('policies'), 'policy');
  assert.equal(singular('boxes'), 'box');
  assert.equal(singular('cases'), 'case');
  assert.equal(singular('status'), 'status');
  assert.equal(singular('business'), 'business');
  assert.equal(singular('analysis'), 'analysis');
  assert.equal(singular('address'), 'address');
  assert.equal(singular('csv'), 'csv');
});

test('a phrase with one distinctive word keeps the weak words in the denominator', () => {
  // One word out of one matches every file that happens to contain it, so a
  // phrase like this keeps its weak words and has to earn them too.
  const terms = keyTerms('the user requests an export');
  assert.deepEqual([...terms].sort(), ['export', 'request']);
});

test('evidence comes from the project the spec belongs to', () => {
  const files = indexFiles([
    {
      path: 'apps/api/routes.js',
      isTest: false,
      content:
        'export function webInvoiceRoutes(app) { app.get("/invoices", (q) => listInvoices(q.currency)); }',
    },
    {
      path: 'apps/web/src/list.js',
      isTest: false,
      content: 'export function renderInvoiceList(rows) { return rows; }',
    },
  ]);
  const m = matchCriterion(
    {
      id: 'AC-1',
      normalisedId: 'ac-1',
      file: 'apps/web/SPEC.md',
      text: 'The web app lists invoices with a currency filter',
      slug: 'web-app-lists-invoices',
    },
    files
  );
  assert.equal(m.status, 'untested');
  assert.equal(m.evidence.file, 'apps/web/src/list.js');
});

test('a spec whose project holds no code falls back to the whole repository', () => {
  const files = indexFiles([
    { path: 'src/export.js', isTest: false, content: PDF_SOURCE },
  ]);
  const m = matchCriterion({ ...PDF_CRITERION, file: 'docs/SPEC.md' }, files);
  assert.equal(m.status, 'untested');
  assert.equal(m.evidence.file, 'src/export.js');
});

test('a spec at the repository root sees the whole repository', () => {
  const files = indexFiles([
    { path: 'src/export.js', isTest: false, content: PDF_SOURCE },
  ]);
  const m = matchCriterion({ ...PDF_CRITERION, file: 'SPEC.md' }, files);
  assert.equal(m.status, 'untested');
  assert.equal(m.evidence.file, 'src/export.js');
});
