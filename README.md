# specgate

**Requirement coverage for your codebase — and a quality score for your spec.**

[![CI](https://github.com/aazh2026/specgate/actions/workflows/ci.yml/badge.svg)](https://github.com/aazh2026/specgate/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node >= 20](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org)

Your tests pass. Your lint passes. But does the code actually do what the spec says?

`specgate` reads your acceptance criteria, finds the evidence for each one in your
codebase, and tells you which requirements are unproven. It is deterministic —
no LLM calls at runtime, no API key, no network. Same repo, same spec, same
score. Every time.

![specgate demo](assets/demo.gif)

```bash
npx --yes --package=https://github.com/aazh2026/specgate/releases/download/v0.2.0/specgate-0.2.0.tgz specgate
```

```
  Requirement coverage: 80%  (5 criteria)

  ✔ covered    4
  ~ inferred   0
  ! untested   0
  ✗ uncovered  1

  Criterion                                    Status     Evidence
  ------------------------------------------------------------------------------
  AC-1         covered    #test/export.test.js:12
               User can export invoices as CSV
  AC-2         covered    #test/export.test.js:21
               Export respects the date range filter
  AC-5         uncovered  —
               Admin can schedule a recurring monthly export

  Gaps:
    AC-5  Admin can schedule a recurring monthly export
```

## Why

AI coding agents write code fast. The spec is where the truth lives — and it
rots first. Three months later nobody can tell whether `AC-12` is implemented,
half-implemented, or silently broken. Test coverage tells you *which lines ran*.
It tells you nothing about *which requirements exist*.

`specgate` closes that gap:

| | test coverage | requirement coverage |
|---|---|---|
| unit of measure | line / branch | acceptance criterion |
| answers | "is this code exercised?" | "is this requirement met?" |
| misses | a whole unimplemented feature | — |

There is a second question, and with an agent on the other end it is the more
important one: **is the spec itself written well enough to act on?** An agent
cannot ask you what "the export should be fast" means. It decides, and it
does not tell you it decided. `specgate --mode quality` scores the spec
against the [EPIC framework](https://arxiv.org/abs/2610.07534) before that
happens.

| | coverage mode | quality mode |
|---|---|---|
| reads your code | yes | no |
| asks | is this requirement implemented? | is this spec written well enough to act on? |
| framework | evidence tiers | EPIC — 10 dimensions, 40 practices |
| output | one score + gaps | one score per dimension + prioritised fixes |

```
  Spec quality: 73%  (7 criteria)

  Dimension                                        Score
  ------------------------------------------------------------
  C2 Implementation-Planning Information           0% ░░░░░░░░░
  P2 Complete                                     44% ████░░░░░░
  P1 Dependency Control                           56% ██████░░░
  E3 Verifiable                                   72% ███████░░░
  E1 Unambiguous                                  77% ████████░░
  E2 Singular                                     95% █████████░
  I1 Conforming                                  100% ██████████
  I2 Consistent                                  100% ██████████
  I3 Comprehensible                              100% ██████████
  C1 Scope Discipline                            100% ██████████
```

The quality mode never reads your code, and it never reports a number for
something it could not check: the practices that need a human are listed as
such.

## Install

```bash
# from npmjs — no account, no token
npx --yes specgate-cli

# or install it
npm install --save-dev specgate-cli

# or straight from the git tag
npx --yes github:aazh2026/specgate

# or with Homebrew
brew install aazh2026/specgate/specgate

# or as a container image (no local Node needed)
docker run --rm -v "$PWD:/workspace" -w /workspace ghcr.io/aazh2026/specgate:0.2.0

# or clone and run it directly
git clone https://github.com/aazh2026/specgate
cd specgate && node bin/specgate.js
```

### As a DeepSeek Harness plugin

If you work inside [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness),
[`dsh-specgate`](https://github.com/aazh2026/dsh-specgate) exposes the same
engine to the agent as a tool, so it can check requirement coverage before it
claims a task is done:

```bash
dsh plugin --profile web add dsh-specgate
```

The plugin is deterministic and local, just like the CLI: no LLM call at
runtime, no network, no API key.

Requires Node.js 20+. No runtime dependencies.

> **On the npm package name.** The package is published as `specgate-cli`,
> not `specgate`. The unscoped `specgate` name is refused by the npm registry
> because an unrelated package named `spec-gate` already exists and npm's
> name-confusion rule blocks near-identical names. `specgate-cli` is the same
> code with the same `specgate` command; only the package name differs.

### GitHub Packages (fallback, needs a token)

The same tarball is also published to GitHub Packages as
`@aazh2026/specgate`. Be aware of one registry rule before you use it:
**`npm.pkg.github.com` requires an auth token for every read**, even though
the package is publicly visible. An anonymous install returns
`401 authentication token not provided`.

```bash
npm install @aazh2026/specgate --registry https://npm.pkg.github.com
```

with a `.npmrc` carrying a GitHub token that has the `read:packages` scope:

```
//npm.pkg.github.com/:_authToken=ghp_xxx
```

This is a fallback for people who already have a GitHub token — npmjs
(`specgate-cli`) needs no credentials at all.

## Quick start

If your project has no written spec yet, scaffold one:

```bash
npx --yes --package=https://github.com/aazh2026/specgate/releases/download/v0.2.0/specgate-0.2.0.tgz specgate init
```

That writes a starter `SPEC.md` with the acceptance criteria already structured,
plus a `.github/workflows/requirements.yml` CI gate. It detects your stack
(language, test runner, package manager) so the scaffold matches your project.

Then edit the criteria, tag your tests, and scan:

```bash
npx --yes --package=https://github.com/aazh2026/specgate/releases/download/v0.2.0/specgate-0.2.0.tgz specgate
```

## Usage

```bash
specgate                                  # auto-discover the spec, print a report
specgate --spec docs/SPEC.md              # point it at a specific spec
specgate --format json                    # machine-readable output
specgate --min 80                         # fail CI below 80% coverage
specgate --fail-uncovered                 # fail if anything is uncovered
specgate --sarif-out specgate.sarif       # upload to GitHub code scanning
specgate --mode quality                   # score the spec itself, not the code
```

| Flag | Meaning |
|---|---|
| `--spec <file>` | Spec file to read. Repeatable. |
| `--mode <mode>` | `coverage` (default) or `quality` |
| `--format <fmt>` | `text` (default), `json`, or `sarif` |
| `--min <n>` | Exit 1 if the score is below `n` |
| `--fail-uncovered` | Exit 1 if any criterion has no evidence |
| `--fail-untested` | Exit 1 if any criterion is implemented but untested |
| `--fail-error` | Exit 1 if any error-severity quality defect is found |
| `--json-out <file>` | Write the JSON report to a file |
| `--sarif-out <file>` | Write a SARIF report for GitHub code scanning |
| `--force` | With `init`: overwrite existing files |
| `--name <name>` | With `init`: project name for the spec title |
| `-v`, `--verbose` | Show every criterion, not just the gaps |

## How it works

`specgate` does four things, all locally:

**1. Parse the spec.** It finds your acceptance criteria and gives each one a
stable id. If you wrote ids, it keeps them. If you didn't, it mints `AC-1`,
`AC-2`, … in document order, so the tool still works on a plain bullet list.

```markdown
## Acceptance Criteria

- [ ] AC-1: User can export invoices as CSV
- [ ] [AC-2] Export respects the date range filter
- [ ] Export fails loudly when the storage backend is unavailable
```

It also reads **Gherkin/Cucumber `.feature` files** — a feature file is a spec
by construction, so every scenario becomes an acceptance criterion:

```gherkin
Feature: Invoice export

  @AC-1
  Scenario: Export invoices as CSV
    Given an invoice exists
    When the user requests an export
    Then a CSV file is produced
```

A scenario tagged `@AC-1` keeps the same id as the markdown criterion, so a
`SPEC.md` and a feature file can describe the same requirement without
double-counting it. Untagged scenarios get `SC-1`, `SC-2`, … in document
order. Scenarios are matched against their steps as well as their title, so a
step definition like `Given("the user requests an export")` counts as evidence
even when the scenario title says something else.

**2. Index the code.** It walks your repo for source and test files, skipping
`node_modules`, `dist`, and friends. Identifier boundaries are respected:
`resetPassword`, `export_csv`, and `HTTPResponse` are all split correctly, so a
criterion written in English prose can match code written in camelCase.

**3. Find evidence, in tiers.**

| Tier | Status | What it means |
|---|---|---|
| `tagged` | `covered` | An explicit marker — `// AC-1`, `# AC-1`, `[AC-1]` — points at the criterion. |
| `named` | `inferred` | A test name matches the criterion's distinctive words. A hint, not a guarantee. |
| `text` | `untested` | Only implementation code matched. Nothing pins the behaviour down. |
| — | `uncovered` | No evidence anywhere. |

Three rules decide whether a file may be evidence at all. All three can only
*remove* evidence, never add it — a rule that made a match easier would put
false positives into the number people make decisions with.

- **The output format has to be the one the requirement names.** "Export
  invoices as PDF" is not implemented by a function called
  `exportInvoicesAsCsv`, however many words the two share. A file that names
  another format and never names the required one is not evidence. The list
  of formats is short and on purpose (`FORMAT_TERMS` in `src/matcher.js`):
  `json`, `html` and `xml` turn up in ordinary source all the time, so
  treating them as exclusive would throw away good evidence. A criterion that
  names no format, or names two ("as CSV or PDF"), is never blocked.
- **An explicit tag is taken at face value.** The format rule does not
  overrule a developer's own `// AC-1`.
- **Evidence has to live in the same project as the spec.** In a monorepo,
  `apps/web/SPEC.md` and `apps/api` are two projects with two different
  `AC-1`s — the tool already counts them as different requirements, so the
  code of one must not stand in for the requirement of the other. A project
  that holds no code of its own (`docs/SPEC.md` next to `src/`) still sees
  the whole repository.

Words are compared in the singular, so a requirement written as "lists
invoices" matches `listInvoices`.

**4. Score.** Evidence tiers are weighted, because they are not equally
trustworthy:

```
score = 100 × (covered×1.0 + inferred×0.75 + untested×0.4 + uncovered×0.0) / total
```

`inferred` is discounted on purpose. A test named `resetPassword` might test
something else entirely. Only an explicit tag is worth full credit.

## Spec quality mode (`--mode quality`)

This mode scores the specification itself, against the EPIC framework. It does
not read your code.

```bash
specgate --mode quality
```

```
  Spec quality: 73%  (7 criteria)

  Dimension                                        Score
  ------------------------------------------------------------
  C2 Implementation-Planning Information           0% ░░░░░░░░░
  P2 Complete                                     44% ████░░░░░░
  P1 Dependency Control                           56% ██████░░░
  E3 Verifiable                                   72% ███████░░░
  E1 Unambiguous                                  77% ████████░░
  E2 Singular                                     95% █████████░
  I1 Conforming                                  100% ██████████
  I2 Consistent                                  100% ██████████
  I3 Comprehensible                              100% ██████████
  C1 Scope Discipline                            100% ██████████

  Defects: 1 error, 15 warning, 18 info

  Spec-level findings (affect the whole spec):
    · dependency.traced          Dependencies are not connected to the requirements
    ! complete.exception         No exceptional behaviour defined anywhere in the spec

  Criterion                            Score  Issue
  --------------------------------------------------------------------------------------------
  AC-6                            65%  ✗ No stated outcome. Say what is true when this is done
                                 The admin must be able to schedule a recurring monthly export

  Fix first (most frequent practice failures):
    ✗ E3.1  ×5  No stated outcome. Say what is true when this
    ! E3.3  ×5  No failure path. State what happens when the inputs are invalid

  Not checked by this tool (needs a human):
    · C2.2  Implementation Planning & Task Organization
    · C2.4  Implementation Data Models & Evolution Planning
```

### The framework

The dimensions and practices come from **EPIC**
([arXiv:2610.07534](https://arxiv.org/abs/2610.07534)), which organises 40
specification practices into ten quality dimensions and four categories. Seven
dimensions are named in ISO/IEC/IEEE 29148:2018; three adapt the standard for
spec-driven development.

| Category | Dimensions |
|---|---|
| **Expressive** — say enough to be acted on | Unambiguous, Singular, Verifiable |
| **Precise** — say exactly one thing, with its assumptions | Dependency Control, Complete |
| **Interpretable** — say it in a shape everyone agrees on | Conforming, Consistent, Comprehensible |
| **Compartmentalized** — separate what from how | Scope Discipline, Implementation-Planning Information |

Every finding names the practice it comes from, so you can look up what
"EPIC E3.1" actually asks for.

### Why this mode exists

It replaces a check that did not survive contact with reality. The coverage
matcher scored a criterion by the fraction of its *key terms* that appeared
in a source file. The denominator came from the wording, so **the score
depended on how many words you wrote**:

```
OLD COVERAGE MATCHER (coverage % on one CSV implementation)
   33%  terms=3   "…export invoices as PDF"
   20%  terms=5   "…export invoices as PDF file format"
   17%  terms=6   "…export invoices as PDF file format from the admin panel"

NEW QUALITY ENGINE (spec quality %)
   40%            "…export invoices as PDF"
   41%            "…export invoices as PDF file format"
   41%            "…export invoices as PDF file format from the admin panel"
```

Determinism was never the problem — the old matcher was perfectly
deterministic. It just determined the wrong thing, confidently. The quality
engine scores properties of the text (is there a quantifier? a failure path?
a scope section?) that do not move when you reword.

Two more things it does not do: it never reads your code, and it never
invents a number for something it could not check. Practices that need a
human are marked `manual` in the JSON output instead of silently passing.

### Mode options

| Flag | Effect |
|---|---|
| `--mode quality` | Score the spec instead of the coverage |
| `--fail-error` | Exit 1 if any error-severity defect is found |
| `--min <n>` | Exit 1 if the quality score is below `n` |
| `--format sarif` | Emit findings for GitHub code scanning |

## Using it in CI

The quickest way in:

```yaml
# .github/workflows/requirements.yml
name: Requirement coverage
on: [pull_request]

jobs:
  specgate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: aazh2026/specgate@v0.2.0
        with:
          min: 80
          fail-uncovered: true
```

The action exposes the score as an output:

```yaml
      - id: specgate
        uses: aazh2026/specgate@v0.2.0
      - run: echo "Coverage was ${{ steps.specgate.outputs.score }}%"
```

### Action inputs

| Input | Default | Meaning |
|---|---|---|
| `mode` | `coverage` | `coverage` or `quality` |
| `min` | `0` | Fail if the score is below this. `0` disables the gate. |
| `fail-uncovered` | `false` | Fail if any criterion has no evidence (coverage) |
| `fail-untested` | `false` | Fail if any criterion is untested (coverage) |
| `fail-error` | `false` | Fail if any error-severity defect is found (quality) |
| `spec` | `''` | Spec file. Empty means auto-discover. |
| `sarif` | `''` | Where to write the SARIF report |

Outputs: `score`, `total`, `uncovered`, `errors`.

### Gating the spec quality

The quality gate answers a different question, and is usually the more useful
one on a spec-driven project:

```yaml
      - uses: aazh2026/specgate@v0.2.0
        with:
          mode: quality
          min: 70
          fail-error: true
```

`min` gates the overall score; `fail-error` fails the build on any
error-severity finding, which is the finding class that means "a reader or
an agent cannot rely on this requirement".

Or run the CLI directly:

```yaml
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npx --yes github:aazh2026/specgate --min 80 --fail-uncovered
```

The gate is the point. A spec that says "the user can export invoices as CSV"
should stop a pull request that doesn't implement it.

For GitHub code scanning, upload the SARIF report:

```yaml
      - run: npx --yes github:aazh2026/specgate --sarif-out specgate.sarif --format sarif
      - uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: specgate.sarif
```

Or let the action do it:

```yaml
      - uses: aazh2026/specgate@v0.2.0
        with:
          sarif: specgate.sarif
      - uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: specgate.sarif
```

## Spec format

Anything Markdown works. `specgate` looks for a heading matching
`acceptance criteria`, `acceptance`, `requirements`, `user stories`, `criteria`
(or `验收标准` / `需求` / `用户故事`), and treats the bullets under it as criteria.

Criteria without an explicit id still get one. If your team prefers plain
prose, this is enough:

```markdown
## Acceptance Criteria

- User can export invoices as CSV
- Export respects the date range filter
```

If your team already numbers things, use it:

```markdown
## Acceptance Criteria

- [ ] AC-1: User can export invoices as CSV
- [ ] REQ-12: Export respects the date range filter
```

### Adding explicit tags

To move a criterion from `inferred` to `covered`, point at it:

```js
// AC-1: User can export invoices as CSV
test('exports invoices as CSV', () => { /* ... */ });
```

```python
# AC-2: Export respects the date range filter
def test_export_respects_date_range():
    ...
```

## API

```js
import { runSpecgate, runQuality } from 'specgate';

// Coverage mode: match criteria against evidence in the codebase.
const report = runSpecgate({ root: process.cwd(), specFiles: ['docs/SPEC.md'] });

report.summary;          // { score, total, covered, inferred, untested, uncovered }
report.criteria;         // [{ id, text, status, evidence: { tier, file, line } }]
report.stats;            // { filesScanned, testFiles }

// Quality mode: score the spec itself. Does not read the codebase.
const quality = runQuality({ root: process.cwd(), specFiles: ['docs/SPEC.md'] });

quality.summary;         // { score, total, defects: { error, warn, info }, ... }
quality.dimensions;      // [{ code, name, tagline, def, weight, score, practices }]
quality.criteria;        // [{ id, displayId, text, score, checks: [{ check, practice, severity, pass, message }] }]
```

The EPIC framework data is exported too, so a tool can build on it:

```js
import { DIMENSIONS, PRACTICES, CATEGORIES } from 'specgate';
```

## Limitations

Rust test detection is file-level. A `#[cfg(test)] mod` marks a mixed source
and test file as a test file; it does not restrict evidence to the test module.

Being honest about what this is:

- **It matches text, not meaning.** A criterion written as *"the operator can
  revoke a session"* will not match a function called `deleteToken` unless the
  words overlap. Use explicit tags for anything that matters.
- **`inferred` is a heuristic.** It is weighted down for that reason, but it is
  not proof.
- **English and Chinese prose both tokenise**, but a spec mixing languages
  works best when criteria are written in the language that matches the code
  identifiers.
- **It is not a test runner.** It does not know whether your tests pass. Pair it
  with your existing test suite.

### Coverage mode, specifically

Coverage mode's evidence tiers are lexical. It was built on the assumption
that a criterion's distinctive words identify the code that implements it,
and that assumption breaks down in ways the tool's own probes documented:

- The match score depends on **how many words you wrote**, because the
  denominator is the criterion's term count. A requirement that adds a
  condition lowers the score of the whole requirement, even when the code
  implements the part it had before.
- A tagged marker is trusted without inspecting its context, so a stray
  `AC-1` in a changelog reads as full coverage.
- Tokenisation does not segment Chinese, so a Chinese criterion matches
  nothing.
- Two requirements that mean the same thing in different words ("billing" and
  "invoice") do not match each other.

The [`FINDINGS.md`](FINDINGS.md) file records the probes that demonstrate
these, and `scripts/probes.mjs` reproduces them. **Quality mode was built
because of them** — it scores the spec instead of guessing at the code.

Three of the eight probes have since been closed from the other side, by
making the matcher refuse evidence it should not have accepted: a CSV
exporter no longer covers a PDF requirement, a monorepo's app no longer
covers its neighbour's requirement, and a longer wording no longer flips
the verdict. The tag collision, Chinese tokenisation and synonym probes are
still open, and they are the reason the limits above are still here.

### Quality mode, specifically

- **Some practices cannot be checked from text alone.** They are listed as
  "Not checked by this tool" in the text report and marked `manual` in the
  JSON output, rather than being silently counted as passing.
- **The vocabulary is a judgement.** The list of vague terms in
  `src/quality/vocabulary.js` is deliberately short: a word is only flagged
  when it is *unambiguously* bad. A term that is sometimes fine is not a
  defect, it is a decision, and flagging it would make the tool cry wolf.
- **The dimension weights are a judgement too.** They are in
  `src/quality/framework.js`, and the whole table is there to be argued with.
- **The checks are heuristics, not a parser.** `singular.compound` decides
  whether a criterion states one obligation or two by looking for a
  coordinated verb; `comprehensible.context` decides whether a subject is
  named by looking for a noun phrase before a modal. Both are stable under
  rewording, which is what matters, but neither is a proof.
- **Most of the framework is about the document, not the wording.** Of the 42
  checks, 23 judge the document as a whole ("does this spec have a scope
  section?") and 19 judge an individual requirement. The document-level
  findings are reported once, against the spec, and are not charged to every
  criterion — so a criterion's score is the same whether the spec has one
  requirement or fifty.

### A note on how this mode was built

The first version of the quality engine passed every test it had while
failing most of its checks on every spec — a careful spec scored 60%, a
careless one 29%, and both failed eighteen or more of the same checks. It
reported a number; the number did not mean much.

The bugs that caused it are worth naming, because they are the kind that a
test suite written alongside the code will never catch:

- Two checks had **inverted logic**: a spec using one id shape was flagged as
  inconsistent, and a single-document spec was flagged as lacking navigation.
- One check read a field that **was never computed**, so it always failed.
- The semicolon that joins a requirement to its outcome — the form the
  framework itself recommends — was counted as **two obligations**.
- Planning artefacts ("Task 1: …") were parsed as **acceptance criteria**,
  putting them in the denominator.
- Document-level findings ("the spec has no scope section") were charged to
  **every criterion**, so one missing section counted once per requirement.
- Three checks matched a fixed list of verb forms, and the list held the
  **active voice**. A requirement in the passive voice — which
  ISO/IEC/IEEE 29148 recommends, because it puts the behaviour rather than
  the implementer in the subject position — was reported as stating no
  outcome and as having no modality. Following the standard cost eight
  points.

Two further checks could never fire at all, and were inflating the score by
contributing to it without measuring anything.

The guards against this class of bug are in `test/quality.test.js` and
`test/checks.test.js`:

- a well-written spec must beat a careless one by a wide margin;
- the criteria-level dimensions must discriminate between them;
- a criterion's score must not move when the document around it changes;
- the active and passive voice of one requirement must score identically;
- and **every one of the 42 checks must fire on text that genuinely violates
  it**, which is recorded per check and fails the build when a new check is
  added without an example.

The "bad" spec used in those tests is the one from the coverage engine's own
probes, so both modes are held to the same standard.

## Contributing

Issues and pull requests are welcome. Run the tests with:

```bash
npm test
```

If you touch `action.yml`, `test/action.test.js` checks that every input is
actually wired through to the CLI — the action had no tests at all for a
while, and drifted out of sync with the CLI without anything noticing.

See [RELEASING.md](RELEASING.md) for the release process and the one-time
registry setups that are still outstanding.

## License

MIT
