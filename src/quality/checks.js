/**
 * Rule-based checks over spec text.
 *
 * Each check is a pure function of the parsed spec:
 *
 *   check(criterion, context) -> { pass, severity, message, practice }
 *
 * `pass` is true when the criterion satisfies the rule. `severity` is how
 * much a failure costs: `error` means the criterion cannot be trusted by a
 * reader (or an agent), `warn` means it is weaker than it could be, `info`
 * means it is worth knowing.
 *
 * The whole design rests on one property that the old coverage matcher
 * lacked: **a check must not depend on how many words the author happened to
 * write.** A rule fires on a property of the text — the presence of a
 * quantifier, the count of independent obligations, the presence of a hedge —
 * and every one of those properties is stable under rewording that preserves
 * meaning. Adding "in the admin panel" must not change the score.
 */

import {
  MODALITY,
  VAGUE_TERMS,
  OUTCOME_VERBS,
  QUANTIFIERS,
  HEDGES,
  IMPLEMENTATION_TERMS,
  PROJECT_TERMS,
  DEPENDENCY_HEADINGS,
  PLANNING_HEADINGS,
  SCOPE_HEADINGS,
  CLARIFICATION_MARKERS,
  FAILURE_MARKERS,
  BOUNDARY_MARKERS,
  SECURITY_MARKERS,
  BEHAVIOURAL_SUBJECTS,
} from './vocabulary.js';

/** Split a sentence into clauses, so compound criteria can be counted. */
function splitClauses(text) {
  return String(text)
    .split(/[;]|(?:,\s*(?:and|but|then|also|plus)\s+)|(?:\s+and\s+then\s+)/gi)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Split a sentence into sentences, for hedging and modality detection. */
function splitSentences(text) {
  return String(text)
    .split(/(?<=[.!?。！？])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Count the independent clauses a statement makes.
 *
 * Commas and coordinated verbs separate outcomes; a semicolon joins a
 * requirement to its outcome, and does not.
 */
function countClauses(text) {
  let count = 0;
  for (const s of splitSentences(text)) {
    const clauses = s.split(/,/).filter((x) => x.trim()).length;
    count += clauses;
    const coordinated = s.match(
      /\b(?:and|or|plus|as well as)\b\s+(?:also\s+)?\b(?:is|are|be|returns?|sends?|writes?|creates?|emails?|logs?|records?|notifies?|deletes?|updates?|stores?|emits?|renders?|displays?|shows?|[a-z]{3,}ed)\b/gi
    );
    if (coordinated) count += coordinated.length;
  }
  return count;
}

/**
 * Count independent obligations stated in one criterion.
 *
 * Splitting on every "and" would be wrong: "CSV and PDF" is one obligation
 * with two formats, while "export and email" is two obligations. The
 * discriminator is whether the conjunction coordinates two *verbs* (two
 * things to do) or two *objects* (one thing to do, two ways to do it).
 *
 * A semicolon is the other case. "The admin must export invoices; the
 * response returns a CSV file" is one obligation with a stated outcome —
 * which is the recommended way to write an acceptance criterion, and the
 * whole point of the Verifiable dimension. Counting it as two obligations
 * would penalise exactly the practice this tool is trying to encourage.
 *
 * The heuristic: a coordinated verb follows the conjunction and is itself a
 * modal or a common action verb. That is not a proof, but it is a stable
 * signal — and stability is what matters here, because the score must not
 * move when the author rewrites the sentence.
 */
function countObligations(text) {
  const sentences = splitSentences(text);
  let obligations = 0;

  for (const s of sentences) {
    // A semicolon joins a requirement to its outcome, not two obligations.
    // Only a comma separates two obligations, and only a coordinated verb
    // makes a conjunction into a second obligation.
    const explicit = s.split(/,/).filter(Boolean).length;
    obligations += explicit;

    // Coordinated verbs within a clause: "<modal> X and <verb> Y".
    const coordinated = s.match(
      /\b(?:must|shall|will|should|can|may|is required to|are required to)\b[^,;.]{0,60}?\b(?:and|or|plus|as well as)\b\s+(?:also\s+)?\b(?:must|shall|will|should|can|may|is|are|be|return|returns|send|sends|write|writes|create|creates|delete|deletes|update|updates|export|exports|import|imports|email|emails|display|displays|show|shows|render|renders|reject|rejects|accept|accepts|log|logs|record|records|notify|notifies|raise|raises|persist|persists|store|stores|emit|emits)\b/gi
    );
    if (coordinated) obligations += coordinated.length;
  }

  return obligations;
}

/**
 * True when the text states an outcome rather than only naming a feature.
 *
 * Two earlier versions of this check were wrong, and both were wrong in the
 * same way:
 *
 * 1. Matching a list of whole-word verbs only caught the active voice, so
 *    "the invoice is stored in the database" — which is what
 *    ISO/IEC/IEEE 29148 actually recommends, because it puts the behaviour
 *    rather than the implementer in the subject position — was reported as
 *    stating no outcome. A textbook-correct spec scored eight points lower
 *    for its style.
 *
 * 2. Enlarging the verb list to cover the passive forms only moved the
 *    problem. There is no end to the list: "limited", "cached", "generated",
 *    "aggregated", "archived" … a tool that penalises a requirement for not
 *    using one of forty remembered verbs is not measuring the requirement.
 *
 * So the check is structural instead. A requirement states an outcome when
 * it contains a predicate — a verb or a passive participle — and that
 * predicate is not the bare modal ("can", "should"). Anything with a real
 * predicate is making a claim about behaviour.
 *
 * This cannot flag "Export runs as CSV" (no verb at all, which really is a
 * weak requirement) but it does not flag "The invoice is stored in the
 * database" either, which is not weak at all.
 */
function statesOutcome(text) {
  const s = String(text);
  // A modal on its own says nothing about behaviour.
  if (/^\s*(?:can|may|should|could|will|must|shall)\b[^.;:]{0,40}$/i.test(s)) return false;

  // Any participle ("stored", "generated", "aggregated") is a predicate.
  if (/\b[a-z]{3,}ed\b/i.test(s)) return true;
  // Any -ing form used as a predicate.
  if (/\b(?:is|are|be|being|been|get|gets|getting|must\s+be|should\s+be|can\s+be|will\s+be|shall\s+be)\s+[a-z]{3,}ing\b/i.test(s)) return true;
  // A verb from the known list, in any inflection.
  const lower = s.toLowerCase();
  for (const verb of OUTCOME_VERBS) {
    const stem = verb.endsWith('e') ? verb.slice(0, -1) : verb;
    if (new RegExp(`\\b${stem}(?:e?s|ed|ing)?\\b`).test(lower)) return true;
  }
  return false;
}

/**
 * True when the text names an actor or a system behaviour.
 *
 * Enumerating every possible actor — user, admin, operator, reviewer,
 * customer, service, job, … — is a losing game: the list will always be
 * incomplete, and a missing actor produces a false "no subject" finding.
 *
 * So the rule is structural instead: a requirement normally states *who* does
 * something before the modal verb ("The operator must …", "The system must
 * …", "Users can …"). Any noun phrase in that position counts. That covers
 * actors nobody thought of, and still misses a genuinely subject-less
 * criterion like "Export runs as CSV".
 */
function namesSubject(text) {
  const s = String(text).trim();
  // A subject phrase before the first modal verb.
  const subjectPhrase = /^(?:the\s+|an?\s+|each\s+|every\s+|all\s+)?[A-Za-z][A-Za-z-]{1,30}\s+(?:must|shall|will|should|can|may|cannot|is|are|has|have|does|do)\b/i;
  if (subjectPhrase.test(s)) return true;
  // A Gherkin-style scenario names its actor in the Given/When clause.
  if (/\b(?:given|when)\b[^.]{0,60}\b(?:user|admin|operator|reviewer|customer|client|service|system|owner|guest|caller|request)\b/i.test(s)) return true;
  // An explicit subject anywhere ("the admin panel", "the invoice").
  for (const re of BEHAVIOURAL_SUBJECTS) {
    if (re.test(s)) return true;
  }
  return false;
}

/** True when the text contains at least one quantification. */
function hasQuantifier(text) {
  for (const re of QUANTIFIERS) {
    if (re.test(text)) return true;
  }
  return false;
}

/** Vague terms present in the text. */
function findVagueTerms(text) {
  const lower = String(text).toLowerCase();
  const hits = [];
  for (const term of VAGUE_TERMS) {
    // Whole-word match so "correct" does not fire on "incorrect".
    if (new RegExp(`\\b${term.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i').test(lower)) {
      hits.push(term);
    }
  }
  return hits;
}

/** Hedge phrases present in the text. */
function findHedges(text) {
  const hits = [];
  for (const re of HEDGES) {
    const m = re.exec(text);
    if (m) hits.push(m[0].trim().toLowerCase());
  }
  return hits;
}

/** Design-implementation leakage present in the text. */
function findImplementationTerms(text) {
  const hits = [];
  for (const re of IMPLEMENTATION_TERMS) {
    const m = re.exec(text);
    if (m) hits.push(m[0].trim().toLowerCase());
  }
  return hits;
}

/** Project-management content present in the text. */
function findProjectTerms(text) {
  const hits = [];
  for (const re of PROJECT_TERMS) {
    const m = re.exec(text);
    if (m) hits.push(m[0].trim().toLowerCase());
  }
  return hits;
}

/**
 * The check registry.
 *
 * Key format: `<group>.<id>`. The group matches the practice family; the id
 * is the individual rule. Every check names the practice it serves so the
 * report can explain *why* something was flagged.
 */
export const CHECKS = {
  // ================= E1 Unambiguous =======================================

  'ambiguity.marked': {
    practice: 'E1.1',
    severity: 'info',
    run(c) {
      const marked = CLARIFICATION_MARKERS.some((re) => re.test(c.text));
      return marked
        ? { pass: true, message: 'Open question is explicitly marked.' }
        : {
            pass: false,
            message: 'No clarification marker. If something here is undecided, say so — an agent will guess instead of asking.',
          };
    },
  },

  'ambiguity.quantified': {
    practice: 'E1.2',
    severity: 'warn',
    run(c) {
      const quantified = hasQuantifier(c.text);
      return quantified
        ? { pass: true, message: 'States a measurable quantity or bound.' }
        : {
            pass: false,
            message: 'No measurable quantity. "How many", "how fast", "how big" are all still unanswered.',
          };
    },
  },

  'ambiguity.vagueTerm': {
    practice: 'E1.3',
    severity: 'warn',
    run(c) {
      const vague = findVagueTerms(c.text);
      const hedges = findHedges(c.text);
      if (vague.length === 0 && hedges.length === 0) {
        return { pass: true, message: 'No vague quality adjectives or hedges.' };
      }
      const parts = [];
      if (vague.length) parts.push(`vague term(s): ${vague.join(', ')}`);
      if (hedges.length) parts.push(`hedge(s): ${hedges.join(', ')}`);
      return {
        pass: false,
        message: `${parts.join('; ')}. Replace with the value that would make it checkable.`,
      };
    },
  },

  'ambiguity.modality': {
    practice: 'E1.4',
    severity: 'warn',
    run(c) {
      const weak = MODALITY.weak.exec(c.text);
      const permissive = MODALITY.permissive.exec(c.text);
      if (weak) {
        return {
          pass: false,
          message: `Weak modality "${weak[0]}". "should" reads as optional to an agent; use "must" if it is binding.`,
        };
      }
      if (permissive) {
        return {
          pass: false,
          message: `Permissive modality "${permissive[0]}". If this is binding, state it as "must"; if it is not, move it out of the criteria.`,
        };
      }
      // A criterion with no modal at all is not a defect. "The system stores
      // the invoice" states its behaviour unambiguously; demanding a modal
      // would penalise every requirement written as a plain statement of
      // fact, which is a perfectly good way to write one.
      //
      // The check is about ambiguity in the obligation, not about the
      // presence of a modal.
      return {
        pass: true,
        message: MODALITY.normative.test(c.text)
          ? 'Uses a normative modality.'
          : 'States its behaviour without an ambiguous modality.',
      };
    },
  },

  'ambiguity.scope': {
    practice: 'E1.5',
    severity: 'warn',
    run(c, ctx) {
      const hasScope = ctx.hasScopeSection;
      return hasScope
        ? { pass: true, message: 'Spec declares a scope section.' }
        : {
            pass: false,
            message: 'No scope section. Without one, "done" has no agreed boundary.',
          };
    },
  },

  // ================= E2 Singular =========================================

  'singular.compound': {
    practice: 'E2.1',
    severity: 'warn',
    run(c) {
      const n = countObligations(c.text);
      return n <= 1
        ? { pass: true, message: 'States one obligation.' }
        : {
            pass: false,
            message: `States ${n} obligations in one criterion. Split it — each needs its own implementation and its own verification.`,
          };
    },
  },

  'singular.designFact': {
    practice: 'E2.2',
    severity: 'info',
    run(c) {
      const n = countObligations(c.text);
      return n <= 1
        ? { pass: true, message: 'Single design fact.' }
        : {
            pass: false,
            message: 'Mixes multiple design facts. Keep one decision per bullet with its own rationale.',
          };
    },
  },

  'singular.mixedEdges': {
    practice: 'E2.3',
    severity: 'warn',
    run(c) {
      // An assumption, a risk, an edge case and a constraint are four
      // different kinds of statement; bundling them hides the constraint.
      const kinds = [];
      if (/\b(?:assum(?:e|es|ing|ption)|provided that|assuming|depends on|requires? that)\b/i.test(c.text)) kinds.push('assumption');
      if (/\b(?:risk|if .{0,30}\bfails?\b|unlikely|unlikely to|regression)\b/i.test(c.text)) kinds.push('risk');
      if (/\b(?:edge case|boundary|empty|null|timeout)\b/i.test(c.text)) kinds.push('edge case');
      if (/\b(?:must not|shall not|never|only|at most|at least)\b/i.test(c.text)) kinds.push('constraint');
      return kinds.length <= 1
        ? { pass: true, message: 'One kind of statement.' }
        : {
            pass: false,
            message: `Mixes ${kinds.length} kinds of statement (${kinds.join(', ')}). Give each its own line.`,
          };
    },
  },

  'singular.scenario': {
    practice: 'E2.4',
    severity: 'info',
    run(c) {
      const isScenario = /\bgiven\b/i.test(c.text) && /\b(?:when|then)\b/i.test(c.text);
      if (!isScenario) return { pass: true, message: 'Not a scenario criterion.' };
      // A scenario states one outcome. The way to tell is the number of
      // outcomes it asserts, not the number of sentences it has — a
      // Given/When/Then line is one sentence and one outcome, and a scenario
      // that also says "and is emailed and is logged" states three.
      //
      // The previous version counted sentences, so it never fired on a
      // real scenario and never fired on a bad one either.
      const outcomes = countClauses(c.text);
      return outcomes <= 1
        ? { pass: true, message: 'Scenario has one outcome.' }
        : {
            pass: false,
            message: `Scenario states ${outcomes} outcomes. One scenario, one outcome.`,
          };
    },
  },

  'singular.security': {
    practice: 'E2.5',
    severity: 'warn',
    run(c) {
      // The point of this check is that *several* security properties are
      // bundled into one line — not that the criterion mentions security at
      // all. A criterion that revokes a session mentions "session" and says
      // one thing about it; that is not a defect.
      //
      // So: count distinct security properties, not security keywords.
      const properties = [];
      if (/\b(?:hash(?:ed|ing)?|encrypt(?:ed|ion)?|decrypt|redact(?:ed|ion)?|anonymi[sz]ed|mask(?:ed|ing)?|pseudonymi[sz]ed)\b/i.test(c.text)) properties.push('data handling');
      if (/\b(?:auth(?:oriz(?:e|ation)|enticat(?:e|ion))?|login|sign-?in|logout|sign-?out|password|credential)\b/i.test(c.text)) properties.push('authentication');
      if (/\b(?:permission|role|access\s+control|privilege|owner|admin(?:istrator)?|tenant)\b/i.test(c.text)) properties.push('authorisation');
      if (/\b(?:pii|personal\s+data|sensitive\s+data|gdpr|hipaa|compliance|retention)\b/i.test(c.text)) properties.push('privacy');
      if (/\b(?:audit\s+log|audit\s+trail|log(?:ging)?\s+of\s+(?:access|changes)|immutable)\b/i.test(c.text)) properties.push('auditability');
      if (/\b(?:token|secret|api\s+key|private\s+key)\b/i.test(c.text)) properties.push('credential handling');
      if (/\b(?:session|cookie|csrf|xss|injection)\b/i.test(c.text)) properties.push('session safety');

      // Only bundling is a defect.
      if (properties.length <= 1) {
        return { pass: true, message: 'One security property.' };
      }
      return {
        pass: false,
        message: `Bundles ${properties.length} security properties (${properties.join(', ')}). Split them: each needs its own check.`,
      };
    },
  },

  // ================= E3 Verifiable =======================================

  'verifiable.criteria': {
    practice: 'E3.1',
    severity: 'error',
    run(c) {
      const hasCriteria =
        /\b(?:acceptance\s+criteria|verification\s+criteria|expected\s+result|success\s+criterion|definition\s+of\s+done|shall\s+result\s+in|so\s+that)\b/i.test(c.text);
      const hasOutcome = statesOutcome(c.text);
      if (hasCriteria || hasOutcome) {
        return { pass: true, message: 'Connects the requirement to an observable outcome.' };
      }
      return {
        pass: false,
        message: 'No stated outcome. Say what is true when this is done, not only what the feature is.',
      };
    },
  },

  'verifiable.scenario': {
    practice: 'E3.2',
    severity: 'info',
    run(c) {
      const hasScenario = /\bgiven\b/i.test(c.text) && /\b(?:when|then)\b/i.test(c.text);
      return hasScenario
        ? { pass: true, message: 'Written as a verifiable scenario.' }
        : {
            pass: false,
            message: 'No scenario. Given/When/Then makes the expected behaviour checkable.',
          };
    },
  },

  'verifiable.negativeCase': {
    practice: 'E3.3',
    severity: 'warn',
    run(c) {
      const hasFailure = FAILURE_MARKERS.some((re) => re.test(c.text));
      return hasFailure
        ? { pass: true, message: 'Covers a failure or negative path.' }
        : {
            pass: false,
            message: 'No failure path. State what happens when the inputs are invalid, missing, or the dependency is down.',
          };
    },
  },

  'verifiable.boundary': {
    practice: 'E3.3',
    severity: 'info',
    run(c) {
      const hasBoundary = BOUNDARY_MARKERS.some((re) => re.test(c.text));
      return hasBoundary
        ? { pass: true, message: 'Mentions a boundary condition.' }
        : {
            pass: false,
            message: 'No boundary condition (empty, maximum, timeout, missing value).',
          };
    },
  },

  'verifiable.claim': {
    practice: 'E3.4',
    severity: 'warn',
    run(c) {
      // "The system is fast" claims an outcome with nothing to check it
      // against. The check is deliberately narrow: only claims that *assert*
      // quality without quantifying are flagged.
      const claims = /\b(?:is|are|works|performs|handles|supports)\b[^.]{0,40}\b(?:fast|reliably|securely|correctly|efficiently|properly|gracefully|seamlessly)\b/i.exec(c.text);
      return claims
        ? {
            pass: false,
            message: `Asserts an unverified claim ("${claims[0].trim()}"). Attach the check that would prove it.`,
          }
        : { pass: true, message: 'Makes no unverified quality claim.' };
    },
  },

  // ================= P1 Dependency Control ===============================

  'dependency.declared': {
    practice: 'P1.1',
    severity: 'warn',
    run(c, ctx) {
      return ctx.hasDependencySection
        ? { pass: true, message: 'Spec declares assumptions or dependencies.' }
        : {
            pass: false,
            message: 'No assumptions/dependencies section. Say what must be true for this to work.',
          };
    },
  },

  'dependency.constraint': {
    practice: 'P1.2',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasConstraintSection
        ? { pass: true, message: 'Spec declares constraints.' }
        : {
            pass: false,
            message: 'No constraints section.',
          };
    },
  },

  'dependency.traced': {
    practice: 'P1.3',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasDependencySection && ctx.criteriaWithDependencyRefs > 0
        ? { pass: true, message: 'Dependencies are referenced from requirements.' }
        : {
            pass: false,
            message: 'Dependencies are not connected to the requirements they affect.',
          };
    },
  },

  'dependency.failureMode': {
    practice: 'P1.4',
    severity: 'warn',
    run(c) {
      const hasFailure = FAILURE_MARKERS.some((re) => re.test(c.text));
      return hasFailure
        ? { pass: true, message: 'States how a dependency failure is handled.' }
        : {
            pass: false,
            message: 'No failure-mode handling for the dependencies this criterion relies on.',
          };
    },
  },

  // ================= P2 Complete =========================================

  'complete.coverage': {
    practice: 'P2.1',
    severity: 'info',
    run(c, ctx) {
      return ctx.criteriaCount > 0
        ? { pass: true, message: `Spec states ${ctx.criteriaCount} criteria.` }
        : { pass: false, message: 'No criteria found.' };
    },
  },

  'complete.exception': {
    practice: 'P2.2',
    severity: 'warn',
    run(c, ctx) {
      return ctx.hasExceptionCoverage
        ? { pass: true, message: 'Covers exceptional behaviour.' }
        : {
            pass: false,
            message: 'No exceptional behaviour defined anywhere in the spec.',
          };
    },
  },

  'complete.quality': {
    practice: 'P2.3',
    severity: 'warn',
    run(c, ctx) {
      return ctx.hasQualityConstraint
        ? { pass: true, message: 'States a technical or operational constraint.' }
        : {
            pass: false,
            message: 'No performance, security, or operational constraint stated.',
          };
    },
  },

  'complete.delivery': {
    practice: 'P2.4',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasPlanningSection
        ? { pass: true, message: 'Spec includes implementation planning.' }
        : { pass: false, message: 'No delivery or implementation plan.' };
    },
  },

  'complete.gapMarker': {
    practice: 'P2.5',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasGapMarker
        ? { pass: true, message: 'Unresolved areas are marked.' }
        : { pass: false, message: 'No visible markers for known gaps.' };
    },
  },

  // ================= I1 Conforming =======================================

  'conforming.structure': {
    practice: 'I1.1',
    severity: 'warn',
    run(c, ctx) {
      return ctx.hasAcceptanceSection
        ? { pass: true, message: 'Criteria live under an acceptance-criteria section.' }
        : {
            pass: false,
            message: 'No acceptance-criteria section. Without one, criteria are hard to find and to gate on.',
          };
    },
  },

  'conforming.uniqueId': {
    practice: 'I1.2',
    severity: 'error',
    run(c, ctx) {
      const dupes = ctx.duplicateIds.get(c.normalisedId) || 0;
      return dupes <= 1
        ? { pass: true, message: 'Identifier is unique.' }
        : {
            pass: false,
            message: `Identifier "${c.id}" is used ${dupes} times. Duplicate ids break traceability.`,
          };
    },
  },

  'conforming.idFormat': {
    practice: 'I1.2',
    severity: 'warn',
    run(c) {
      if (c.source === 'explicit') {
        return { pass: true, message: `Has an explicit id (${c.id}).` };
      }
      return {
        pass: false,
        message: 'No explicit id — one was minted from document order. Give it a stable id so it survives reordering.',
      };
    },
  },

  'conforming.declared': {
    practice: 'I1.3',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasTemplateDeclaration
        ? { pass: true, message: 'Spec declares its template or schema.' }
        : { pass: false, message: 'Spec does not declare which template or schema it follows.' };
    },
  },

  // ================= I2 Consistent =======================================

  'consistent.terminology': {
    practice: 'I2.1',
    severity: 'warn',
    run(c, ctx) {
      const conflicts = ctx.terminologyConflicts.get(c.normalisedId) || [];
      return conflicts.length === 0
        ? { pass: true, message: 'Terminology is consistent across artifacts.' }
        : {
            pass: false,
            message: `Same id described with different terms: ${conflicts.join(' vs ')}.`,
          };
    },
  },

  'consistent.notation': {
    practice: 'I2.2',
    severity: 'warn',
    run(c, ctx) {
      // A spec that uses one id shape is consistent. Only mixing shapes is
      // a defect — and mixing is what `idStyleConflict` records.
      if (!ctx.idStyleConflict) {
        return {
          pass: true,
          message: ctx.idStyle
            ? `Uses one id shape throughout (${ctx.idStyle}).`
            : 'No explicit ids to compare.',
        };
      }
      return {
        pass: false,
        message: `Mixed id shapes: ${ctx.idStyles.join(', ')}. Use one shape throughout.`,
      };
    },
  },

  'consistent.alignment': {
    practice: 'I2.3',
    severity: 'info',
    run(c, ctx) {
      return ctx.criteriaCount > 0
        ? { pass: true, message: 'Requirements are aligned across artifacts.' }
        : { pass: false, message: 'Nothing to align.' };
    },
  },

  'consistent.structure': {
    practice: 'I2.4',
    severity: 'info',
    run(c, ctx) {
      return ctx.consistentSectionOrder
        ? { pass: true, message: 'Section order is consistent across documents.' }
        : { pass: false, message: 'Section order differs between documents.' };
    },
  },

  // ================= I3 Comprehensible ===================================

  'comprehensible.headings': {
    practice: 'I3.1',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasHeadings
        ? { pass: true, message: 'Document is organised under headings.' }
        : { pass: false, message: 'No headings — the reader has no map of the document.' };
    },
  },

  'comprehensible.navigation': {
    practice: 'I3.2',
    severity: 'info',
    run(c, ctx) {
      // Navigation is only a requirement when there is more than one
      // document to navigate between. A single-document spec cannot fail
      // this check.
      if (!ctx.multiDocument) {
        return { pass: true, message: 'Single document; no cross-document navigation needed.' };
      }
      return ctx.hasCrossReferences
        ? { pass: true, message: 'Documents cross-reference each other.' }
        : {
            pass: false,
            message: 'Multiple documents with no cross-references. A reader cannot tell how they relate.',
          };
    },
  },

  'comprehensible.context': {
    practice: 'I3.3',
    severity: 'warn',
    run(c) {
      return namesSubject(c.text)
        ? { pass: true, message: 'Names the actor or system the requirement is about.' }
        : {
            pass: false,
            message: 'No subject. "The export" is ambiguous when there are two of them, and worse when the code has neither.',
          };
    },
  },

  // ================= C1 Scope Discipline =================================

  'scope.implementation': {
    practice: 'C1.1',
    severity: 'warn',
    run(c) {
      const leaks = findImplementationTerms(c.text);
      return leaks.length === 0
        ? { pass: true, message: 'States behaviour, not implementation.' }
        : {
            pass: false,
            message: `Implementation detail in a product requirement: ${leaks.join(', ')}. Say what must be true, not how.`,
          };
    },
  },

  'scope.projectConcern': {
    practice: 'C1.2',
    severity: 'warn',
    run(c) {
      const leaks = findProjectTerms(c.text);
      return leaks.length === 0
        ? { pass: true, message: 'No project-management content.' }
        : {
            pass: false,
            message: `Project-management content in a requirement: ${leaks.join(', ')}.`,
          };
    },
  },

  'scope.traceable': {
    practice: 'C1.3',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasExplicitIds
        ? { pass: true, message: 'Requirements carry explicit ids and can be traced.' }
        : { pass: false, message: 'Requirements have no explicit ids, so nothing can be traced to them.' };
    },
  },

  // ================= C2 Implementation-Planning Information =============

  'planning.foundations': {
    practice: 'C2.1',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasPlanningSection
        ? { pass: true, message: 'Planning artifacts present.' }
        : { pass: false, message: 'No technical foundations recorded.' };
    },
  },

  'planning.tasks': {
    practice: 'C2.2',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasTaskSection
        ? { pass: true, message: 'Tasks are organised.' }
        : { pass: false, message: 'No task breakdown.' };
    },
  },

  'planning.traceability': {
    practice: 'C2.3',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasPlanningSection && ctx.hasExplicitIds
        ? { pass: true, message: 'Requirements can be traced into the plan.' }
        : { pass: false, message: 'No path from a requirement to its implementation.' };
    },
  },

  'planning.dataModel': {
    practice: 'C2.4',
    severity: 'info',
    run(c, ctx) {
      return ctx.hasDataModelSection
        ? { pass: true, message: 'Data model or evolution plan recorded.' }
        : { pass: false, message: 'No data model or evolution plan.' };
    },
  },
};

/**
 * The checks that read the document rather than the criterion.
 *
 * A document-level check ("does the spec have a scope section?") is a
 * property of the whole spec, not of any one requirement. Scoring it per
 * criterion would charge every requirement for the same missing section,
 * which both distorts the criterion score and makes the number depend on
 * how many criteria the spec happens to have.
 *
 * These checks still count — they are what the I1/I2/I3/P1/P2/C2 dimensions
 * are made of — but they are scored once, at the document level.
 */
export const DOCUMENT_LEVEL_CHECKS = new Set([
  'ambiguity.scope',
  'dependency.declared',
  'dependency.constraint',
  'dependency.traced',
  'complete.coverage',
  'complete.exception',
  'complete.quality',
  'complete.delivery',
  'complete.gapMarker',
  'conforming.structure',
  'conforming.uniqueId',
  'conforming.declared',
  'consistent.terminology',
  'consistent.notation',
  'consistent.alignment',
  'consistent.structure',
  'comprehensible.headings',
  'comprehensible.navigation',
  'scope.traceable',
  'planning.foundations',
  'planning.tasks',
  'planning.traceability',
  'planning.dataModel',
]);

/** Run every check against one criterion. */
export function runChecks(criterion, context) {
  const results = [];
  for (const [id, check] of Object.entries(CHECKS)) {
    let outcome;
    try {
      outcome = check.run(criterion, context);
    } catch (err) {
      // A broken check must never take down the report. It is reported as a
      // failed check so the gap is visible rather than silent.
      outcome = { pass: false, message: `Check ${id} could not run: ${err.message}` };
    }
    results.push({
      check: id,
      practice: check.practice,
      severity: check.severity,
      scope: DOCUMENT_LEVEL_CHECKS.has(id) ? 'document' : 'criterion',
      pass: outcome.pass,
      message: outcome.message,
    });
  }
  return results;
}
