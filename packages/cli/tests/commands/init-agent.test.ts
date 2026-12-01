import test from "node:test";
import assert from "node:assert/strict";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { runInitCommand } from "../../dist/index.js";

test("runInitCommand --agent writes MCP configs and agent rules and preserves existing servers", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wren-init-agent-"));
  try {
    fs.writeFileSync(
      path.join(tempDir, ".mcp.json"),
      JSON.stringify({ mcpServers: { other: { command: "echo", args: ["hi"] } } }, null, 2),
      "utf8"
    );

    runInitCommand({ agent: true, targetDir: tempDir });

    assert.ok(fs.existsSync(path.join(tempDir, ".wren", "ignore.json")));
    assert.ok(fs.existsSync(path.join(tempDir, ".wren", "config.json")));

    const claudeMcp = JSON.parse(fs.readFileSync(path.join(tempDir, ".mcp.json"), "utf8"));
    assert.ok(claudeMcp.mcpServers.other);
    assert.strictEqual(claudeMcp.mcpServers.wren.command, "npx");
    assert.deepStrictEqual(claudeMcp.mcpServers.wren.args, ["-y", "wren-security", "mcp"]);

    const cursorMcp = JSON.parse(
      fs.readFileSync(path.join(tempDir, ".cursor", "mcp.json"), "utf8")
    );
    assert.strictEqual(cursorMcp.mcpServers.wren.command, "npx");

    const cursorRule = fs.readFileSync(
      path.join(tempDir, ".cursor", "rules", "wren-security.mdc"),
      "utf8"
    );
    assert.ok(cursorRule.includes("wren_scan_diff"));
    assert.ok(cursorRule.includes("wren_verify_fix"));

    const claudeMd = fs.readFileSync(path.join(tempDir, "CLAUDE.md"), "utf8");
    assert.ok(claudeMd.includes("wren_scan_diff"));

    runInitCommand({ agent: true, targetDir: tempDir });
    const claudeMdAfter = fs.readFileSync(path.join(tempDir, "CLAUDE.md"), "utf8");
    assert.strictEqual(claudeMdAfter, claudeMd);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
