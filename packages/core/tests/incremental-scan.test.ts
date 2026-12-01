import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {
  scanSingleFile,
  scanFilesIncremental,
  scanGitDiff,
  verifyFindingFix,
  getCachedFinding,
  loadFileHashCache,
} from "../dist/index.js";

test("scanSingleFile detects findings and caches by file hash in .wren/cache", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wren-inc-cache-"));
  try {
    const filePath = path.join(tempDir, "secrets.ts");
    const fakeKey = "sk-" + "a".repeat(40);
    fs.writeFileSync(filePath, `export const key = "${fakeKey}";\n`, "utf8");

    const first = await scanSingleFile(filePath, { targetDir: tempDir });
    assert.strictEqual(first.filesScanned, 1);
    assert.strictEqual(first.cacheHits, 0);
    assert.strictEqual(first.cacheMisses, 1);
    assert.strictEqual(first.timedOut, false);
    assert.ok(first.findings.length >= 1);

    const cache = loadFileHashCache(tempDir);
    assert.ok(cache["secrets.ts"]);

    const cachedFinding = getCachedFinding(tempDir, first.findings[0].id);
    assert.ok(cachedFinding);
    assert.strictEqual(cachedFinding.ruleId, first.findings[0].ruleId);

    const second = await scanSingleFile(filePath, { targetDir: tempDir });
    assert.strictEqual(second.cacheHits, 1);
    assert.strictEqual(second.cacheMisses, 0);
    assert.strictEqual(second.findings.length, first.findings.length);

    fs.writeFileSync(filePath, "export const key = process.env.OPENAI_API_KEY;\n", "utf8");
    const third = await scanSingleFile(filePath, { targetDir: tempDir });
    assert.strictEqual(third.cacheHits, 0);
    assert.strictEqual(third.cacheMisses, 1);
    assert.strictEqual(third.findings.length, 0);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("verifyFindingFix returns still failing before patch and resolved after patch", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wren-verify-fix-"));
  try {
    const routeDir = path.join(tempDir, "app", "api", "users", "[id]");
    fs.mkdirSync(routeDir, { recursive: true });
    const routeFile = path.join(routeDir, "route.ts");

    fs.writeFileSync(
      routeFile,
      `export async function DELETE() {\n  return new Response("deleted");\n}\n`,
      "utf8"
    );

    const scanRes = await scanSingleFile(routeFile, { targetDir: tempDir });
    const authFinding = scanRes.findings.find((f) => f.ruleId === "WREN-AUTH-001");
    assert.ok(authFinding, "Expected WREN-AUTH-001 finding");

    const beforeFix = await verifyFindingFix(tempDir, authFinding.id);
    assert.strictEqual(beforeFix.found, true);
    assert.strictEqual(beforeFix.resolved, false);
    assert.ok(beforeFix.reason.includes("Still failing"));

    fs.writeFileSync(
      routeFile,
      `export async function DELETE() {\n  const session = await auth();\n  if (!session) return new Response("Unauthorized", { status: 401 });\n  return new Response("deleted");\n}\n`,
      "utf8"
    );

    const afterFix = await verifyFindingFix(tempDir, authFinding.id);
    assert.strictEqual(afterFix.found, true);
    assert.strictEqual(afterFix.resolved, true);
    assert.ok(afterFix.reason.includes("Resolved"));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("scanGitDiff scans only uncommitted changes in a git repository", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wren-git-diff-"));
  try {
    execFileSync("git", ["init"], { cwd: tempDir, stdio: "ignore" });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: tempDir, stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: tempDir, stdio: "ignore" });

    const committedFile = path.join(tempDir, "committed.ts");
    const fakeKey = "sk-" + "b".repeat(40);
    fs.writeFileSync(committedFile, `export const oldKey = "${fakeKey}";\n`, "utf8");
    execFileSync("git", ["add", "committed.ts"], { cwd: tempDir, stdio: "ignore" });
    execFileSync("git", ["commit", "-m", "initial"], { cwd: tempDir, stdio: "ignore" });

    const cleanDiff = await scanGitDiff(tempDir);
    assert.strictEqual(cleanDiff.filesScanned, 0);
    assert.strictEqual(cleanDiff.findings.length, 0);

    const dirtyFile = path.join(tempDir, "dirty.ts");
    const fakeKey2 = "sk-" + "c".repeat(40);
    fs.writeFileSync(dirtyFile, `export const newKey = "${fakeKey2}";\n`, "utf8");

    const dirtyDiff = await scanGitDiff(tempDir);
    assert.strictEqual(dirtyDiff.filesScanned, 1);
    assert.ok(dirtyDiff.findings.some((f) => f.location.filePath === "dirty.ts"));
    assert.ok(!dirtyDiff.findings.some((f) => f.location.filePath === "committed.ts"));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("scanFilesIncremental enforces hard timeout and returns partial result", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wren-timeout-"));
  try {
    const filePath = path.join(tempDir, "sample.ts");
    fs.writeFileSync(filePath, "export const ok = true;\n", "utf8");

    const res = await scanFilesIncremental(tempDir, [filePath], { timeoutMs: 0 });
    assert.strictEqual(res.timedOut, true);
    assert.strictEqual(res.filesScanned, 0);
    assert.deepStrictEqual(res.findings, []);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
