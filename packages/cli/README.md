<div align="center">

# 🦅 wren-security

### **The independent security judge for AI coding agents & modern terminals.**

Scan uncommitted diffs in milliseconds, verify agent patches over MCP, and block critical leaks at commit time.

[![npm version](https://img.shields.io/npm/v/wren-security.svg?style=flat-square&color=0284c7)](https://www.npmjs.com/package/wren-security)
[![Node Version](https://img.shields.io/node/v/wren-security.svg?style=flat-square&color=0369a1)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8.svg?style=flat-square)](https://opensource.org/licenses/MIT)

[Install](#-install) · [Agent Setup](#-1-minute-mcp-setup) · [MCP Tools](#-mcp-tools) · [CLI Reference](#-cli-reference) · [CI & Hooks](#-pre-commit--ci)

</div>

---

## 🚀 Install

Run without installing globally:

```bash
npx wren-security check .
```

Or install globally for instant access anywhere:

```bash
npm install -g wren-security
```

---

## 🤖 1-Minute MCP Setup

Connect Wren to **Cursor**, **Claude Code**, or any MCP-compatible coding agent in one command:

```bash
npx wren-security init --agent
```

<details>
<summary><strong>What happens when you run <code>init --agent</code>? (Click to expand)</strong></summary>

- Creates local `.wren/` configuration and structured ignore memory.
- Adds `wren` (`npx -y wren-security mcp`) to `.cursor/mcp.json` and `.mcp.json` while preserving your existing MCP servers.
- Writes editor agent rules instructing your assistant to verify its changes with Wren before completing a task.

</details>

---

## 🔧 MCP Tools

When running via `wren-security mcp` (`stdio` transport), your agent receives four focused tools:

| Tool | Arguments | Description |
| :--- | :--- | :--- |
| `wren_scan_file` | `path` | Scan a single file right after the agent writes or edits it. |
| `wren_scan_diff` | *(none)* | Scan only uncommitted git changes, hash-cached for fast repeat calls. |
| `wren_explain` | `finding_id` | Inspect structured reasoning and remediation context for a finding. |
| `wren_verify_fix` | `finding_id` | Re-scan after patching to confirm `resolved` or `still_failing`. |

<details>
<summary><strong>🛡️ Built-in Agent Guardrails (Click to expand)</strong></summary>

- **Data-only responses**: Every MCP response returns plain structured JSON (`dataOnly: true`) with sanitized code excerpts—never imperative instructions.
- **Confidence gating**: Low-confidence matches are tagged `needs_review` so agents never rewrite safe code over a false positive.
- **Hard 20s timeout**: Every tool call returns cleanly within the timeout window with partial results if needed.

</details>

---

## 📋 CLI Reference

| Command | Description |
| :--- | :--- |
| `wren-security check [path]` | Scan a file or directory (`--format terminal\|table\|json\|sarif`) |
| `wren-security init --agent` | Configure MCP server and agent verification rules |
| `wren-security mcp [path]` | Start the stdio MCP server (`--timeout <ms>`) |
| `wren-security hook install` | Install pre-commit git hook blocking critical findings |
| `wren-security hook uninstall` | Remove the Wren pre-commit git hook |
| `wren-security live [path]` | Open a read-only live terminal view of MCP agent activity |
| `wren-security watch [path]` | Watch workspace and re-scan modified files on save |
| `wren-security fix [findingId]` | Preview colored diffs and apply patches interactively |

<details>
<summary><strong>🎛️ Useful Flags & Exit Codes (Click to expand)</strong></summary>

| Flag / Code | Behavior |
| :--- | :--- |
| `--fail-on-critical` | Exit with code `1` if any critical findings are detected. |
| `--fail-on <severity>` | Exit with code `1` at or above `critical`, `high`, or `medium`. |
| `-o, --output <file>` | Write scan report (`json`, `sarif`, or text) to a file. |
| `-q, --quiet` | Suppress spinners and progress output for clean CI logs. |
| Exit `0` / `1` / `2` | `0`: clean · `1`: vulnerabilities found · `2`: fatal error. |

</details>

---

## 🔒 Pre-Commit & CI

Block critical vulnerabilities locally before they ever reach a commit:

```bash
npx wren-security hook install
```

Or gate your CI pipeline with SARIF or JSON output:

```bash
npx wren-security check . --fail-on-critical --format sarif -o wren-results.sarif
```

---

<div align="center">

MIT License · Made for builders shipping fast and staying safe 🦅

</div>
