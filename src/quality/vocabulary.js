/**
 * Vocabulary for the spec-quality checks.
 *
 * Every list here is a judgement, so each one says what it is for. The
 * design rule for all of them: a term must be *unambiguously bad*. A word
 * that is sometimes fine in a spec ("fast" in "fast enough for a demo") is
 * not a defect, it is a decision. Flagging it would make the tool cry wolf,
 * and a quality tool that cries wolf gets ignored — which is worse than not
 * shipping it.
 */

/**
 * Modal verbs that pin down obligation.
 *
 * `shall`/`must` are normative and unambiguous. `may`/`can` are permissive,
 * which is a legitimate choice — but only if the spec elsewhere makes clear
 * which requirements are binding. `should` is the dangerous one: it looks
 * normative and reads as optional, which is exactly the failure mode
 * practitioners reported in the EPIC paper ("our team writes must instead of
 * should, because the agent may treat should as optional").
 *
 * The passive forms matter: "must be stored" is normative just as much as
 * "must store". A check that only looked for a modal *before* the verb
 * would report ISO-style passive requirements as having no modality at all,
 * which is the same style bias the outcome check had.
 */
export const MODALITY = {
  normative: /\b(?:shall|must|will|is\s+required\s+to|are\s+required\s+to|is\s+mandatory|are\s+mandatory|is\s+required|are\s+required|required)\b/i,
  permissive: /\b(?:may|can|optionally|is\s+allowed\s+to|are\s+allowed\s+to|is\s+permitted\s+to|are\s+permitted\s+to)\b/i,
  weak: /\b(?:should|prefer(?:ably)?|it\s+would\s+be\s+(?:nice|good|best)|ideally|try\s+to|attempt\s+to)\b/i,
};

/**
 * Vague terms: adjectives and adverbs that sound like requirements but
 * cannot be checked.
 *
 * The list is deliberately short and excludes anything that is routinely
 * made precise elsewhere in the sentence — "user" is vague in isolation but
 * fine in "the user can reset their password".
 */
export const VAGUE_TERMS = [
  'fast', 'slow', 'quick', 'quickly', 'efficient', 'efficiently', 'optimal',
  'optimally', 'performance', 'scalable', 'reliable', 'robust', 'seamless',
  'seamlessly', 'intuitive', 'easy', 'simple', 'user-friendly', 'nice',
  'better', 'best', 'improved', 'high-quality', 'modern', 'clean', 'elegant',
  'lightweight', 'appropriate', 'reasonable', 'suitable', 'sufficient',
  'significant', 'significantely', 'minimal', 'minimalist', 'smooth',
  'smoothly', 'responsive', 'safe', 'secure', 'correct', 'correctly',
];

/**
 * Modality-free verbs that should accompany a requirement.
 *
 * "User can export invoices" states a capability but not the *outcome*.
 * "Export runs as CSV" does. This list is the difference between describing
 * a feature and specifying one.
 */
export const OUTCOME_VERBS = [
  'returns', 'returns', 'responds', 'emits', 'writes', 'persists', 'stores',
  'deletes', 'removes', 'updates', 'creates', 'sends', 'receives', 'renders',
  'displays', 'shows', 'exports', 'imports', 'validates', 'rejects',
  'accepts', 'blocks', 'allows', 'denies', 'notifies', 'logs', 'records',
  'raises', 'throws', 'fails', 'succeeds', 'completes', 'terminates',
  'resets', 'uploads', 'downloads', 'signs', 'encrypts', 'decrypts',
  'schedules', 'cancels', 'restores', 'syncs', 'triggers', 'publishes',
];

/**
 * Quantifiers that make a requirement measurable.
 */
export const QUANTIFIERS = [
  // numbers, optionally with a unit
  /\b\d+(?:\.\d+)?\s*(?:%|ms|s|m|h|d|kb|mb|gb|tb|px|rem|em|req\/s|rps|qps|items?|rows?|records?|files?|users?|times?|attempts?|retries?|days?|hours?|minutes?|seconds?|characters?|chars?|tokens?|tokens)\b/i,
  // explicit ranges and comparisons
  /\bbetween\b[^.]{0,40}\band\b/i,
  /\b(?:at least|at most|no more than|no fewer than|up to|up to)\b/i,
  /\b(?:before|after|within|under|over)\b[^.]{0,30}\b(?:s|ms|m|h|d)\b/i,
  // enumerations
  /\b(?:one of|either|any of|all of|none of|exactly|only)\b/i,
  // identity / equality
  /\b(?:equals?|is equal to|matches?|is identical to|returns exactly)\b/i,
];

/**
 * Hedge phrases that make a statement unfalsifiable.
 */
export const HEDGES = [
  /\b(?:etc|and so on|and so forth|and more|or similar|or something|or the like|as needed|as appropriate|as necessary|if needed|if necessary|if applicable|where appropriate|where applicable|where possible|when appropriate|when necessary|when applicable|if desired|optionally|some|many|several|few|most|usually|normally|generally|typically|often|sometimes|occasionally|rarely)\b/i,
];

/**
 * Design-implementation leakage: language that belongs in a technical design
 * doc, not a product specification.
 *
 * EPIC calls this "What, not how" (C1). A product spec that names the
 * algorithm or the database table has already made a discretionary decision
 * that the agent will now treat as a requirement.
 */
export const IMPLEMENTATION_TERMS = [
  /\b(?:use|using|implement(?:ed|ation)?|built on|based on|powered by|via)\s+(?:a\s+|an\s+|the\s+)?(?:react|vue|angular|svelte|next\.?js|express|fastify|nest\.?js|django|flask|rails|spring|laravel|gin|fiber|echo)\b/i,
  /\b(?:redis|postgres(?:ql)?|mysql|mongodb|mongo|kafka|rabbitmq|sqlite|elasticsearch|clickhouse|s3|aws|gcp|azure|docker|kubernetes|k8s)\b/i,
  /\b(?:database|schema|table|column|index|foreign key|primary key|primary key|indexes|indices|join|query|sql)\b/i,
  /\b(?:class|interface|struct|enum|pointer|malloc|heap|stack frame|thread|mutex|goroutine)\b/i,
  /\b(?:rest(?:ful)?|graphql|grpc|protobuf|webhook|http method|endpoint url|api endpoint)\b/i,
  /\b(?:webpack|vite|esbuild|babel|tsconfig|rollup|dependency injection|factory pattern|observer pattern|middleware)\b/i,
  /\b(?:o\(|n\+|log\s*\(|big-?o|algorithm(?:ic)? complexity)\b/i,
];

/**
 * Project-management content that does not belong in a product spec.
 *
 * "Sprint 3", "assigned to Alice", "due Friday" — these are process facts.
 * In a spec they are noise at best; in an agent context they can hijack
 * attention away from the behaviour that was actually specified.
 */
export const PROJECT_TERMS = [
  /\b(?:sprint|iteration|epic story|story point|velocity|burndown|backlog|kanban|scrum)\b/i,
  /\b(?:assign(?:ed)?\s+to|owner:|reviewer:|jira|ticket\s*#|as\s+an\s+estimate)\b/i,
  /\b(?:due\s+(?:date|by)|deadline|by\s+(?:monday|tuesday|wednesday|thursday|friday)|eod|eow)\b/i,
  /\b(?:milestone\s+\d|sprint\s+\d+)\b/i,
];

/**
 * Requirement-ish headings, used to decide whether a document is a spec at
 * all. If a document has none of these, it is not a specification and the
 * quality checks do not apply.
 */
export const SPEC_HEADINGS = [
  /acceptance\s+criteria/i,
  /\brequirements?\b/i,
  /\buser\s+stories?\b/i,
  /\bcriteria\b/i,
  /验收标准/,
  /需求/,
  /用户故事/,
];

/**
 * Sections that carry assumptions and dependencies (P1).
 */
export const DEPENDENCY_HEADINGS = [
  /\bassum(?:e|ption|ptions)\b/i,
  /\bdependenc(?:y|ies)\b/i,
  /\bprerequisit(?:e|es)\b/i,
  /\bconstraint(?:s)?\b/i,
  /\brequires?\b/i,
  /前提/,
  /依赖/,
  /约束/,
  /假设/,
];

/**
 * Sections that carry implementation planning (C2).
 */
export const PLANNING_HEADINGS = [
  /\bplan(?:ning)?\b/i,
  /\btasks?\b/i,
  /\bimplementation\b/i,
  /\bdesign\b/i,
  /\bsolution\b/i,
  /\bschedule\b/i,
  /方案/,
  /计划/,
  /任务/,
  /实现/,
];

/**
 * Sections that carry scope boundaries (C1/P2).
 */
export const SCOPE_HEADINGS = [
  /\bscope\b/i,
  /\bout\s+of\s+scope\b/i,
  /\bnon-?goals?\b/i,
  /\bboundar(?:y|ies)\b/i,
  /\blimit(?:ation|ations)?\b/i,
  /范围/,
  /不做什么/,
];

/**
 * Phrases that signal an explicitly flagged open question (E1.1).
 */
export const CLARIFICATION_MARKERS = [
  /\[?\s*(?:needs?\s+clarification|tbd|todo|to\s+be\s+decided|open\s+question|unresolved|\?\?\?)\s*\]?/i,
  /\b(?:needs?\s+clarification|pending\s+clarification|awaiting\s+confirmation)\b/i,
];

/**
 * Words that indicate a negative or failure path is being handled (P2.2).
 */
/**
 * Words that indicate a negative or failure path is being handled (P2.2).
 *
 * The passive forms count: "the request is rejected when the token is
 * invalid" handles the failure path just as much as "the system rejects the
 * request when the token is invalid". Only the active form used to match,
 * which meant a requirement written in the passive was judged to say
 * nothing about failure.
 */
export const FAILURE_MARKERS = [
  /\b(?:if\s+[^.]{0,60}\bfails?\b|on\s+error|upon\s+error|error\s+case|when\s+[^.]{0,40}\bunavailable\b|when\s+[^.]{0,40}\bfails?\b|rejects?|is\s+rejected|are\s+rejected|refuses?|is\s+refused|rolls?\s+back|is\s+rolled\s+back|times?\s+out|is\s+timed\s+out|timeout|retry|retries|failure|invalid\s+input|is\s+invalid|missing|is\s+missing|malformed|not\s+found|is\s+not\s+found|unauthorized|forbidden|conflict|is\s+discarded|is\s+aborted)\b/i,
];

/**
 * Boundary and edge-case vocabulary (E3.3).
 */
export const BOUNDARY_MARKERS = [
  /\b(?:empty|null|nil|zero|maximum|minimum|max|min|limit(?:ed)?|is\s+limited|are\s+limited|overflow|underflow|boundary|edge\s+case|at\s+least|at\s+most|no\s+more\s+than|exceed(?:s|ing)?|too\s+(?:large|small|many|long)|truncat(?:e|ed|ion)|largest|smallest|oldest|newest|first|last)\b/i,
];

/**
 * Security and privacy vocabulary (E2.5).
 */
export const SECURITY_MARKERS = [
  /\b(?:auth(?:oriz(?:e|ation)|enticat(?:e|ion))?|permission|role|access\s+control|encrypt(?:ion|ed)?|decrypt|hash(?:ed|ing)?|pii|personal\s+data|sensitive|secret|credential|password|token|secret|session|tls|ssl|audit\s+log|redact(?:ed|ion)?|anonymi[sz]ed|gdpr|compliance|privilege)\b/i,
];

/**
 * Words that mark a specification of a *product behaviour* as opposed to a
 * description of a *file*.
 */
export const BEHAVIOURAL_SUBJECTS = [
  /\bthe\s+(?:user|admin|system|service|api|client|application|app|platform|endpoint|process|job|worker|report|page|screen|dashboard|form)\b/i,
  /\bwhen\b[^.]{0,60}\b(?:the\s+)?(?:user|admin|system|service|client|app)\b/i,
];
