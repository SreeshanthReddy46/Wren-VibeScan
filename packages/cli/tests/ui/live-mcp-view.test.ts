import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { render } from "ink-testing-library";
import { LiveMcpView } from "../../dist/index.js";

test("LiveMcpView renders empty waiting state when no events exist", () => {
  const { lastFrame } = render(
    React.createElement(LiveMcpView, { targetDir: "/tmp/project", events: [] })
  );
  const frame = lastFrame() || "";
  assert.ok(frame.includes("Live Agent Activity (Read-Only)"));
  assert.ok(frame.includes("Waiting for MCP agent requests"));
});

test("LiveMcpView renders MCP tool events with status and summary", () => {
  const { lastFrame } = render(
    React.createElement(LiveMcpView, {
      targetDir: "/tmp/project",
      events: [
        {
          id: "evt-1",
          timestamp: new Date().toISOString(),
          tool: "wren_scan_diff",
          status: "completed",
          summary: "Scanned 2 changed file(s): 1 finding(s)",
          durationMs: 42,
        },
        {
          id: "evt-2",
          timestamp: new Date().toISOString(),
          tool: "wren_verify_fix",
          status: "timed_out",
          summary: "Verification timed out",
          durationMs: 20000,
        },
      ],
    })
  );
  const frame = lastFrame() || "";
  assert.ok(frame.includes("wren_scan_diff"));
  assert.ok(frame.includes("Scanned 2 changed file(s): 1 finding(s)"));
  assert.ok(frame.includes("wren_verify_fix"));
  assert.ok(frame.includes("42ms"));
});
