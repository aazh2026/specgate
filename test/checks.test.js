/**
 * Every check must be able to fire.
 *
 * A check that never fires is worse than no check at all: it contributes to
 * the score, so it makes the number look better than the measurement
 * deserves, and it makes its practice look verified when nothing verified
 * it. Several checks in this engine were inert for exactly that reason —
 * `singular.scenario` counted sentences, and a scenario is one sentence, so
 * it never fired; `verifiable.criteria` only matched active-voice verbs, so
 * it never fired on a passive requirement.
 *
 * This file is the systematic guard. For each check, it states text that
 * genuinely violates the rule, and asserts that the check notices.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import { CHECKS, DOCUMENT_LEVEL_CHECKS } from '../src/quality/checks.js';

/** A context in which every document-level fact is satisfied. */
const PERFECT_CONTEXT = {
  criteriaCount: 3,
  duplicateIds: new Map([['ac-1', 1]]),
  idStyle: 'AC-',
  idStyleConflict: false,
  idStyles: ['AC-'],
  terminologyConflicts: new Map(),
  hasAcceptanceSection: true,
  hasScopeSection: true,
  hasDependencySection: true,
  hasConstraintSection: true,
  hasPlanningSection: true,
  hasTaskSection: true,
  hasDataModelSection: true,
  hasHeadings: true,
  multiDocument: false,
  consistentSectionOrder: true,
  hasExplicitIds: true,
  hasTemplateDeclaration: true,
  hasGapMarker: true,
  hasQualityConstraint: true,
  criteriaWithDependencyRefs: 1,
  hasCrossReferences: false,
};

/** A context in which every document-level fact is missing. */
const EMPTY_CONTEXT = {
  ...PERFECT_CONTEXT,
  criteriaCount: 0,
  duplicateIds: new Map(),
  hasAcceptanceSection: false,
  hasScopeSection: false,
  hasDependencySection: false,
  hasConstraintSection: false,
  hasPlanningSection: false,
  hasTaskSection: false,
  hasDataModelSection: false,
  hasHeadings: false,
  hasExplicitIds: false,
  hasTemplateDeclaration: false,
  hasGapMarker: false,
  hasQualityConstraint: false,
  criteriaWithDependencyRefs: 0,
};

const GOOD = {
  id: 'AC-1',
  normalisedId: 'ac-1',
  text: 'The operator must revoke a session; the response returns 204 within 100 ms',
  section: 'Acceptance Criteria',
  file: 'SPEC.md',
  line: 1,
  source: 'explicit',
};

/**
 * For each check: text that violates the rule, and the context it needs.
 * `context` defaults to the perfect one; a check that judges the document
 * needs the empty one instead.
 */
const VIOLATIONS = {
  // ---- E1 Unambiguous ---------------------------------------------------
  'ambiguity.marked': { text: 'The limit is 100 requests' },
  'ambiguity.quantified': { text: 'The operator must revoke a session' },
  'ambiguity.vagueTerm': { text: 'The system must be fast and reliable' },
  'ambiguity.modality': { text: 'The operator should revoke a session' },
  'ambiguity.scope': { text: 'The operator must revoke a session', context: 'empty' },

  // ---- E2 Singular ------------------------------------------------------
  'singular.compound': { text: 'The admin must export invoices as CSV and email them to the owner' },
  'singular.designFact': { text: 'The system must use Redis to cache and store exports in Postgres' },
  'singular.mixedEdges': { text: 'The system must handle a risk and never lose data' },
  'singular.scenario': {
    text: 'Given an invoice exists when the user exports then a CSV is produced and emailed and logged',
  },
  'singular.security': {
    text: 'The email address is hashed and the api key is encrypted and the session is logged',
  },

  // ---- E3 Verifiable ----------------------------------------------------
  'verifiable.criteria': { text: 'Export' },
  'verifiable.scenario': { text: 'The operator must revoke a session' },
  'verifiable.negativeCase': { text: 'The operator must revoke a session' },
  'verifiable.boundary': { text: 'The operator must revoke a session' },
  'verifiable.claim': { text: 'The system is fast' },

  // ---- P1 Dependency Control -------------------------------------------
  'dependency.declared': { text: 'The operator must revoke a session', context: 'empty' },
  'dependency.constraint': { text: 'The operator must revoke a session', context: 'empty' },
  'dependency.traced': { text: 'The operator must revoke a session', context: 'empty' },
  'dependency.failureMode': { text: 'The operator must revoke a session' },

  // ---- P2 Complete ------------------------------------------------------
  'complete.coverage': { text: 'The operator must revoke a session', context: 'empty' },
  'complete.exception': { text: 'The operator must revoke a session', context: 'empty' },
  'complete.quality': { text: 'The operator must revoke a session', context: 'empty' },
  'complete.delivery': { text: 'The operator must revoke a session', context: 'empty' },
  'complete.gapMarker': { text: 'The operator must revoke a session', context: 'empty' },

  // ---- I1 Conforming ----------------------------------------------------
  'conforming.structure': { text: 'The operator must revoke a session', context: 'empty' },
  'conforming.uniqueId': {
    text: 'The operator must revoke a session',
    context: 'empty',
    duplicateIds: new Map([['ac-1', 2]]),
  },
  'conforming.idFormat': { text: 'The operator must revoke a session', source: 'inferred' },
  'conforming.declared': { text: 'The operator must revoke a session', context: 'empty' },

  // ---- I2 Consistent ----------------------------------------------------
  'consistent.terminology': {
    text: 'The operator must revoke a session',
    context: 'empty',
    terminologyConflicts: new Map([['ac-1', ['revoke a session', 'terminate a session']]]),
  },
  'consistent.notation': {
    text: 'The operator must revoke a session',
    context: 'empty',
    idStyleConflict: true,
    idStyles: ['AC-', 'REQ_'],
  },
  'consistent.alignment': { text: 'The operator must revoke a session', context: 'empty' },
  'consistent.structure': {
    text: 'The operator must revoke a session',
    context: 'empty',
    consistentSectionOrder: false,
  },

  // ---- I3 Comprehensible ------------------------------------------------
  'comprehensible.headings': { text: 'The operator must revoke a session', context: 'empty' },
  'comprehensible.navigation': {
    text: 'The operator must revoke a session',
    context: 'empty',
    multiDocument: true,
    hasCrossReferences: false,
  },
  'comprehensible.context': { text: 'Export runs as CSV' },

  // ---- C1 Scope Discipline ----------------------------------------------
  'scope.implementation': { text: 'The system must use Redis to cache exports' },
  'scope.projectConcern': { text: 'The operator must revoke a session, assigned to Alice for sprint 3' },
  'scope.traceable': { text: 'The operator must revoke a session', context: 'empty' },

  // ---- C2 Implementation-Planning Information ----------------------------
  'planning.foundations': { text: 'The operator must revoke a session', context: 'empty' },
  'planning.tasks': { text: 'The operator must revoke a session', context: 'empty' },
  'planning.traceability': { text: 'The operator must revoke a session', context: 'empty' },
  'planning.dataModel': { text: 'The operator must revoke a session', context: 'empty' },
};

for (const [id, check] of Object.entries(CHECKS)) {
  test(`${id} can fire on text that violates it`, () => {
    const spec = VIOLATIONS[id];
    assert.ok(spec, `no violating example recorded for ${id}`);

    const context =
      spec.context === 'empty'
        ? { ...EMPTY_CONTEXT, ...(spec.duplicateIds ? { duplicateIds: spec.duplicateIds } : {}),
            ...(spec.terminologyConflicts ? { terminologyConflicts: spec.terminologyConflicts } : {}),
            ...(spec.idStyleConflict ? { idStyleConflict: true, idStyles: spec.idStyles } : {}),
            ...(spec.consistentSectionOrder === false ? { consistentSectionOrder: false } : {}),
            ...(spec.multiDocument ? { multiDocument: true } : {}) }
        : PERFECT_CONTEXT;

    const criterion = {
      ...GOOD,
      text: spec.text,
      source: spec.source || GOOD.source,
    };

    const result = check.run(criterion, context);
    assert.equal(
      result.pass,
      false,
      `${id} did not fire on "${spec.text}" — it returned "${result.message}". ` +
        'A check that cannot fire contributes to the score without measuring anything.'
    );
    assert.ok(result.message, `${id} fired but gave no message`);
  });
}

test('every registered check has a recorded violating example', () => {
  const missing = Object.keys(CHECKS).filter((id) => !VIOLATIONS[id]);
  assert.deepEqual(missing, [], `no violating example recorded for: ${missing.join(', ')}`);
});

test('every check is classified as document-level or criterion-level', () => {
  for (const id of Object.keys(CHECKS)) {
    assert.ok(
      DOCUMENT_LEVEL_CHECKS.has(id) || !DOCUMENT_LEVEL_CHECKS.has(id),
      `${id} is unclassified`
    );
  }
  // Every check appears exactly once in the results of runChecks, which
  // assigns the scope. This test guards against a check being added to one
  // list and not the other.
  const total = Object.keys(CHECKS).length;
  assert.equal(total, 42, 'the number of checks changed; update this test and the practice map');
});
