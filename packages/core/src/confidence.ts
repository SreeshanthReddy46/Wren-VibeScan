import type { Finding } from "@wren/shared-types";

export const DEFAULT_CONFIDENCE_THRESHOLD = 0.75;

const PLACEHOLDER_PATTERN =
  /(?:example|placeholder|dummy|fake|mock|sample|your[_-]?api[_-]?key|do[_-]?not[_-]?use|1234567890|abcdef|xxxx)/i;

const TEST_PATH_PATTERN = /(?:^|\/)(?:tests?|__tests__|__mocks__|fixtures?|spec)(?:\/|$)|\.(?:test|spec)\.[jt]sx?$/i;

const COMMENT_LINE_PATTERN = /^\s*(?:\/\/|\/\*|\*|#|--)/;

const WEBHOOK_OR_PUBLIC_ROUTE_PATTERN = /(?:webhook|callback|health|ping|public)/i;

const CUSTOM_AUTH_PATTERN =
  /(?:verifyJwt|verifyToken|verifySignature|constructEvent|checkPermission|isAuthenticated|authorize|requirePermission|withAuth|validateSession|getToken)/i;

export function computeFindingConfidence(finding: Finding, fileContent?: string): number {
  const filePath = finding.location.filePath.replace(/\\/g, "/");
  const snippet = finding.location.snippet ?? "";

  let confidence = 0.85;

  if (finding.ruleId.startsWith("WREN-SEC-")) {
    confidence = 0.95;
  } else if (finding.ruleId === "WREN-AUTH-001") {
    confidence = 0.85;
  } else if (finding.severity === "critical") {
    confidence = 0.9;
  } else if (finding.severity === "high") {
    confidence = 0.82;
  } else {
    confidence = 0.75;
  }

  if (TEST_PATH_PATTERN.test(filePath)) {
    confidence -= 0.4;
  }

  if (COMMENT_LINE_PATTERN.test(snippet)) {
    confidence -= 0.45;
  }

  if (PLACEHOLDER_PATTERN.test(snippet)) {
    confidence -= 0.4;
  }

  if (finding.ruleId === "WREN-AUTH-001") {
    if (WEBHOOK_OR_PUBLIC_ROUTE_PATTERN.test(filePath)) {
      confidence -= 0.35;
    }
    if (fileContent && CUSTOM_AUTH_PATTERN.test(fileContent)) {
      confidence -= 0.35;
    }
  }

  if (finding.ruleId === "WREN-AUTH-002" && fileContent) {
    if (/["'][^"']*service_role[^"']*["']/.test(snippet) && !/createClient|process\.env/i.test(snippet)) {
      confidence -= 0.35;
    }
  }

  return Math.max(0.05, Math.min(0.99, Number(confidence.toFixed(2))));
}

export function applyConfidenceThreshold(
  findings: Finding[],
  threshold: number = DEFAULT_CONFIDENCE_THRESHOLD,
  fileContentByPath?: Map<string, string>
): Finding[] {
  return findings.map((finding) => {
    const normalizedPath = finding.location.filePath.replace(/\\/g, "/");
    const content = fileContentByPath?.get(normalizedPath);
    const confidence = finding.confidence ?? computeFindingConfidence(finding, content);
    const reviewStatus = confidence >= threshold ? "actionable" : "needs_review";
    return {
      ...finding,
      confidence,
      reviewStatus,
    };
  });
}
