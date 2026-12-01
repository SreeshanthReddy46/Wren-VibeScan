import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import {
  installPreCommitHook,
  uninstallPreCommitHook,
  runPreCommitGate,
  ExitCode,
} from "../../dist/index.js";

test("installPreCommitHook installs, preserves existing hooks, and uninstallPreCommitHook cleans up", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wren-hook-install-"));
  try {
    execFileSync("git", ["init"], { cwd: tempDir, stdio: "ignore" });

    const hookPath = path.join(tempDir, ".git", "hooks", "pre-commit");
    fs.writeFileSync(hookPath, "#!/bin/sh\necho custom-hook\n", "utf8");

    const res1 = installPreCommitHook(tempDir);
    assert.strictEqual(res1.installed, true);

    const content = fs.readFileSync(hookPath, "utf8");
    assert.ok(content.includes("echo custom-hook"));
    assert.ok(content.includes("wren-security hook run"));

    const res2 = installPreCommitHook(tempDir);
    assert.strictEqual(res2.installed, true);
    assert.strictEqual(fs.readFileSync(hookPath, "utf8"), content);

    const uninstall = uninstallPreCommitHook(tempDir);
    assert.strictEqual(uninstall.removed, true);
    const afterUninstall = fs.readFileSync(hookPath, "utf8");
    assert.ok(afterUninstall.includes("echo custom-hook"));
    assert.ok(!afterUninstall.includes("wren-security hook run"));
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test("runPreCommitGate blocks commits with critical findings and passes clean staged files", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wren-hook-gate-"));
  try {
    execFileSync("git", ["init"], { cwd: tempDir, stdio: "ignore" });
    execFileSync("git", ["config", "user.email", "test@example.com"], { cwd: tempDir, stdio: "ignore" });
    execFileSync("git", ["config", "user.name", "Test User"], { cwd: tempDir, stdio: "ignore" });

    const badFile = path.join(tempDir, "leak.ts");
    const fakeKey = "sk-" + "f".repeat(40);
    fs.writeFileSync(badFile, `export const apiKey = "${fakeKey}";\n`, "utf8");
    execFileSync("git", ["add", "leak.ts"], { cwd: tempDir, stdio: "ignore" });

    const blockedExit = await runPreCommitGate(tempDir);
    assert.strictEqual(blockedExit, ExitCode.VULNERABILITIES_FOUND);

    fs.writeFileSync(badFile, "export const apiKey = process.env.OPENAI_API_KEY;\n", "utf8");
    execFileSync("git", ["add", "leak.ts"], { cwd: tempDir, stdio: "ignore" });

    const passedExit = await runPreCommitGate(tempDir);
    assert.strictEqual(passedExit, ExitCode.SUCCESS);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
