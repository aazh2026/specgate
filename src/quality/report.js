/**
 * Quality report rendering: text, JSON, SARIF.
 *
 * The text renderer is the one that has to earn the tool's keep in a terminal.
 * It has to answer, in order: how bad is it, what is worst, and what do I do
 * about it — in that order, because a spec reviewer reads top-down and stops
 * early.
 */

import { STATUS_LABEL } from '../status.js';

const SEVERITY_SYMBOL = {
  error: '✗',
  warn: '!',
  info: '·',
};

const SEVERITY_ORDER = { error: 0, warn: 1, info: 2 };

/** Human-readable console report for spec quality. */
export function renderQualityText(report, opts = {}) {
  const { summary, criteria, dimensions } = report;
  const lines = [];

  lines.push('');
  lines.push(`  Spec quality: ${summary.score}%  (${summary.total} criteria)`);
  lines.push('');

  // Dimension breakdown, weakest first — the reviewer wants to know where
  // to look, not where things are going well.
  const sorted = [...dimensions].filter((d) => d.score !== null).sort((a, b) => a.score - b.score);
  if (sorted.length) {
    lines.push('  Dimension                                        Score');
    lines.push('  ' + '-'.repeat(60));
    for (const d of sorted) {
      const gauge = scoreBar(d.score);
      lines.push(`  ${`${d.code} ${d.name}`.padEnd(46).slice(0, 46)} ${String(d.score).padStart(3)}% ${gauge}`);
    }
    lines.push('');
  }

  if (summary.defects.error || summary.defects.warn) {
    lines.push(`  Defects: ${summary.defects.error} error, ${summary.defects.warn} warning, ${summary.defects.info} info`);
    lines.push('');
  }

  // A criterion's score covers only the checks about that criterion.
  // Document-level findings are reported once, against the spec.
  const docDefects = report.documentFindings || [];
  if (docDefects.length) {
    lines.push('  Spec-level findings (affect the whole spec):');
    for (const f of docDefects.slice(0, 8)) {
      lines.push(`    ${SEVERITY_SYMBOL[f.severity]} ${f.check.padEnd(26)} ${f.message.slice(0, 46)}`);
    }
    if (docDefects.length > 8) {
      lines.push(`    …and ${docDefects.length - 8} more`);
    }
    lines.push('');
  }

  if (!criteria.length) {
    lines.push('  No acceptance criteria found.');
    lines.push('');
    return lines.join('\n');
  }

  // The criteria that need work, worst first.
  const ranked = [...criteria].sort((a, b) => {
    const aErr = a.checks.filter((c) => !c.pass && c.severity === 'error').length;
    const bErr = b.checks.filter((c) => !c.pass && c.severity === 'error').length;
    if (aErr !== bErr) return bErr - aErr;
    return a.score - b.score;
  });

  const showAll = opts.verbose;
  const shown = showAll ? ranked : ranked.filter((c) => c.score < 100);

  if (shown.length) {
    lines.push('  Criterion                            Score  Issue');
    lines.push('  ' + '-'.repeat(92));
    for (const c of shown) {
      const failed = c.checks
        .filter((ch) => !ch.pass)
        .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
      const worst = failed[0];
      // When ids repeat across the spec set, the id alone is ambiguous, so
      // the source file is shown next to it instead of instead of it.
      const ambiguous = c.displayId && c.displayId !== c.id;
      const label = ambiguous
        ? `${c.id} @${c.file}`.padEnd(30).slice(0, 30)
        : c.id.padEnd(30);
      lines.push(`  ${label} ${String(c.score).padStart(3)}%  ${worst ? SEVERITY_SYMBOL[worst.severity] : '✔'} ${worst ? worst.message.slice(0, 46) : ''}`);
      lines.push(`  ${' '.repeat(30)} ${c.text.slice(0, 60)}`);
      if (opts.verbose && failed.length > 1) {
        for (const ch of failed.slice(1)) {
          lines.push(`  ${' '.repeat(30)} ${SEVERITY_SYMBOL[ch.severity]} ${ch.message.slice(0, 50)}`);
        }
      }
      if (opts.verbose) {
        for (const ch of failed) {
          lines.push(`  ${' '.repeat(32)}[${ch.practice}] ${ch.check}`);
        }
      }
    }
    lines.push('');
  }

  // What to do next: the practices with the most failures, since fixing one
  // practice usually fixes every instance of it.
  const practiceFailures = new Map();
  for (const c of criteria) {
    for (const ch of c.checks) {
      if (ch.pass) continue;
      const e = practiceFailures.get(ch.practice) || { count: 0, severity: 'info', message: ch.message };
      e.count += 1;
      if (SEVERITY_ORDER[ch.severity] < SEVERITY_ORDER[e.severity]) e.severity = ch.severity;
      practiceFailures.set(ch.practice, e);
    }
  }
  const rankedPractices = [...practiceFailures.entries()].sort((a, b) => {
    const s = SEVERITY_ORDER[a[1].severity] - SEVERITY_ORDER[b[1].severity];
    return s !== 0 ? s : b[1].count - a[1].count;
  });

  if (rankedPractices.length) {
    lines.push('  Fix first (most frequent practice failures):');
    for (const [practice, info] of rankedPractices.slice(0, 5)) {
      lines.push(`    ${SEVERITY_SYMBOL[info.severity]} ${practice}  ×${info.count}  ${info.message.slice(0, 46)}`);
    }
    lines.push('');
  }

  // Practices the tool could not check. Saying so is the whole point: a
  // quality score that quietly omits part of the framework is the same
  // failure mode as the coverage matcher reporting a number it did not
  // actually measure.
  const manual = dimensions
    .flatMap((d) => d.practices || [])
    .filter((p) => p.manual);
  if (manual.length) {
    lines.push('  Not checked by this tool (needs a human):');
    for (const p of manual) {
      lines.push(`    · ${p.id}  ${p.name}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

/** A tiny bar for the dimension table. */
function scoreBar(score) {
  const width = 10;
  const filled = Math.round((score / 100) * width);
  return '█'.repeat(filled) + '░'.repeat(width - filled);
}

/** Machine-readable JSON report for spec quality. */
export function renderQualityJson(report) {
  return JSON.stringify(
    {
      version: report.version,
      mode: 'quality',
      score: report.summary.score,
      summary: report.summary,
      dimensions: report.dimensions.map((d) => ({
        code: d.code,
        name: d.name,
        category: d.category,
        tagline: d.tagline,
        def: d.def,
        iso: d.iso,
        weight: d.weight,
        score: d.score,
        practices: d.practices.map((p) => ({
          id: p.id,
          name: p.name,
          manual: !!p.manual,
        })),
      })),
      criteria: report.criteria.map((c) => ({
        id: c.id,
        displayId: c.displayId || c.id,
        text: c.text,
        section: c.section,
        file: c.file,
        line: c.line,
        score: c.score,
        checks: c.checks.map((ch) => ({
          check: ch.check,
          practice: ch.practice,
          severity: ch.severity,
          pass: ch.pass,
          message: ch.message,
        })),
      })),
    },
    null,
    2
  );
}

/**
 * SARIF 2.1.0 output for spec quality.
 *
 * One rule per severity rather than one per check: a SARIF rule set with 40
 * near-identical rules is noise in the code-scanning UI. The practice id
 * travels in the message instead.
 */
export function renderQualitySarif(report) {
  // SARIF severity names differ from the engine's internal ones: `warn`
  // becomes `warning`. The mapping lives here so the rest of the tool can
  // use the shorter, more natural names.
  const SARIF_LEVEL = { error: 'error', warn: 'warning', info: 'note' };
  const rules = [
    { id: 'spec-quality-error', name: 'SpecificationQualityError', level: 'error' },
    { id: 'spec-quality-warning', name: 'SpecificationQualityWarning', level: 'warning' },
    { id: 'spec-quality-info', name: 'SpecificationQualityInfo', level: 'note' },
  ];
  const ruleIndex = new Map(rules.map((r, i) => [r.id, i]));

  const results = [];
  for (const c of report.criteria) {
    for (const ch of c.checks) {
      if (ch.pass) continue;
      const ruleId = `spec-quality-${ch.severity}`;
      const rule = rules[ruleIndex.get(ruleId)];
      if (!rule) continue;
      results.push({
        ruleId,
        level: SARIF_LEVEL[ch.severity] || rule.level,
        message: { text: `[${ch.practice}] ${ch.message}` },
        locations: [
          {
            physicalLocation: {
              artifactLocation: { uri: c.file, uriBaseId: '%SRCROOT%' },
              region: { startLine: c.line || 1 },
            },
          },
        ],
        properties: {
          criterionId: c.id,
          practice: ch.practice,
          check: ch.check,
          criterionScore: c.score,
        },
      });
    }
  }

  return JSON.stringify(
    {
      $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
      version: '2.1.0',
      runs: [
        {
          tool: {
            driver: {
              name: 'specgate',
              informationUri: 'https://github.com/aazh2026/specgate',
              version: report.version,
              rules,
            },
          },
          results,
        },
      ],
    },
    null,
    2
  );
}
