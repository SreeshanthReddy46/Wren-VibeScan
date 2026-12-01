

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export type Category =
  | "secret"
  | "auth"
  | "database"
  | "configuration"
  | "dependency";

export interface CodeLocation {
  filePath: string;
  startLine: number;
  endLine: number;
  startColumn?: number;
  endColumn?: number;
  snippet?: string;
}

export interface SuggestedFix {
  description: string;
  replacementCode: string;
  diff?: string;
}

export type ReviewStatus = "actionable" | "needs_review";

export interface Finding {
  id: string;
  ruleId: string;
  category: Category;
  severity: Severity;
  title: string;
  message: string;
  plainEnglishExplanation: string;
  location: CodeLocation;
  fix: SuggestedFix;
  cwe?: string;
  owaspCategory?: string;
  isAiGeneratedPattern?: boolean;
  confidence?: number;
  reviewStatus?: ReviewStatus;
}

export interface ScanSummary {
  totalFindings: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
  filesScanned: number;
  scanDurationMs: number;
  completedAt: string;
}

export interface ScanResult {
  scanId: string;
  targetPath: string;
  timestamp: string;
  summary: ScanSummary;
  findings: Finding[];
  engineVersion: string;
  llmReasoningApplied?: boolean;
  llmReasoningNote?: string;
}

export type OutputFormat = "terminal" | "json" | "sarif" | "table";

export type ScanProgressEvent =
  | { stage: "discovery_start" }
  | { stage: "discovery_complete"; fileCount: number; durationMs: number }
  | { stage: "scan_file"; current: number; total: number; filePath: string }
  | { stage: "static_complete"; findingsCount: number; durationMs: number }
  | { stage: "reasoning_start"; candidateCount: number }
  | { stage: "investigation_start"; target: string; ruleId: string }
  | { stage: "investigation_step"; tool: string; inputSummary: string; outputSummary: string }
  | { stage: "investigation_verdict"; target: string; verdict: string; severity: Severity; explanation: string }
  | { stage: "reasoning_complete"; durationMs: number };

export interface ScanConfig {
  targetPath?: string;
  ignorePaths?: string[];
  ignoreRules?: string[];
  failOnSeverity?: Severity;
  format?: OutputFormat;
  enableLlmReasoning?: boolean;
  apiKey?: string;
  apiUrl?: string;
  outputFile?: string;
  llmTimeoutMs?: number;
  onProgress?: (event: ScanProgressEvent) => void;
}

export interface WrenUserConfig {
  apiKey?: string;
  apiUrl?: string;
  telemetryEnabled?: boolean;
  defaultFailSeverity?: Severity;
}

export interface HealthCheckResponse {
  status: "ok" | "degraded" | "unhealthy";
  timestamp: string;
  version: string;
  services: {
    database: "connected" | "disconnected" | "mock";
    cache: "connected" | "disconnected" | "mock";
  };
}

export interface ApiScanRequest {
  userId?: string;
  targetRepoName?: string;
  branch?: string;
  commitHash?: string;
  findings: Finding[];
  summary: ScanSummary;
}

export interface ApiScanResponse {
  success: boolean;
  scanId: string;
  dashboardUrl?: string;
}

export type ScanLifecycleStatus =
  | "queued"
  | "running"
  | "discovering"
  | "static_analysis"
  | "agent_investigating"
  | "verifying"
  | "completed"
  | "failed";

export interface ScanJobRequest {
  scanId?: string;
  userId?: string;
  targetPath?: string;
  repoName?: string;
  branch?: string;
  commitHash?: string;
  config?: ScanConfig;
  externalReport?: ApiScanRequest;
}

export interface ScanJobResponse {
  success: boolean;
  scanId: string;
  status: ScanLifecycleStatus;
  dashboardUrl: string;
  message?: string;
}

export interface ScanStepEvent {
  id: string;
  scanId: string;
  eventType:
    | "scan.started"
    | "finding.discovered"
    | "finding.verified"
    | "scan.completed"
    | "scan.failed";
  stage?: string;
  stepIndex?: number;
  message?: string;
  payload?: Record<string, unknown>;
  timestamp: string;
}

export type RemediationStatus =
  | "queued"
  | "generating_patch"
  | "syntax_verifying"
  | "pr_opened"
  | "failed";

export interface RemediationRequest {
  scanId: string;
  findingId: string;
  repoName?: string;
  branch?: string;
  targetPath?: string;
}

export interface RemediationResponse {
  success: boolean;
  remediationId: string;
  status: RemediationStatus;
  prUrl?: string;
  prNumber?: number;
  patchDiff?: string;
  message?: string;
}

export interface RepoRemediationSettings {
  repoName: string;
  installationId?: number;
  autoRemediateEnabled: boolean;
  minSeverity: Severity;
  branchPrefix?: string;
}

export type AgentTraceStep =
  | "planner"
  | "investigator"
  | "verifier"
  | "critic"
  | "reporter";

export interface CriticRubric {
  evidenceQuality: number;
  falsePositiveRisk: number;
  confidenceScore: number;
  critique: string;
}

export interface CriticEvaluationResult {
  rubric: CriticRubric;
  isOverruled: boolean;
  originalVerdict: string;
  finalVerdict: string;
  adjustedRationale: string;
}

export interface AgentTraceRecord {
  id: string;
  scanId: string;
  findingId?: string;
  step: AgentTraceStep;
  input: Record<string, unknown> | string;
  output: Record<string, unknown> | string;
  reasoning: string;
  confidenceScore?: number;
  rubric?: CriticRubric;
  durationMs: number;
  timestamp: string;
}

export interface CustomerAgentEvent {
  id: string;
  agentId: string;
  sessionId?: string;
  environment?: string;
  action: string;
  declaredIntent?: string;
  arguments: Record<string, unknown>;
  result?: {
    status: "success" | "error";
    outputSnippet?: string;
  };
  metadata?: Record<string, unknown>;
  timestamp: string;
}

export interface RuntimeRuleViolation {
  ruleId: string;
  ruleName: string;
  severity: Severity;
  category:
    | "destructive_action"
    | "privilege_escalation"
    | "credential_leak"
    | "pii_exposure"
    | "scope_violation";
  description: string;
  evidence: string;
  suggestedAction: string;
}

export interface RuntimeAlert {
  id: string;
  eventId: string;
  agentId: string;
  ruleId: string;
  ruleName: string;
  severity: Severity;
  category: RuntimeRuleViolation["category"];
  description: string;
  evidence: string;
  suggestedAction: string;
  status: "active" | "acknowledged" | "resolved";
  webhookSent: boolean;
  webhookStatus?: "delivered" | "failed" | "pending";
  createdAt: string;
}

export interface RuntimeWebhookConfig {
  id: string;
  projectId: string;
  url: string;
  secret: string;
  enabled: boolean;
  minSeverity: "all" | "high" | "critical";
  createdAt: string;
}

