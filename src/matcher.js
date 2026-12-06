/**
 * Deterministic evidence matching.
 *
 * The whole point of specgate is that the result is reproducible: same repo,
 * same spec, same coverage. No model calls, no fuzzy guesses.
 *
 * Evidence tiers, strongest first:
 *   tagged   an explicit `# AC-1` style marker in the file
 *   named    the criterion's distinctive words appear in a test name
 *   text     the words appear in a source file body
 *
 * A criterion with no evidence is `uncovered`. A criterion with evidence in a
 * test file but no tagged marker is `untested` — implemented, but nothing
 * guarantees it keeps working.
 */

import { tokenize, normaliseId } from './spec/parse.js';
import { specScope, scopeContains } from './scope.js';

/**
 * Explicit criterion markers we accept in source code:
 *   # AC-1        (shell, python comment, yaml)
 *   // AC-1       (js, ts, go, rust)
 *   slash-star AC-1 slash-star  (block comment)
 *   * AC-1        (doc comment continuation)
 *   @AC-1         (annotation, decorator)
 *   [AC-1]        (plain bracket)
 *
 * Tags are only ever compared against criterion ids that actually exist in
 * the spec, so an incidental "S3" in a comment is harmless.
 */
const TAGGED_RE = new RegExp(
  '(?:^|\\s)(?:#|//|/\\*|\\*|@)\\s*([A-Za-z]{1,6}[-_ ]?\\d+(?:[._]\\d+)*)\\b',
  'g'
);
const BRACKETED_RE = new RegExp('\\[([A-Za-z]{1,6}[-_ ]?\\d+(?:[._]\\d+)*)\\]', 'g');

/** Pull explicit criterion markers out of a line of code or prose. */
export function extractTags(text) {
  const out = new Set();
  const source = String(text);
  let m;
  TAGGED_RE.lastIndex = 0;
  while ((m = TAGGED_RE.exec(source)) !== null) {
    out.add(normaliseId(m[1]));
  }
  BRACKETED_RE.lastIndex = 0;
  while ((m = BRACKETED_RE.exec(source)) !== null) {
    out.add(normaliseId(m[1]));
  }
  return out;
}

/**
 * Words that carry no discriminating power when matching a criterion to a
 * test name. Everything else in the criterion must appear in the test.
 */
const WEAK_TOKENS = new Set([
  'system', 'user', 'users', 'page', 'screen', 'button', 'form', 'field',
  'data', 'value', 'result', 'results', 'api', 'endpoint', 'request',
  'response', 'feature', 'features', 'allow', 'allows', 'support', 'supports',
  'display', 'show', 'shows', 'shown', 'return', 'returns', 'able', 'correctly',
  'properly', 'proper', 'appropriate', 'expected', 'way', 'ways', 'option',
  'settings', 'setting', 'settings page', 'dashboard', 'home', 'main',
]);

/**
 * Fold a token to its singular form.
 *
 * A spec says "invoices" where the code says `invoice`, and a requirement
 * about "the invoice list" is about `listInvoices`. Matching the two
 * exactly means a requirement written in prose never matches the code it
 * describes — and a mismatch here is a false *negative*, which is the kind
 * of mistake a coverage tool cannot afford: it tells the reader that
 * something is unimplemented when it is not.
 *
 * The rules are deliberately conservative. Only endings English actually uses
 * for plurals are touched, and words ending in `-ss`, `-us` or `-is` are
 * left alone, so `status`, `business`, `analysis` and `address` survive.
 *
 * @param {string} token
 * @returns {string}
 */
export function singular(token) {
  const t = String(token);
  if (t.length < 4) return t;
  if (t.endsWith('ss') || t.endsWith('us') || t.endsWith('is')) return t;
  if (t.endsWith('ies') && t.length > 4) return `${t.slice(0, -3)}y`;
  if (/(ches|shes|xes|zes)$/.test(t)) return t.slice(0, -2);
  if (t.endsWith('s')) return t.slice(0, -1);
  return t;
}

/**
 * Tokens folded to their singular form, so both sides of a match agree.
 *
 * @param {Iterable<string>} tokens
 * @returns {string[]}
 */
function normaliseTokens(tokens) {
  return [...new Set([...tokens].map(singular))];
}

/**
 * Distinctive tokens of a criterion: content words, longest first.
 *
 * Weak words are dropped because they cannot tell two files apart. But when
 * dropping them leaves a phrase with a single word, the ratio test stops
 * discriminating: one word out of one is a match for every file that happens
 * to contain it. "the user requests an export" is one such phrase, and it
 * matched a CSV test file because both mention "export" — the scenario was
 * about a failing storage backend, not about exporting.
 *
 * So a phrase that has fewer than two distinctive words keeps its weak words
 * in the denominator and has to earn them as well. That can only make a
 * match stricter, never looser: the words a match used to be allowed to skip
 * are now words it has to hit.
 */
export function keyTerms(text, limit = 6) {
  const tokens = normaliseTokens(tokenize(text));
  const distinctive = tokens.filter((t) => !WEAK_TOKENS.has(t));
  const usable = distinctive.length >= 2 ? distinctive : tokens;
  const sorted = usable.sort((a, b) => b.length - a.length);
  return sorted.slice(0, limit);
}

/** Fraction of a criterion's key terms present in a haystack. */
export function termCoverage(terms, haystackTokens) {
  if (!terms.length) return 0;
  let hits = 0;
  for (const t of terms) {
    if (haystackTokens.has(t)) hits += 1;
  }
  return hits / terms.length;
}

/**
 * Output formats that are mutually exclusive.
 *
 * A criterion that names one of these is asking for that format and nothing
 * else. A file that mentions a *different* one, and never the asserted one, is
 * evidence about something else: the exporter writes CSV, the requirement
 * asks for PDF. Counting that file as evidence is the most damaging mistake
 * this tool can make, because it turns "not implemented" into "covered" and
 * the score is then quietly wrong.
 *
 * The list is deliberately narrow. `json`, `html` and `xml` turn up in
 * ordinary source all the time (`JSON.stringify`, an HTML template), so
 * treating them as exclusive would throw away perfectly good evidence. Only
 * formats that show up as an *output target* are listed.
 */
const FORMAT_TERMS = new Set([
  'csv', 'tsv', 'xlsx', 'xls', 'ods', 'parquet',
  'pdf', 'docx', 'odt', 'rtf', 'pptx',
]);

/**
 * The output format a criterion demands.
 *
 * Zero formats: nothing to protect. More than one: the criterion accepts
 * either ("export as CSV or PDF"), so no file can contradict it and no
 * conflict is reported. Exactly one: this is the format the requirement is
 * about.
 *
 * @param {string[]} searchTexts the criterion's searchable phrasings
 * @returns {Set<string>|null}
 */
export function assertedFormats(searchTexts) {
  const found = new Set();
  for (const text of searchTexts) {
    for (const token of normaliseTokens(tokenize(text))) {
      if (FORMAT_TERMS.has(token)) found.add(token);
    }
  }
  return found.size === 1 ? found : null;
}

/**
 * Does this file contradict the format the criterion asks for?
 *
 * The file contradicts it when it names a different format and never names
 * the asserted one. A file that names both implements both, and a file that
 * names no format at all simply does not talk about the subject.
 *
 * @param {Set<string>|null} asserted the format the criterion demands
 * @param {Set<string>} fileTokens the tokens of the file
 * @returns {boolean}
 */
function formatConflict(asserted, fileTokens) {
  if (!asserted) return false;
  const wanted = [...asserted][0];
  if (fileTokens.has(wanted)) return false;
  for (const token of fileTokens) {
    if (FORMAT_TERMS.has(token)) return true;
  }
  return false;
}

/**
 * @typedef {object} EvidenceFile
 * @property {string} path
 * @property {boolean} isTest
 * @property {string} content
 * @property {string[]} lines
 */

/**
 * Match one criterion against the indexed files.
 * @returns {{status: string, tier: string|null, evidence: object|null}}
 */
export function matchCriterion(criterion, files) {
  const id = criterion.normalisedId;
  // A Gherkin scenario is matched on its title *or* on any single step: the
  // step definition in the code is usually phrased like the step, not like the title.
  // Matching the whole scenario text at once would demand every step in one
  // file, which is almost never true.
  const searchTexts = criterion.searchTexts && criterion.searchTexts.length
    ? criterion.searchTexts
    : [criterion.text];
  const termSets = searchTexts.map((t) => keyTerms(t));
  const formats = assertedFormats(searchTexts);

  // Evidence for a requirement should live in the same project as the spec
  // that states it. In a monorepo, `apps/web/SPEC.md` and `apps/api` are two
  // different projects with two different `AC-1`s — the tool already treats
  // them as different requirements when it counts them, so letting the code
  // of one stand in for the requirement of the other would contradict that.
  const scope = specScope(criterion.file || '');
  const scoped = scope === '.'
    ? files
    : files.filter((f) => scopeContains(scope, f.path));
  // A project that holds no code at all (`docs/SPEC.md` next to `src/`) has
  // nothing to prefer, so the whole repository counts.
  const primary = scoped.length ? scoped : files;

  // The name of the project is part of what the requirement is about: a
  // criterion that says "the web app" is talking about `apps/web`, and the
  // files in there are the ones it can be talking about. Only files inside
  // the project get these words, so the project name cannot vouch for code
  // somewhere else.
  const scopeTokens = scoped.length && scope !== '.'
    ? normaliseTokens(tokenize(scope.split('/').join(' ')))
    : [];

  let best = findBest({ id, searchTexts, termSets, formats }, primary, scopeTokens);

  // The project's own code may not be where the implementation lives: a
  // requirement in `apps/web` is often implemented in a shared package. When
  // the project itself says nothing, the rest of the repository gets a say —
  // but only then, so a neighbouring project's code never outranks the
  // project's own evidence.
  if (!best && primary !== files) {
    best = findBest({ id, searchTexts, termSets, formats }, files, null);
  }

  if (!best) return { status: 'uncovered', tier: null, evidence: null };
  if (best.tier === 'text') return { status: 'untested', tier: 'text', evidence: best };
  if (best.tier === 'named') return { status: 'inferred', tier: 'named', evidence: best };
  return { status: 'covered', tier: 'tagged', evidence: best };
}

/**
 * The best evidence for one criterion among a set of files.
 *
 * @param {{id: string, searchTexts: string[], termSets: string[][], formats: Set<string>|null}} criterion
 * @param {object[]} files indexed files
 * @param {string[]|null} extraTokens words that describe where these files
 *   live — the project's own name — added to the searchable text
 * @returns {object|null}
 */
function findBest(criterion, files, extraTokens) {
  const { id, searchTexts, termSets, formats } = criterion;
  let best = null;

  for (const file of files) {
    // The searchable text of a file is its content plus, when the project uses
    // path aliases, its own path. A criterion that talks about "the audit
    // writer" should be able to find `src/lib/audit-writer.ts` even when the
    // file body never says so.
    const pathText = file.searchPath ? `${file.searchPath} ${(file.aliasTargets || []).join(' ')}` : '';
    const fileTokens = new Set(normaliseTokens(tokenize(`${file.content} ${pathText}`)));
    if (extraTokens) for (const token of extraTokens) fileTokens.add(token);

    // Tier 1: explicit tag anywhere in the file. The tag is the developer's
    // own statement that this file implements the criterion, so it is taken
    // at face value — the format rule below deliberately does not
    // second-guess it.
    if (file.tags && file.tags.has(id)) {
      const score = 1;
      if (!best || score > best.score) {
        best = { tier: 'tagged', score, file: file.path, isTest: file.isTest, line: file.tagLines.get(id) };
      }
      continue;
    }

    // A file that implements a different output format is not evidence for a
    // requirement about this one. This is a contradiction rather than a weak
    // match: the exporter writes CSV, the requirement asks for PDF. Letting
    // the shared words ("export", "invoices") carry the day would report a
    // requirement as implemented when it is not.
    if (formatConflict(formats, fileTokens)) continue;

    // Tier 2/3: lexical coverage. The best-matching phrase wins, so one
    // matching step is enough evidence for the whole scenario.
    let cov = 0;
    for (const terms of termSets) {
      const c = termCoverage(terms, fileTokens);
      if (c > cov) cov = c;
    }

    // The module-name signal. When a file is reached through a tsconfig path
    // alias, its name is what the criterion is most likely talking about:
    // "the audit writer" means `audit-writer.ts`. This is a containment test,
    // not a ratio — the criterion names the whole module, even when the rest
    // of the sentence is about something else. Using a ratio here would need
    // a lower threshold, and a lower threshold would weaken every ordinary
    // match in every project.
    let moduleMatch = false;
    if (file.moduleName) {
      const moduleTokens = normaliseTokens(tokenize(file.moduleName));
      if (moduleTokens.length) {
        for (const text of searchTexts) {
          const criterionTokens = new Set(normaliseTokens(tokenize(text)));
          if (moduleTokens.every((t) => criterionTokens.has(t))) {
            moduleMatch = true;
            break;
          }
        }
      }
    }

    if (!moduleMatch && cov < 0.6) continue;

    const tier = file.isTest ? 'named' : 'text';
    const score = (moduleMatch ? 0.6 : cov) + (file.isTest ? 0.5 : 0);
    if (!best || score > best.score) {
      best = { tier, score, file: file.path, isTest: file.isTest, coverage: cov };
    }
  }

  return best;
}

/** Index files once, then reuse across criteria. */
export function indexFiles(fileEntries) {
  return fileEntries.map((f) => {
    const tags = new Set();
    const tagLines = new Map();
    const lines = f.content.split(/\r?\n/);
    lines.forEach((line, idx) => {
      for (const tag of extractTags(line)) {
        tags.add(tag);
        if (!tagLines.has(tag)) tagLines.set(tag, idx + 1);
      }
    });
    return { ...f, lines, tags, tagLines };
  });
}
