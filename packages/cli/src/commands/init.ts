import * as fs from "fs";
import * as path from "path";
import { logger } from "../utils/logger";
import pc from "picocolors";

export interface InitCommandOptions {
  agent?: boolean;
  targetDir?: string;
  editor?: "cursor" | "claude" | "all";
}

const DEFAULT_IGNORE_STORE = {
  version: "1.0.0",
  ignores: [
    {
      id: "ign-fixtures",
      ruleId: "*",
      filePath: "fixtures/**",
      reason: "Test fixture mock code",
      ignoredAt: new Date().toISOString(),
    },
    {
      id: "ign-mocks",
      ruleId: "*",
      filePath: "__mocks__/**",
      reason: "Mock utilities",
      ignoredAt: new Date().toISOString(),
    },
  ],
};

const DEFAULT_WRENRC = {
  $schema: "https://wren.dev/schema.json",
  version: "3.0.0",
  failOn: "critical",
  ignoreRules: [],
  ignorePaths: ["fixtures/**", "**/*.mock.*"],
};

const WREN_MCP_SERVER_ENTRY = {
  command: "npx",
  args: ["-y", "wren-security", "mcp"],
};

const WREN_AGENT_RULES_BODY = `## Wren Security Verification

Before finishing any coding task, run Wren security checks on your changes:

1. Call \`wren_scan_diff\` (or \`wren_scan_file\` on files you wrote or edited).
2. If any findings are reported, call \`wren_explain\` with the \`finding_id\` to inspect the reasoning and suggested fix.
3. Patch the vulnerability in code, then call \`wren_verify_fix\` with the \`finding_id\` until it reports resolved.
`;

const CURSOR_MDC_CONTENT = `---
description: Run Wren security verification before finishing any coding task
alwaysApply: true
---

${WREN_AGENT_RULES_BODY}`;

function mergeMcpJson(filePath: string): boolean {
  let existing: Record<string, unknown> = {};
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        existing = parsed as Record<string, unknown>;
      }
    } catch {
      existing = {};
    }
  }

  const servers =
    existing.mcpServers && typeof existing.mcpServers === "object" && !Array.isArray(existing.mcpServers)
      ? { ...(existing.mcpServers as Record<string, unknown>) }
      : {};

  if (servers.wren) {
    return false;
  }

  servers.wren = WREN_MCP_SERVER_ENTRY;
  const updated = { ...existing, mcpServers: servers };
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(updated, null, 2) + "\n", "utf8");
  return true;
}

function writeAgentRules(cwd: string, editor: "cursor" | "claude" | "all"): number {
  let count = 0;

  if (editor === "cursor" || editor === "all") {
    const cursorRulesPath = path.join(cwd, ".cursor", "rules", "wren-security.mdc");
    const cursorRulesDir = path.dirname(cursorRulesPath);
    if (!fs.existsSync(cursorRulesDir)) {
      fs.mkdirSync(cursorRulesDir, { recursive: true });
    }
    if (!fs.existsSync(cursorRulesPath)) {
      fs.writeFileSync(cursorRulesPath, CURSOR_MDC_CONTENT, "utf8");
      logger.success(`Created ${pc.cyan(".cursor/rules/wren-security.mdc")}`);
      count++;
    } else {
      logger.info(".cursor/rules/wren-security.mdc already exists, skipping.");
    }
  }

  if (editor === "claude" || editor === "all") {
    const claudeMdPath = path.join(cwd, "CLAUDE.md");
    if (fs.existsSync(claudeMdPath)) {
      const current = fs.readFileSync(claudeMdPath, "utf8");
      if (!current.includes("wren_scan_diff")) {
        const separator = current.endsWith("\n") ? "\n" : "\n\n";
        fs.writeFileSync(claudeMdPath, current + separator + WREN_AGENT_RULES_BODY, "utf8");
        logger.success(`Updated ${pc.cyan("CLAUDE.md")} with Wren verification rules`);
        count++;
      } else {
        logger.info("CLAUDE.md already includes Wren rules, skipping.");
      }
    } else {
      fs.writeFileSync(claudeMdPath, WREN_AGENT_RULES_BODY, "utf8");
      logger.success(`Created ${pc.cyan("CLAUDE.md")}`);
      count++;
    }
  }

  return count;
}

export function runInitCommand(options: InitCommandOptions = {}): void {
  const cwd = path.resolve(options.targetDir || process.cwd());
  const wrenDir = path.join(cwd, ".wren");
  const ignorePath = path.join(wrenDir, "ignore.json");
  const configPath = path.join(wrenDir, "config.json");

  let createdCount = 0;

  try {
    if (!fs.existsSync(wrenDir)) {
      fs.mkdirSync(wrenDir, { recursive: true });
    }

    if (!fs.existsSync(ignorePath)) {
      fs.writeFileSync(
        ignorePath,
        JSON.stringify(DEFAULT_IGNORE_STORE, null, 2),
        "utf8"
      );
      logger.success(`Created ${pc.cyan(".wren/ignore.json")}`);
      createdCount++;
    } else {
      logger.info(".wren/ignore.json already exists, skipping.");
    }

    if (!fs.existsSync(configPath)) {
      fs.writeFileSync(
        configPath,
        JSON.stringify(DEFAULT_WRENRC, null, 2),
        "utf8"
      );
      logger.success(`Created ${pc.cyan(".wren/config.json")}`);
      createdCount++;
    } else {
      logger.info(".wren/config.json already exists, skipping.");
    }

    if (options.agent) {
      const editor = options.editor ?? "all";

      if (editor === "cursor" || editor === "all") {
        const cursorMcpPath = path.join(cwd, ".cursor", "mcp.json");
        if (mergeMcpJson(cursorMcpPath)) {
          logger.success(`Configured MCP server in ${pc.cyan(".cursor/mcp.json")}`);
          createdCount++;
        } else {
          logger.info(".cursor/mcp.json already has Wren configured, skipping.");
        }
      }

      if (editor === "claude" || editor === "all") {
        const claudeMcpPath = path.join(cwd, ".mcp.json");
        if (mergeMcpJson(claudeMcpPath)) {
          logger.success(`Configured MCP server in ${pc.cyan(".mcp.json")}`);
          createdCount++;
        } else {
          logger.info(".mcp.json already has Wren configured, skipping.");
        }
      }

      createdCount += writeAgentRules(cwd, editor);
    }
  } catch (err: any) {
    if (err?.code === "EACCES" || err?.code === "EPERM") {
      logger.error(
        "Permission denied: Unable to create initialization files in current directory."
      );
    } else {
      logger.error(
        `Failed to initialize configuration: ${
          err?.message || String(err)
        }`
      );
    }
    return;
  }

  if (createdCount > 0) {
    if (options.agent) {
      console.log(
        pc.green(
          "\n🦅 Wren MCP agent setup complete! Your coding agent can now call wren_scan_file, wren_scan_diff, wren_explain, and wren_verify_fix."
        )
      );
    } else {
      console.log(
        pc.green(
          "\n🦅 Wren initialized successfully! Run 'wren-security check' to start scanning."
        )
      );
    }
  }
}
