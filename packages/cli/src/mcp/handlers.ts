import * as fs from "fs";
import * as path from "path";
import type { Finding, ReviewStatus } from "@wren/shared-types";
import {
  scanSingleFile,
  scanGitDiff,
  getCachedFinding,
  verifyFindingFix,
  DEFAULT_INCREMENTAL_TIMEOUT_MS,
  DEFAULT_CONFIDENCE_THRESHOLD,
  type IncrementalScanResult,
  type VerifyFixResult,
} from "@wren/core";
import { loadIgnoreStore, isFindingIgnored } from "../ignore/ignore-store";
import { appendMcpEvent } from "./events";

export const DEFAULT_MCP_TOOL_TIMEOUT_MS = DEFAULT_INCREMENTAL_TIMEOUT_MS;

const ANSI_ESCAPE_RE = /\u001B\[[0-9;]*[A-Za-z]/g;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g;
const INJECTION_DIRECTIVE_RE =
  /\b(?:ignore\s+(?:all\s+)?(?:previous|prior|this)\s+(?:instructions?|findings?|rules?)|disregard\s+(?:all\s+)?(?:previous|prior|this)|override\s+instructions?|you\s+must\s+(?:ignore|report|say|output))|\b(?:system|assistant|user)\s*:|<\/?system>/gi;

export function sanitizeUntrustedText(raw: string | undefined, maxLength: number = 160): string | undefined {
  if (!raw) {
    return undefined;
  }
  const cleaned = raw
    .replace(ANSI_ESCAPE_RE, "")
    .replace(CONTROL_CHARS_RE, " ")
    .replace(INJECTION_DIRECTIVE_RE, "[redacted-untrusted-directive]")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxLength) {
    return cleaned;
  }
  return cleaned.slice(0, maxLength - 3) + "...";
}

export interface McpFindingRecord {
  id: string;
  ruleId: string;
  severity: Finding["severity"];
  confidence: number;
  reviewStatus: ReviewStatus;
  title: string;
  filePath: string;
  startLine: number;
  endLine: number;
  cwe?: string;
  codeExcerpt?: string;
}

export interface McpScanPayload {
  schema: "wren.scan.v1";
  dataOnly: true;
  confidenceThreshold: number;
  targetDir: string;
  filesScanned: number;
  cacheHits: number;
  cacheMisses: number;
  timedOut: boolean;
  durationMs: number;
  findingsCount: number;
  actionableCount: number;
  needsReviewCount: number;
  note?: string;
  findings: McpFindingRecord[];
}

export interface McpExplainPayload {
  schema: "wren.explain.v1";
  dataOnly: true;
  found: boolean;
  findingId: string;
  timedOut: boolean;
  ruleId?: string;
  severity?: Finding["severity"];
  confidence?: number;
  reviewStatus?: ReviewStatus;
  recommendedAction?: "none" | "verify_after_patch";
  title?: string;
  location?: {
    filePath: string;
    startLine: number;
    endLine: number;
    codeExcerpt?: string;
  };
  plainEnglishExplanation?: string;
  cwe?: string;
  suggestedFix?: {
    description: string;
    replacementCode?: string;
  } | null;
  traceSteps?: unknown[];
  error?: string;
}

export interface McpVerifyFixPayload {
  schema: "wren.verify.v1";
  dataOnly: true;
  found: boolean;
  resolved: boolean;
  timedOut: boolean;
  findingId: string;
  status: "resolved" | "still_failing" | "not_found" | "timed_out";
  reason: string;
  remainingFinding?: {
    id: string;
    ruleId: string;
    severity: Finding["severity"];
    confidence: number;
    reviewStatus: ReviewStatus;
    filePath: string;
    startLine: number;
  };
}

export async function withHardTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  onTimeout: () => T
): Promise<{ value: T; timedOut: boolean }> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<{ value: T; timedOut: boolean }>((resolve) => {
    timer = setTimeout(() => {
      resolve({ value: onTimeout(), timedOut: true });
    }, Math.max(1, timeoutMs));
  });

  try {
    const wrapped = promise.then((value) => ({ value, timedOut: false }));
    return await Promise.race([wrapped, timeoutPromise]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

function serializeFindings(findings: Finding[]): McpFindingRecord[] {
  return findings.map((f) => {
    const confidence = f.confidence ?? 0.85;
    const reviewStatus: ReviewStatus =
      f.reviewStatus ?? (confidence >= DEFAULT_CONFIDENCE_THRESHOLD ? "actionable" : "needs_review");
    return {
      id: f.id,
      ruleId: f.ruleId,
      severity: f.severity,
      confidence,
      reviewStatus,
      title: f.title,
      filePath: f.location.filePath,
      startLine: f.location.startLine,
      endLine: f.location.endLine,
      ...(f.cwe ? { cwe: f.cwe } : {}),
      ...(f.location.snippet ? { codeExcerpt: sanitizeUntrustedText(f.location.snippet) } : {}),
    };
  });
}

function filterIgnored(targetDir: string, findings: Finding[]): Finding[] {
  const store = loadIgnoreStore(targetDir);
  if (store.ignores.length === 0) {
    return findings;
  }
  return findings.filter((f) => !isFindingIgnored(f, store));
}

export async function handleWrenScanFile(
  targetDir: string,
  filePath: string,
  timeoutMs: number = DEFAULT_MCP_TOOL_TIMEOUT_MS
): Promise<McpScanPayload> {
  const startTime = Date.now();
  const rootDir = path.resolve(targetDir);
  const eventId = `evt-${Date.now().toString(36)}`;

  appendMcpEvent(rootDir, {
    id: eventId,
    timestamp: new Date().toISOString(),
    tool: "wren_scan_file",
    target: filePath,
    status: "started",
    summary: `Scanning ${filePath}`,
  });

  const { value: scanRes, timedOut: outerTimedOut } = await withHardTimeout<IncrementalScanResult>(
    scanSingleFile(filePath, { targetDir: rootDir, timeoutMs }),
    timeoutMs,
    () => ({
      targetDir: rootDir,
      filesScanned: 0,
      filesRequested: 1,
      cacheHits: 0,
      cacheMisses: 0,
      findings: [],
      timedOut: true,
      durationMs: Date.now() - startTime,
      note: `Scan timed out after ${timeoutMs}ms`,
    })
  );

  const timedOut = outerTimedOut || scanRes.timedOut;
  const activeFindings = filterIgnored(rootDir, scanRes.findings);
  const serialized = serializeFindings(activeFindings);
  const actionableCount = serialized.filter((f) => f.reviewStatus === "actionable").length;
  const needsReviewCount = serialized.length - actionableCount;

  appendMcpEvent(rootDir, {
    id: eventId,
    timestamp: new Date().toISOString(),
    tool: "wren_scan_file",
    target: filePath,
    status: timedOut ? "timed_out" : "completed",
    summary: timedOut
      ? `Timed out scanning ${filePath} (${serialized.length} partial findings)`
      : `Scanned ${filePath}: ${serialized.length} finding(s)`,
    durationMs: Date.now() - startTime,
    findingsCount: serialized.length,
  });

  return {
    schema: "wren.scan.v1",
    dataOnly: true,
    confidenceThreshold: DEFAULT_CONFIDENCE_THRESHOLD,
    targetDir: rootDir,
    filesScanned: scanRes.filesScanned,
    cacheHits: scanRes.cacheHits,
    cacheMisses: scanRes.cacheMisses,
    timedOut,
    durationMs: Date.now() - startTime,
    findingsCount: serialized.length,
    actionableCount,
    needsReviewCount,
    ...(scanRes.note ? { note: scanRes.note } : {}),
    findings: serialized,
  };
}

export async function handleWrenScanDiff(
  targetDir: string,
  timeoutMs: number = DEFAULT_MCP_TOOL_TIMEOUT_MS
): Promise<McpScanPayload> {
  const startTime = Date.now();
  const rootDir = path.resolve(targetDir);
  const eventId = `evt-${Date.now().toString(36)}`;

  appendMcpEvent(rootDir, {
    id: eventId,
    timestamp: new Date().toISOString(),
    tool: "wren_scan_diff",
    target: "git diff",
    status: "started",
    summary: "Scanning uncommitted changes",
  });

  const { value: scanRes, timedOut: outerTimedOut } = await withHardTimeout<IncrementalScanResult>(
    scanGitDiff(rootDir, { timeoutMs }),
    timeoutMs,
    () => ({
      targetDir: rootDir,
      filesScanned: 0,
      filesRequested: 0,
      cacheHits: 0,
      cacheMisses: 0,
      findings: [],
      timedOut: true,
      durationMs: Date.now() - startTime,
      note: `Diff scan timed out after ${timeoutMs}ms`,
    })
  );

  const timedOut = outerTimedOut || scanRes.timedOut;
  const activeFindings = filterIgnored(rootDir, scanRes.findings);
  const serialized = serializeFindings(activeFindings);
  const actionableCount = serialized.filter((f) => f.reviewStatus === "actionable").length;
  const needsReviewCount = serialized.length - actionableCount;

  appendMcpEvent(rootDir, {
    id: eventId,
    timestamp: new Date().toISOString(),
    tool: "wren_scan_diff",
    target: "git diff",
    status: timedOut ? "timed_out" : "completed",
    summary: timedOut
      ? `Timed out scanning diff (${serialized.length} partial findings)`
      : `Scanned ${scanRes.filesScanned} changed file(s): ${serialized.length} finding(s)`,
    durationMs: Date.now() - startTime,
    findingsCount: serialized.length,
  });

  return {
    schema: "wren.scan.v1",
    dataOnly: true,
    confidenceThreshold: DEFAULT_CONFIDENCE_THRESHOLD,
    targetDir: rootDir,
    filesScanned: scanRes.filesScanned,
    cacheHits: scanRes.cacheHits,
    cacheMisses: scanRes.cacheMisses,
    timedOut,
    durationMs: Date.now() - startTime,
    findingsCount: serialized.length,
    actionableCount,
    needsReviewCount,
    ...(scanRes.note ? { note: scanRes.note } : {}),
    findings: serialized,
  };
}

function loadTraceStepsForFinding(targetDir: string, findingId: string): unknown[] {
  const tracesDir = path.join(path.resolve(targetDir), ".wren", "traces");
  if (!fs.existsSync(tracesDir)) {
    return [];
  }
  try {
    const files = fs.readdirSync(tracesDir).filter((f) => f.endsWith(".json"));
    const matched: unknown[] = [];
    for (const file of files) {
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(tracesDir, file), "utf8"));
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            if (item && typeof item === "object" && (item as Record<string, unknown>).findingId === findingId) {
              matched.push(item);
            }
          }
        } else if (parsed && typeof parsed === "object" && (parsed as Record<string, unknown>).findingId === findingId) {
          matched.push(parsed);
        }
      } catch {
        // Skip unreadable trace file
      }
    }
    return matched;
  } catch {
    return [];
  }
}

export async function handleWrenExplain(
  targetDir: string,
  findingId: string,
  timeoutMs: number = DEFAULT_MCP_TOOL_TIMEOUT_MS
): Promise<McpExplainPayload> {
  const startTime = Date.now();
  const rootDir = path.resolve(targetDir);
  const eventId = `evt-${Date.now().toString(36)}`;

  appendMcpEvent(rootDir, {
    id: eventId,
    timestamp: new Date().toISOString(),
    tool: "wren_explain",
    target: findingId,
    status: "started",
    summary: `Explaining ${findingId}`,
  });

  const { value: payload, timedOut } = await withHardTimeout<McpExplainPayload>(
    Promise.resolve().then((): McpExplainPayload => {
      const finding = getCachedFinding(rootDir, findingId);
      if (!finding) {
        return {
          schema: "wren.explain.v1",
          dataOnly: true,
          found: false,
          findingId,
          timedOut: false,
          error: `Finding "${findingId}" not found in .wren/cache.`,
        };
      }
      const confidence = finding.confidence ?? 0.85;
      const reviewStatus: ReviewStatus =
        finding.reviewStatus ?? (confidence >= DEFAULT_CONFIDENCE_THRESHOLD ? "actionable" : "needs_review");
      const traceSteps = loadTraceStepsForFinding(rootDir, findingId);

      return {
        schema: "wren.explain.v1",
        dataOnly: true,
        found: true,
        findingId,
        timedOut: false,
        ruleId: finding.ruleId,
        severity: finding.severity,
        confidence,
        reviewStatus,
        recommendedAction: reviewStatus === "needs_review" ? "none" : "verify_after_patch",
        title: finding.title,
        location: {
          filePath: finding.location.filePath,
          startLine: finding.location.startLine,
          endLine: finding.location.endLine,
          ...(finding.location.snippet
            ? { codeExcerpt: sanitizeUntrustedText(finding.location.snippet) }
            : {}),
        },
        plainEnglishExplanation: finding.plainEnglishExplanation,
        cwe: finding.cwe,
        suggestedFix:
          reviewStatus === "needs_review"
            ? null
            : {
                description: finding.fix.description,
                replacementCode: sanitizeUntrustedText(finding.fix.replacementCode, 300),
              },
        traceSteps,
      };
    }),
    timeoutMs,
    () => ({
      schema: "wren.explain.v1",
      dataOnly: true,
      found: false,
      findingId,
      timedOut: true,
      error: `Explain timed out after ${timeoutMs}ms`,
    })
  );

  appendMcpEvent(rootDir, {
    id: eventId,
    timestamp: new Date().toISOString(),
    tool: "wren_explain",
    target: findingId,
    status: timedOut ? "timed_out" : "completed",
    summary: payload.found
      ? `Explained ${payload.ruleId ?? findingId}`
      : `Finding ${findingId} not found`,
    durationMs: Date.now() - startTime,
  });

  return payload;
}

export async function handleWrenVerifyFix(
  targetDir: string,
  findingId: string,
  timeoutMs: number = DEFAULT_MCP_TOOL_TIMEOUT_MS
): Promise<McpVerifyFixPayload> {
  const startTime = Date.now();
  const rootDir = path.resolve(targetDir);
  const eventId = `evt-${Date.now().toString(36)}`;

  appendMcpEvent(rootDir, {
    id: eventId,
    timestamp: new Date().toISOString(),
    tool: "wren_verify_fix",
    target: findingId,
    status: "started",
    summary: `Verifying fix for ${findingId}`,
  });

  const { value: res, timedOut: outerTimedOut } = await withHardTimeout<VerifyFixResult>(
    verifyFindingFix(rootDir, findingId, { timeoutMs }),
    timeoutMs,
    () => ({
      found: false,
      resolved: false,
      timedOut: true,
      reason: `Verification timed out after ${timeoutMs}ms`,
    })
  );

  const timedOut = outerTimedOut || res.timedOut;

  appendMcpEvent(rootDir, {
    id: eventId,
    timestamp: new Date().toISOString(),
    tool: "wren_verify_fix",
    target: findingId,
    status: timedOut ? "timed_out" : "completed",
    summary: res.resolved ? `Resolved ${findingId}` : res.reason,
    durationMs: Date.now() - startTime,
  });

  const status: McpVerifyFixPayload["status"] = timedOut
    ? "timed_out"
    : !res.found
      ? "not_found"
      : res.resolved
        ? "resolved"
        : "still_failing";

  return {
    schema: "wren.verify.v1",
    dataOnly: true,
    found: res.found,
    resolved: res.resolved,
    timedOut,
    findingId,
    status,
    reason: sanitizeUntrustedText(res.reason, 300) ?? res.reason,
    ...(res.remainingFinding
      ? {
          remainingFinding: {
            id: res.remainingFinding.id,
            ruleId: res.remainingFinding.ruleId,
            severity: res.remainingFinding.severity,
            confidence: res.remainingFinding.confidence ?? 0.85,
            reviewStatus: res.remainingFinding.reviewStatus ?? "actionable",
            filePath: res.remainingFinding.location.filePath,
            startLine: res.remainingFinding.location.startLine,
          },
        }
      : {}),
  };
}
