import test from "node:test";
import assert from "node:assert/strict";
import {
  runAccuracyEvaluation,
  ADVERSARIAL_DATASET,
  DEFAULT_CONFIDENCE_THRESHOLD,
  applyConfidenceThreshold,
} from "../../dist/index.js";

test("adversarial evaluation with confidence threshold eliminates false positives on tricky clean files", async () => {
  const result = await runAccuracyEvaluation({
    snippets: ADVERSARIAL_DATASET,
    confidenceThreshold: DEFAULT_CONFIDENCE_THRESHOLD,
  });

  assert.strictEqual(result.overall.total, ADVERSARIAL_DATASET.length);
  assert.strictEqual(
    result.overall.falsePositives,
    0,
    `Expected 0 false positives on adversarial set, got ${result.overall.falsePositives}`
  );
  assert.strictEqual(
    result.overall.falseNegatives,
    0,
    `Expected 0 false negatives on adversarial set, got ${result.overall.falseNegatives}`
  );
  assert.strictEqual(result.overall.precision, 1);
  assert.strictEqual(result.overall.recall, 1);
});

test("applyConfidenceThreshold marks low-confidence findings as needs_review", () => {
  const sample = [
    {
      id: "f-low",
      ruleId: "WREN-AUTH-001",
      category: "auth" as const,
      severity: "high" as const,
      title: "Route Handler Missing Authentication Check",
      message: "Missing auth",
      plainEnglishExplanation: "No auth check",
      location: {
        filePath: "app/api/webhooks/stripe/route.ts",
        startLine: 5,
        endLine: 5,
        snippet: "export async function POST(req: Request) {",
      },
      fix: { description: "Add auth", replacementCode: "await auth();" },
    },
  ];

  const contentMap = new Map([
    ["app/api/webhooks/stripe/route.ts", "stripe.webhooks.constructEvent(body, sig, secret);"],
  ]);
  const evaluated = applyConfidenceThreshold(sample, DEFAULT_CONFIDENCE_THRESHOLD, contentMap);
  assert.strictEqual(evaluated[0].reviewStatus, "needs_review");
  assert.ok((evaluated[0].confidence ?? 1) < DEFAULT_CONFIDENCE_THRESHOLD);
});
