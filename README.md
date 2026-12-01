<div align="center">

# 🦅 Wren

### **Sky-high security for AI-generated code — built for your terminal and coding agents.**

Catch exposed credentials, missing auth checks, and wide-open database rules before they ever leave your editor.

[![npm version](https://img.shields.io/npm/v/wren-security.svg?style=flat-square&color=0284c7)](https://www.npmjs.com/package/wren-security)
[![License: MIT](https://img.shields.io/badge/License-MIT-0ea5e9.svg?style=flat-square)](https://opensource.org/licenses/MIT)
[![CI Status](https://img.shields.io/github/actions/workflow/status/SreeshanthReddy46/Wren-VibeScan/ci.yml?branch=main&style=flat-square&color=0369a1)](https://github.com/SreeshanthReddy46/Wren-VibeScan/actions)
[![MCP Ready](https://img.shields.io/badge/MCP-Ready-38bdf8.svg?style=flat-square)](https://modelcontextprotocol.io)

[Quick Start](#-quick-start) · [MCP Agent Loop](#-the-fix-and-verify-loop) · [CLI Commands](#-command-deck) · [Safety Design](#-safety--accuracy-guarantees) · [FAQ](#-faq)

</div>

---

## 🌤️ Why Wren 3.0?

AI coding assistants optimize for getting features working fast. In the process, they often leave behind silent security gaps—hardcoded keys, unauthenticated endpoints, or permissive database rules.

**Wren 3.0** turns security into an automated **fix-and-verify flight check** inside your AI coding workflow:

- **Your agent writes and patches the code.**
- **Wren acts as the independent judge** over MCP (`stdio`), pre-commit hooks, and your terminal.

---

## ⚡ Quick Start

Pick your flight path:

<table>
  <tr>
    <th>For AI Coding Agents (Cursor / Claude Code)</th>
    <th>For Instant Terminal Scanning</th>
    <th>For Every Git Commit</th>
  </tr>
  <tr>
    <td>
      <code>npx wren-security init --agent</code>
    </td>
    <td>
      <code>npx wren-security check .</code>
    </td>
    <td>
      <code>npx wren-security hook install</code>
    </td>
  </tr>
</table>

---

## 🔄 The Fix-and-Verify Loop

Connect any MCP-capable editor once and let your agent verify its own changes before finishing a task:

```text
Agent writes code ──▶ calls wren_scan_diff()
                          │
                          ▼
               Wren returns structured finding
               (severity, file, line, confidence)
                          │
                          ▼
Agent patches code ─▶ calls wren_verify_fix(finding_id)
                          │
                          ▼
                   resolved ✓  (or still_failing)
```

<details>
<summary><strong>🛠️ Explore the 4 MCP Tools (Click to expand)</strong></summary>

| Tool | Input | What It Returns |
| :--- | :--- | :--- |
| `wren_scan_file` | `path` | Scans a single file the agent just wrote or edited. |
| `wren_scan_diff` | *(none)* | Scans only uncommitted git changes, hash-cached for speed. |
| `wren_explain` | `finding_id` | Returns structured reasoning and a safe remediation pattern. |
| `wren_verify_fix` | `finding_id` | Re-scans the target file after patching and confirms `resolved` or `still_failing`. |

</details>

<details>
<summary><strong>🪄 What <code>wren-security init --agent</code> Configures (Click to expand)</strong></summary>

Running `npx wren-security init --agent` sets up your workspace in seconds without overwriting existing servers:

1. Initializes `.wren/` configuration and ignore memory.
2. Registers the Wren MCP server in `.cursor/mcp.json` and `.mcp.json`.
3. Adds agent verification rules so your assistant runs `wren_scan_diff` and `wren_verify_fix` before wrapping up a task.

</details>

---

## 🧭 Command Deck

| Command | Purpose |
| :--- | :--- |
| `wren-security init --agent` | One-command MCP & agent rules setup for Cursor and Claude Code |
| `wren-security mcp` | Starts the stdio MCP server for AI coding agents |
| `wren-security hook install` | Installs a pre-commit git hook that blocks commits with critical findings |
| `wren-security live` | Opens a read-only live terminal view of MCP agent activity |
| `wren-security check [path]` | Scans a file or directory (supports `--format json`, `sarif`, `table`) |
| `wren-security watch [path]` | Watches your workspace and re-scans modified files on save |
| `wren-security fix [findingId]` | Interactive diff preview and patch confirmation |

<details>
<summary><strong>👀 Preview: Read-Only Live Agent Monitor (Click to expand)</strong></summary>

Run `wren-security live` in a second terminal to watch what your coding agent is asking Wren in real time:

```text
╭──────────────────────────────────────────────────────────────────╮
│ 🦅 Wren 3.0 — Live Agent Activity (Read-Only)          ./my-app  │
╰──────────────────────────────────────────────────────────────────╯
  ✔ wren_scan_diff    Scanned 2 changed file(s): 1 finding(s) (18ms)
  ✔ wren_explain      Explained WREN-AUTH-001 (4ms)
  ✔ wren_verify_fix   Resolved finding (14ms)

Read-only monitor · Press Ctrl+C to exit
```

</details>

---

## 🛡️ Safety & Accuracy Guarantees

<details>
<summary><strong>🎯 Confidence Threshold & <code>needs_review</code> Gating</strong></summary>

False positives are costly when an AI agent is in the loop—an agent will obediently rewrite safe code to satisfy a noisy alert.

- Findings above the confidence threshold are marked `actionable`.
- Ambiguous matches (such as test fixtures, documentation examples, or custom auth wrappers) are marked `needs_review` and **never** instruct the agent to modify code.

</details>

<details>
<summary><strong>🧱 Prompt-Injection-Hardened Structured Output</strong></summary>

Scanned source code is untrusted input. All MCP tool responses:

- Return **plain structured JSON data** (`dataOnly: true`), never imperative agent instructions.
- Sanitize control characters and neutralize directive-style text inside code excerpts so malicious comments in scanned files cannot steer the calling agent.
- Enforce a **20-second hard timeout** per tool call so an agent never hangs waiting on a scan.

</details>

---

## ❓ FAQ

<details>
<summary><strong>Does Wren upload my source code anywhere?</strong></summary>

Local static, AST, diff, and MCP scans run **100% locally** on your machine. Nothing leaves your computer unless you explicitly opt into cloud features or remote reasoning.

</details>

<details>
<summary><strong>What if I don't use an MCP-capable editor?</strong></summary>

Install the pre-commit gate with `npx wren-security hook install` or run `npx wren-security check .` in your terminal or CI pipeline.

</details>

---

<div align="center">

Built under the [MIT License](LICENSE) · [Website](https://wren.dev) · [npm Package](https://www.npmjs.com/package/wren-security)

</div>
