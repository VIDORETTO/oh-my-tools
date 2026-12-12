export { createCatalog } from "./catalog.ts";
export type { Catalog, CapabilityOrigin, CatalogStatus, CreateCatalogOptions, FindItem, FindQuery, FindResult, ShowLevel, ShownCapability, ShowProvenance } from "./catalog.ts";
export { SHOW_LEVELS } from "./show.ts";
export type { CapabilityUsage, UsageCommand } from "./extract/usage.ts";
export { FindItemSchema, FindResultSchema } from "./index/search.ts";
export type { Embedder } from "./index/vector.ts";
export { OmtError, isOmtError } from "./errors.ts";
export type { OmtErrorCode, OmtErrorOptions } from "./errors.ts";
export { resolveCatalogPaths } from "./config/config.ts";
export { AVAILABLE_SOURCES, DEFAULT_CONFIG, FORK_POLICIES, formatConfig, hiddenOrigins, loadConfig, mergeToolkits, parseRepoName, saveConfig } from "./config/sources.ts";
export type { OmtConfig, SourceChoice, SourceKey } from "./config/sources.ts";
export type { CatalogOptions, CatalogPaths } from "./config/config.ts";
export { resolveDataDir, APP_DIR_NAME } from "./config/paths.ts";
export type { DataDirInput } from "./config/paths.ts";
export { Store, KNOWN_SCHEMA_VERSION } from "./store/store.ts";
export type { StoreOpenOptions } from "./store/store.ts";
export { registerSource, registeredSources, unregisterSource } from "./sources/registry.ts";
export type { Credential, CredentialProvider } from "./sources/credentials.ts";
export type {
  ChangeHint,
  FileContent,
  FileRequest,
  RepoPage,
  RepoRef,
  RepoRelation,
  SourceAdapter,
  SourceRepo,
  SourceUsage,
  TreeEntry,
  TreeResult,
} from "./sources/adapter.ts";
export { MODELS_DIR, SYNC_LOCK_FILE } from "./catalog.ts";
export { DEFAULT_SYNC_CONFIG, SyncEngine } from "./sync/engine.ts";
export type { SyncConfig, SyncEngineOptions, SyncRunOptions } from "./sync/engine.ts";
export { DEFAULT_SYNC_BUDGET, MAX_RATE_WAIT_MS } from "./sync/budget.ts";
export type { RateWait, StopReason, SyncBudget } from "./sync/budget.ts";
export { LOCK_STALE_MS, acquireSyncLock } from "./sync/lock.ts";
export type { LockInfo, LockOptions, SyncLock } from "./sync/lock.ts";
export type { ForkPolicy } from "./sync/reconcile.ts";
export type { SyncMode, SyncReport, SyncStopInfo } from "./sync/report.ts";
export type { PendingWork } from "./status.ts";
export { loadGolden, parseGolden } from "./eval/golden.ts";
export type { GoldenLang, GoldenQuery, GoldenSet } from "./eval/golden.ts";
export { computeMetrics, RECALL_K } from "./eval/metrics.ts";
export type { EvalCase, EvalFailure, EvalMetrics } from "./eval/metrics.ts";
export { EVAL_LIMIT, runEval } from "./eval/run.ts";
export type { EvalBreach, EvalMetricName, EvalResult, EvalTarget, EvalThresholds } from "./eval/run.ts";
export { estimateTokens, formatCompact, formatFindText } from "./recommend/format.ts";
export type { CompactOptions } from "./recommend/format.ts";
export { HOOK_MAX_ITEMS, HOOK_MAX_TOKENS, MIN_SCORE, REJECTED_COOLDOWN_MS, SUGGESTION_COOLDOWN_MS, formatHookContext, selectSuggestions, wantsSuggestion } from "./recommend/gate.ts";
export type { GateInput } from "./recommend/gate.ts";
export { appendAudit } from "./audit/audit.ts";
export type { AuditEntry, AuditOptions } from "./audit/audit.ts";
export { normalizeRemote, resolveProject } from "./project.ts";
export type { Project } from "./project.ts";
export { EVENT_TYPES, FEEDBACK_TEXT_MAX, createFeedback } from "./feedback/index.ts";
export type { EventType, Feedback, FeedbackEvent, FeedbackOptions, ListEventsFilter, Note, RecordEventInput } from "./feedback/index.ts";
export { createPreferenceStore, globalPreferencesPath, projectPreferencesPath, PREFERENCES_FILE, PROJECT_DIR } from "./preferences/store.ts";
export type { AddResult, PreferenceStore, PreferenceStoreOptions } from "./preferences/store.ts";
export {
  BOOST_MAX,
  BOOST_MIN,
  DEFAULT_BOOST_WEIGHT,
  DEFAULT_PROACTIVITY,
  NewPreferenceSchema,
  PREFERENCE_KINDS,
  PREFERENCE_ORIGINS,
  PreferenceSchema,
  PROACTIVITY_LEVELS,
  describePreference,
  describeTarget,
} from "./preferences/schema.ts";
export type { NewPreference, Preference, PreferenceKind, ProactivityLevel, Target } from "./preferences/schema.ts";
export { resolvePreferences, scopeKind } from "./preferences/precedence.ts";
export type { EffectivePreferences, PreferenceExplanation, ScopeKind } from "./preferences/precedence.ts";
export { formatPreferences } from "./preferences/toml.ts";
export { applyPreferences, matchesTarget } from "./recommend/rerank.ts";
export type { ItemMeta } from "./recommend/rerank.ts";
export type { FindContext } from "./catalog.ts";
