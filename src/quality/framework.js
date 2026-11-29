/**
 * The EPIC specification-quality framework.
 *
 * EPIC (Claudino et al., arXiv:2610.07534) groups 40 specification practices
 * into ten quality dimensions and four categories:
 *
 *   Expressive       (E) — say enough to be acted on
 *   Precise          (P) — say exactly one thing, with its assumptions
 *   Interpretable    (I) — say it in a shape everyone agrees on
 *   Compartmentalized (C) — separate what from how
 *
 * Seven dimensions are named in ISO/IEC/IEEE 29148:2018 §5.2.5–5.2.7
 * (Unambiguous, Singular, Verifiable, Conforming, Complete, Consistent,
 * Comprehensible). Three adapt the standard for spec-driven development:
 * Dependency Control (from Feasible), Scope Discipline, and
 * Implementation-Planning Information.
 *
 * This module is data, not logic: the checks live in `./checks.js`. Keeping
 * the framework separate means the checks can be re-weighted or extended
 * without touching the vocabulary, and the reference stays auditable against
 * the published framework.
 *
 * Dimension weight reflects how hard the dimension is to satisfy by accident.
 * A criterion that merely *looks* verifiable is cheap to fake, so a weight
 * would be misleading; weights reflect how much a defect in the dimension
 * actually costs the reader of the spec.
 */

/** The four EPIC categories. */
export const CATEGORIES = {
  E: 'Expressive',
  P: 'Precise',
  I: 'Interpretable',
  C: 'Compartmentalized',
};

/**
 * The ten quality dimensions.
 *
 * `iso` is the ISO/IEC/IEEE 29148:2018 clause the dimension is grounded in,
 * or null for the three that adapt the standard for SDD.
 *
 * `weight` is the dimension's share of the overall score. It sums to 1.
 */
export const DIMENSIONS = [
  {
    code: 'E1',
    category: 'E',
    name: 'Unambiguous',
    tagline: 'No silent guessing',
    def: 'A requirement is stated so that it can be interpreted in only one way.',
    iso: '5.2.5',
    weight: 0.12,
  },
  {
    code: 'E2',
    category: 'E',
    name: 'Singular',
    tagline: 'One idea per line',
    def: 'Each requirement expresses one capability, characteristic, constraint, or quality, so it can be implemented, traced, and verified on its own.',
    iso: '5.2.5',
    weight: 0.1,
  },
  {
    code: 'E3',
    category: 'E',
    name: 'Verifiable',
    tagline: 'Provably done, not just claimed',
    def: 'The artifacts connect each expected outcome to the evidence used to decide whether it has been achieved.',
    iso: '5.2.5',
    weight: 0.16,
  },
  {
    code: 'P1',
    category: 'P',
    name: 'Dependency Control',
    tagline: 'Nothing assumed, nothing hidden',
    def: 'Assumptions, dependencies, and constraints that must hold for requirements to be realized are explicit and connected to the work they affect.',
    iso: '5.2.5 (adapted from Feasible)',
    weight: 0.09,
  },
  {
    code: 'P2',
    category: 'P',
    name: 'Complete',
    tagline: "Nothing important left unsaid",
    def: "The artifact set accounts for the requirements within the feature's stated scope, and makes remaining gaps visible.",
    iso: '5.2.6',
    weight: 0.15,
  },
  {
    code: 'I1',
    category: 'I',
    name: 'Conforming',
    tagline: 'One shape, followed everywhere',
    def: 'Artifacts adhere to an applicable template, schema, or set of document and identifier conventions.',
    iso: '5.2.5',
    weight: 0.07,
  },
  {
    code: 'I2',
    category: 'I',
    name: 'Consistent',
    tagline: 'Same rules, every artifact',
    def: 'Terms, identifiers, and statements agree within and across artifacts.',
    iso: '5.2.6',
    weight: 0.1,
  },
  {
    code: 'I3',
    category: 'I',
    name: 'Comprehensible',
    tagline: 'Findable, not just present',
    def: 'The artifact set provides the context and navigation needed to interpret individual requirements as parts of a coherent product.',
    iso: '5.2.6',
    weight: 0.06,
  },
  {
    code: 'C1',
    category: 'C',
    name: 'Scope Discipline',
    tagline: 'What, not how',
    def: 'Product specifications distinguish required behavior and product constraints from discretionary design choices and project-management content.',
    iso: null,
    weight: 0.08,
  },
  {
    code: 'C2',
    category: 'C',
    name: 'Implementation-Planning Information',
    tagline: 'A real path to built',
    def: 'Supporting plan and task artifacts record how the work will be implemented.',
    iso: null,
    weight: 0.07,
  },
];

/**
 * The 40 practices, grouped by the dimension they serve.
 *
 * `checks` lists the ids of the individual checks in `./checks.js` that
 * contribute to this dimension. A practice with no automated check is still
 * listed: the tool reports what it can verify and says plainly what it
 * cannot, rather than pretending the whole framework is machine-checkable.
 */
export const PRACTICES = [
  // ---- E1 Unambiguous ----------------------------------------------------
  { id: 'E1.1', dim: 'E1', name: 'Explicit Clarification-Seeking', checks: ['ambiguity.marked'] },
  { id: 'E1.2', dim: 'E1', name: 'Quantified / Measurable Requirements', checks: ['ambiguity.quantified'] },
  { id: 'E1.3', dim: 'E1', name: 'Bounded Vocabulary & Enumerated Definitions', checks: ['ambiguity.vagueTerm'] },
  { id: 'E1.4', dim: 'E1', name: 'Normative & Structural Consistency', checks: ['ambiguity.modality'] },
  { id: 'E1.5', dim: 'E1', name: 'Explicit Scope & Verification Boundaries', checks: ['ambiguity.scope'] },

  // ---- E2 Singular -------------------------------------------------------
  { id: 'E2.1', dim: 'E2', name: 'Atomic Functional & Behavioral Statements', checks: ['singular.compound'] },
  { id: 'E2.2', dim: 'E2', name: 'Singular Architecture & Design Facts', checks: ['singular.designFact'] },
  { id: 'E2.3', dim: 'E2', name: 'Isolated Risk, Assumption, Edge-Case & Constraint Entries', checks: ['singular.mixedEdges'] },
  { id: 'E2.4', dim: 'E2', name: 'Singular Definitional, Scenario & Relational Statements', checks: ['singular.scenario'] },
  { id: 'E2.5', dim: 'E2', name: 'Singular Security & Privacy Properties', checks: ['singular.security'] },

  // ---- E3 Verifiable -----------------------------------------------------
  { id: 'E3.1', dim: 'E3', name: 'Verification Criteria & Measurable Outcomes', checks: ['verifiable.criteria'] },
  { id: 'E3.2', dim: 'E3', name: 'Verification Scenarios & Validation Methods', checks: ['verifiable.scenario'] },
  { id: 'E3.3', dim: 'E3', name: 'Comprehensive Verification Coverage', checks: ['verifiable.negativeCase', 'verifiable.boundary'] },
  { id: 'E3.4', dim: 'E3', name: 'Verification Completion & Readiness', checks: ['verifiable.claim'] },

  // ---- P1 Dependency Control --------------------------------------------
  { id: 'P1.1', dim: 'P1', name: 'Declared Assumptions & Dependencies', checks: ['dependency.declared'] },
  { id: 'P1.2', dim: 'P1', name: 'Explicit Constraint & Scope Boundaries', checks: ['dependency.constraint'] },
  { id: 'P1.3', dim: 'P1', name: 'Requirement/Task-Level Dependency & Risk Traceability', checks: ['dependency.traced'] },
  { id: 'P1.4', dim: 'P1', name: 'Dependency Verification & Failure-Mode Handling', checks: ['dependency.failureMode'] },

  // ---- P2 Complete -------------------------------------------------------
  { id: 'P2.1', dim: 'P2', name: 'Functional and User Requirement Coverage', checks: ['complete.coverage'] },
  { id: 'P2.2', dim: 'P2', name: 'Exceptional Behavior & Scope Definition', checks: ['complete.exception'] },
  { id: 'P2.3', dim: 'P2', name: 'Technical, Operational & Quality Constraints', checks: ['complete.quality'] },
  { id: 'P2.4', dim: 'P2', name: 'Dependency & Delivery Planning', checks: ['complete.delivery'] },
  { id: 'P2.5', dim: 'P2', name: 'Specification Completeness Management', checks: ['complete.gapMarker'] },

  // ---- I1 Conforming -----------------------------------------------------
  { id: 'I1.1', dim: 'I1', name: 'Standardized Document Structure', checks: ['conforming.structure'] },
  { id: 'I1.2', dim: 'I1', name: 'Stable, Unique Requirement Identifiers', checks: ['conforming.uniqueId', 'conforming.idFormat'] },
  { id: 'I1.3', dim: 'I1', name: 'Explicit Template Declaration & Enforcement', checks: ['conforming.declared'] },

  // ---- I2 Consistent -----------------------------------------------------
  { id: 'I2.1', dim: 'I2', name: 'Standardized Terminology & Concept Definitions', checks: ['consistent.terminology'] },
  { id: 'I2.2', dim: 'I2', name: 'Uniform Identifiers & Notation', checks: ['consistent.notation'] },
  { id: 'I2.3', dim: 'I2', name: 'Cross-Artifact Alignment & Traceability', checks: ['consistent.alignment'] },
  { id: 'I2.4', dim: 'I2', name: 'Consistent Organizational Structure', checks: ['consistent.structure'] },

  // ---- I3 Comprehensible -------------------------------------------------
  { id: 'I3.1', dim: 'I3', name: 'Structured Document Organization', checks: ['comprehensible.headings'] },
  { id: 'I3.2', dim: 'I3', name: 'Cross-Document Context & Navigation', checks: ['comprehensible.navigation'] },
  { id: 'I3.3', dim: 'I3', name: 'Comprehension Support', checks: ['comprehensible.context'] },

  // ---- C1 Scope Discipline ----------------------------------------------
  { id: 'C1.1', dim: 'C1', name: 'Behavioral Product Specification', checks: ['scope.implementation'] },
  { id: 'C1.2', dim: 'C1', name: 'Separation of Product & Project Concerns', checks: ['scope.projectConcern'] },
  { id: 'C1.3', dim: 'C1', name: 'Traceable Transition to Implementation', checks: ['scope.traceable'] },

  // ---- C2 Implementation-Planning Information ----------------------------
  { id: 'C2.1', dim: 'C2', name: 'Technical Context & Implementation Foundations', checks: ['planning.foundations'] },
  { id: 'C2.2', dim: 'C2', name: 'Implementation Planning & Task Organization', checks: ['planning.tasks'] },
  { id: 'C2.3', dim: 'C2', name: 'Requirements-to-Implementation Traceability', checks: ['planning.traceability'] },
  { id: 'C2.4', dim: 'C2', name: 'Implementation Data Models & Evolution Planning', checks: ['planning.dataModel'] },
];

/** Dimension lookup by code. */
export const DIMENSION_BY_CODE = new Map(DIMENSIONS.map((d) => [d.code, d]));

/** Practice lookup by id. */
export const PRACTICE_BY_ID = new Map(PRACTICES.map((p) => [p.id, p]));

/**
 * Checks that cannot be verified from the spec text alone, and are therefore
 * reported as "not checked" rather than silently passing.
 *
 * The original coverage tool made a worse mistake: it reported a number for
 * something it had not actually measured. A quality score that quietly
 * omits half its dimensions is the same failure in a new costume.
 */
export const MANUAL_PRACTICES = ['C2.2', 'C2.4'];
