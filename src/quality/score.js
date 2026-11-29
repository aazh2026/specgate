/**
 * Scoring for the spec-quality engine.
 *
 * The scoring model has three properties that the old coverage matcher did
 * not have:
 *
 * 1. **Per-criterion scoring.** A criterion is scored on the checks that
 *    apply to it. A spec where every criterion is perfect scores 100, even
 *    if the spec is short. A spec with one terrible criterion among many
 *    good ones loses only what that criterion costs.
 *
 * 2. **Severity-weighted defects.** Not every failure is equal. A criterion
 *    that cannot be verified is worth more than one that merely omits an
 *    edge case. Errors dominate the penalty; warnings and info contribute
 *    far less.
 *
 * 3. **Dimension independence.** Each of the ten dimensions is scored
 *    independently and then combined by the framework weights. A spec cannot
 *    buy a good overall score by being excellent at one thing — that is the
 *    failure mode of a single averaged number.
 */

import { DIMENSIONS, PRACTICE_BY_ID, DIMENSION_BY_CODE, MANUAL_PRACTICES } from './framework.js';
import { runChecks } from './checks.js';

/** How much a failed check of each severity costs. */
export const SEVERITY_COST = {
  error: 1.0,
  warn: 0.45,
  info: 0.15,
};

/** The id shape: `AC-1`, `REQ_12`, `FR-3.2`, … */
function idStyle(id) {
  const m = String(id).match(/^([A-Za-z]+)([_\- ]?)(\d+(?:[._]\d+)*)$/);
  if (!m) return null;
  const sep = m[2] === ' ' ? ' ' : m[2];
  return `${m[1].toUpperCase()}${sep === ' ' ? ' ' : sep}`;
}

/**
 * Build the shared context every check reads.
 *
 * This is where the document-level facts live: what sections the spec has,
 * which ids are duplicated, whether the document is a template, and so on.
 */
export function buildContext(criteria, specs, options = {}) {
  const criteriaCount = criteria.length;

  // Duplicate ids: a map from normalised id to how many times it appears.
  const duplicateIds = new Map();
  for (const c of criteria) {
    duplicateIds.set(c.normalisedId, (duplicateIds.get(c.normalisedId) || 0) + 1);
  }

  // Id style: the dominant shape of explicit ids in this spec.
  const styles = new Map();
  for (const c of criteria) {
    if (c.source !== 'explicit') continue;
    const style = idStyle(c.id);
    if (!style) continue;
    styles.set(style, (styles.get(style) || 0) + 1);
  }
  let dominantIdStyle = null;
  let bestCount = 0;
  for (const [style, count] of styles) {
    if (count > bestCount) {
      bestCount = count;
      dominantIdStyle = style;
    }
  }

  // Terminology conflicts: the same id described with different wording.
  const terminologyConflicts = new Map();
  const byId = new Map();
  for (const c of criteria) {
    const list = byId.get(c.normalisedId) || [];
    list.push(c);
    byId.set(c.normalisedId, list);
  }
  for (const [id, list] of byId) {
    if (list.length < 2) continue;
    const texts = [...new Set(list.map((c) => c.text.trim().toLowerCase()))];
    if (texts.length > 1) {
      terminologyConflicts.set(id, texts.map((t) => t.slice(0, 48)));
    }
  }

  const allText = (specs || []).map((s) => s.text || '').join('\n');
  // `headings` is a count in the spec summary; `headingList` carries the
  // heading objects themselves. The quality checks need the titles.
  const headings = (specs || []).flatMap((s) => s.headingList || []);
  const sectionTitles = headings.map((h) => h.title || '');

  const hasSection = (patterns) => sectionTitles.some((t) => patterns.some((re) => re.test(t)));

  return {
    criteriaCount,
    duplicateIds,
    idStyle: dominantIdStyle,
    terminologyConflicts,
    hasAcceptanceSection: hasSection([
      /acceptance\s+criteria/i, /\bac\b/i, /\bcriteria\b/i, /验收标准/, /用户故事/, /需求/,
    ]),
    hasScopeSection: hasSection([
      /\bscope\b/i, /\bout\s+of\s+scope\b/i, /\bnon-?goals?\b/i, /范围/, /不做什么/,
    ]),
    hasDependencySection: hasSection([
      /\bassum/i, /\bdependenc/i, /\bprerequisit/i, /\bconstraint/i, /假设/, /依赖/, /约束/,
    ]),
    hasConstraintSection: hasSection([/\bconstraint/i, /\blimit/i, /\bnon-?functional/i, /约束/]),
    hasPlanningSection: hasSection([/\bplan/i, /\bimplementation/i, /\bdesign\b/i, /\bsolution\b/i, /计划/, /方案/]),
    hasTaskSection: hasSection([/\btasks?\b/i, /\bbacklog\b/i, /\bchecklist\b/i, /任务/]),
    hasDataModelSection: hasSection([/\bdata\s+model/i, /\bschema\b/i, /\bentities?\b/i, /数据模型/]),
    hasHeadings: headings.length > 0,
    multiDocument: (specs || []).length > 1,
    hasExplicitIds: criteria.some((c) => c.source === 'explicit'),
    hasTemplateDeclaration: /\b(?:template|schema|format|convention)s?\b/i.test(allText),
    hasGapMarker: /\[?\s*(?:tbd|todo|to\s+be\s+decided|needs?\s+clarification|open\s+question)\s*\]?/i.test(allText),
    hasQualityConstraint: /\b(?:performance|latency|throughput|availability|uptime|scalab|security|compliance|retention|rto|rpo)\b/i.test(allText),
    criteriaWithDependencyRefs: criteria.filter((c) =>
      /\b(?:depends?\s+on|requires?|given\s+that|provided\s+that|after)\b/i.test(c.text)
    ).length,
    allText,
  };
}

/**
 * Score one criterion.
 *
 * Returns the criterion's own score (0–100) plus every check result.
 */
export function scoreCriterion(criterion, context) {
  const results = runChecks(criterion, context);

  // Only checks whose practice is automated count towards the score. A
  // practice with no automated check would otherwise silently lower every
  // criterion for something the tool cannot see.
  const automated = results.filter((r) => !MANUAL_PRACTICES.includes(r.practice));

  const penalty = automated.reduce((sum, r) => {
    if (r.pass) return sum;
    return sum + (SEVERITY_COST[r.severity] || 0);
  }, 0);

  // Normalise by the cost of failing *every* check of this criterion, so the
  // scale is "fraction of the possible defects actually present" rather than
  // an absolute number that depends on how many checks happen to exist.
  const maxPenalty = automated.reduce((sum, r) => sum + (SEVERITY_COST[r.severity] || 0), 0);
  const score = maxPenalty === 0 ? 100 : Math.round(((maxPenalty - penalty) / maxPenalty) * 100);

  return { score, checks: results, automatedCount: automated.length };
}

/**
 * Score a whole spec.
 *
 * Returns per-criterion scores, per-dimension scores, and the overall score.
 */
export function scoreSpec(criteria, specs, options = {}) {
  const context = buildContext(criteria, specs, options);

  // Two criteria in different directories can legitimately share an id
  // (each example project has its own AC-1). Showing them as two identical
  // "AC-1" rows would be confusing, so the display id carries the scope
  // when the id is not unique across the spec set.
  const idUseCount = new Map();
  for (const c of criteria) {
    idUseCount.set(c.normalisedId, (idUseCount.get(c.normalisedId) || 0) + 1);
  }

  const scored = criteria.map((c) => {
    const s = scoreCriterion(c, context);
    // `displayId` disambiguates ids that repeat across the spec set.
    const displayId =
      idUseCount.get(c.normalisedId) > 1 ? `${c.file}#${c.id}` : c.id;
    return { ...c, displayId, score: s.score, checks: s.checks };
  });

  // Dimension scores: for each dimension, the mean criterion score over the
  // checks that dimension owns.
  const dimensions = DIMENSIONS.map((dim) => {
    const practices = PRACTICE_BY_ID ? [...PRACTICE_BY_ID.values()].filter((p) => p.dim === dim.code) : [];
    const practiceIds = new Set(practices.map((p) => p.id));

    const perCriterion = scored.map((c) => {
      const relevant = c.checks.filter((ch) => practiceIds.has(ch.practice));
      if (relevant.length === 0) return null;
      const penalty = relevant.reduce((sum, ch) => {
        if (ch.pass) return sum;
        return sum + (SEVERITY_COST[ch.severity] || 0);
      }, 0);
      const maxPenalty = relevant.reduce((sum, ch) => sum + (SEVERITY_COST[ch.severity] || 0), 0);
      return maxPenalty === 0 ? 100 : Math.round(((maxPenalty - penalty) / maxPenalty) * 100);
    }).filter((v) => v !== null);

    const score = perCriterion.length
      ? Math.round(perCriterion.reduce((a, b) => a + b, 0) / perCriterion.length)
      : null;

    return {
      ...dim,
      score,
      practices: practices.map((p) => ({
        ...p,
        manual: MANUAL_PRACTICES.includes(p.id),
      })),
    };
  });

  // Overall: weighted mean of the dimensions that have a score. Dimensions
  // with nothing to score are excluded from the average rather than counted
  // as zero — otherwise a spec with no planning section would be penalised
  // twice for the same absence.
  const scoredDimensions = dimensions.filter((d) => d.score !== null);
  const totalWeight = scoredDimensions.reduce((s, d) => s + d.weight, 0);
  const overall = totalWeight === 0
    ? 0
    : Math.round(scoredDimensions.reduce((s, d) => s + d.score * d.weight, 0) / totalWeight);

  // Defect counts by severity, for the summary.
  const defects = { error: 0, warn: 0, info: 0 };
  for (const c of scored) {
    for (const ch of c.checks) {
      if (!ch.pass) defects[ch.severity] = (defects[ch.severity] || 0) + 1;
    }
  }

  return {
    criteria: scored,
    dimensions,
    summary: {
      score: overall,
      total: scored.length,
      defects,
      dimensionsScored: scoredDimensions.length,
      dimensionsTotal: DIMENSIONS.length,
      topDimension: [...scoredDimensions].sort((a, b) => b.score - a.score)[0] || null,
      weakestDimension: [...scoredDimensions].sort((a, b) => a.score - b.score)[0] || null,
    },
    context,
  };
}

export { DIMENSIONS, DIMENSION_BY_CODE, PRACTICE_BY_ID };
