import * as path from "path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  DEFAULT_MCP_TOOL_TIMEOUT_MS,
  handleWrenScanFile,
  handleWrenScanDiff,
  handleWrenExplain,
  handleWrenVerifyFix,
} from "./handlers";

export interface McpServerOptions {
  targetDir?: string;
  timeoutMs?: number;
  version?: string;
}

export function createWrenMcpServer(options: McpServerOptions = {}): McpServer {
  const rootDir = path.resolve(options.targetDir || process.cwd());
  const timeoutMs = options.timeoutMs ?? DEFAULT_MCP_TOOL_TIMEOUT_MS;
  const version = options.version ?? "3.0.0";

  const server = new McpServer({
    name: "wren-security",
    version,
  });

  server.tool(
    "wren_scan_file",
    "Scan a single file the agent just wrote or edited for security vulnerabilities.",
    {
      path: z.string().describe("Relative or absolute path to the file to scan"),
    },
    async ({ path: filePath }) => {
      const result = await handleWrenScanFile(rootDir, filePath, timeoutMs);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.tool(
    "wren_scan_diff",
    "Scan only uncommitted git changes (staged, unstaged, and untracked files) for security vulnerabilities.",
    {},
    async () => {
      const result = await handleWrenScanDiff(rootDir, timeoutMs);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.tool(
    "wren_explain",
    "Return the security reasoning trace, explanation, and suggested fix for a finding ID.",
    {
      finding_id: z.string().describe("Finding ID returned by wren_scan_file or wren_scan_diff"),
    },
    async ({ finding_id }) => {
      const result = await handleWrenExplain(rootDir, finding_id, timeoutMs);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  server.tool(
    "wren_verify_fix",
    "Re-check a finding after patching the file to confirm whether the vulnerability is resolved.",
    {
      finding_id: z.string().describe("Finding ID to re-verify after applying a patch"),
    },
    async ({ finding_id }) => {
      const result = await handleWrenVerifyFix(rootDir, finding_id, timeoutMs);
      return {
        content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      };
    }
  );

  return server;
}

export async function startMcpServer(options: McpServerOptions = {}): Promise<void> {
  const server = createWrenMcpServer(options);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
