import React from "react";
import { Box, Text } from "ink";
import type { McpToolEvent } from "../mcp/events";

export interface LiveMcpViewProps {
  targetDir: string;
  events: McpToolEvent[];
}

function getStatusBadge(status: McpToolEvent["status"]): { symbol: string; color: string } {
  switch (status) {
    case "completed":
      return { symbol: "✔", color: "green" };
    case "started":
      return { symbol: "⠋", color: "cyan" };
    case "timed_out":
      return { symbol: "⏱", color: "yellow" };
    case "error":
      return { symbol: "✖", color: "red" };
  }
}

export function LiveMcpView({ targetDir, events }: LiveMcpViewProps) {
  return (
    <Box flexDirection="column" padding={1}>
      <Box borderStyle="round" borderColor="cyan" paddingX={1} justifyContent="space-between">
        <Text bold color="cyan">
          🦅 Wren 3.0 — Live Agent Activity (Read-Only)
        </Text>
        <Text dimColor>{targetDir}</Text>
      </Box>

      <Box flexDirection="column" marginTop={1}>
        {events.length === 0 ? (
          <Box paddingX={1}>
            <Text dimColor>
              Waiting for MCP agent requests (wren_scan_file, wren_scan_diff, wren_explain, wren_verify_fix)...
            </Text>
          </Box>
        ) : (
          events.map((evt, idx) => {
            const badge = getStatusBadge(evt.status);
            const durationText = evt.durationMs !== undefined ? ` (${evt.durationMs}ms)` : "";
            return (
              <Box key={`${evt.id}-${idx}`} paddingX={1} gap={1}>
                <Text color={badge.color}>{badge.symbol}</Text>
                <Text bold color="white">
                  {evt.tool}
                </Text>
                <Text dimColor>{evt.summary}</Text>
                {durationText ? <Text dimColor>{durationText}</Text> : null}
              </Box>
            );
          })
        )}
      </Box>

      <Box marginTop={1} paddingX={1}>
        <Text dimColor>Read-only monitor · Watching .wren/mcp-events.jsonl · Press Ctrl+C to exit</Text>
      </Box>
    </Box>
  );
}
