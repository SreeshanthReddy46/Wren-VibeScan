import * as fs from "fs";
import * as path from "path";

export interface McpToolEvent {
  id: string;
  timestamp: string;
  tool: string;
  target?: string;
  status: "started" | "completed" | "timed_out" | "error";
  summary: string;
  durationMs?: number;
  findingsCount?: number;
}

export function getMcpEventsFilePath(targetDir: string = "."): string {
  return path.join(path.resolve(targetDir), ".wren", "mcp-events.jsonl");
}

export function appendMcpEvent(targetDir: string, event: McpToolEvent): void {
  try {
    const filePath = getMcpEventsFilePath(targetDir);
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.appendFileSync(filePath, JSON.stringify(event) + "\n", "utf8");
  } catch {
    // Never break MCP stdio server on telemetry log failure
  }
}

export function readRecentMcpEvents(targetDir: string = ".", limit: number = 50): McpToolEvent[] {
  const filePath = getMcpEventsFilePath(targetDir);
  if (!fs.existsSync(filePath)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const parsed: McpToolEvent[] = [];
    for (const line of lines.slice(-limit)) {
      try {
        parsed.push(JSON.parse(line) as McpToolEvent);
      } catch {
        // Skip malformed lines
      }
    }
    return parsed;
  } catch {
    return [];
  }
}
