import { cac } from "cac";
import pc from "picocolors";
import { runCheckCommand } from "./commands/check";
import { runFixCommand } from "./commands/fix";
import { runInitCommand } from "./commands/init";
import { runLoginCommand } from "./commands/login";
import { runLogoutCommand } from "./commands/logout";
import { runWatchCommand } from "./commands/watch";
import { runHookCommand } from "./commands/hook";
import { startMcpServer } from "./mcp/server";
import { startLiveMcpView } from "./ui/live";
import { reportCrash } from "./telemetry/crash-reporter";
import { ExitCode } from "./utils/exit-codes";
import { startInteractiveTui, shouldLaunchTui } from "./ui/index";

function handleCliError(error: unknown): void {
  reportCrash(error);
  const isDebug = Boolean(process.env.DEBUG || process.env.WREN_VERBOSE);
  if (isDebug && error instanceof Error && error.stack) {
    console.error(error.stack);
  } else {
    console.error(pc.red(`Error: ${error instanceof Error ? error.message : String(error)}`));
  }
  process.exit(ExitCode.FATAL_ERROR);
}

const args = process.argv.slice(2);

if (shouldLaunchTui(args)) {
  startInteractiveTui(".")
    .then((code) => {
      process.exit(code);
    })
    .catch((err) => {
      handleCliError(err);
    });
} else {
  const cli = cac("wren-security");

  let version = "3.0.0";
  try {
    version = require("../package.json").version;
  } catch {}

  cli
    .command("[path]", "Scan codebase for AI-generated security vulnerabilities")
    .alias("check")
    .alias("scan")
    .option("--fail-on-critical", "Exit with code 1 if critical vulnerabilities are found")
    .option("--fail-on <severity>", "Exit with code 1 if issues at or above severity are found (critical, high, medium)")
    .option("--format <format>", "Output format: terminal, table, json, or sarif (default: terminal)")
    .option("-q, --quiet", "Suppress spinners and progress output")
    .option("--llm", "Enable LLM reasoning enrichment")
    .option("--async", "Submit scan asynchronously and return immediately with dashboard link")
    .option("-o, --output <file>", "Write report to output file")
    .option("--api-key <key>", "Wren or Claude API key")
    .action(async (targetPath = ".", options) => {
      try {
        const exitCode = await runCheckCommand(targetPath, {
          failOnCritical: options.failOnCritical,
          failOn: options.failOn,
          format: options.format,
          llm: options.llm,
          output: options.output,
          apiKey: options.apiKey,
          async: options.async,
          quiet: options.quiet,
        });
        process.exit(exitCode);
      } catch (error) {
        handleCliError(error);
      }
    });

  cli
    .command("init", "Initialize Wren configuration (.wren/ignore.json, .wren/config.json, and optional --agent MCP setup)")
    .option("--agent", "Write MCP server config and agent verification rules for Cursor and Claude Code")
    .option("--editor <editor>", "Target editor for --agent setup: cursor, claude, or all (default: all)")
    .action((options) => {
      try {
        runInitCommand({
          agent: Boolean(options.agent),
          editor: options.editor,
        });
      } catch (error) {
        handleCliError(error);
      }
    });

  cli
    .command("login [token]", "Authenticate local CLI with Wren Cloud")
    .action(async (token) => {
      try {
        await runLoginCommand(token);
      } catch (error) {
        handleCliError(error);
      }
    });

  cli
    .command("logout", "Log out and remove stored Wren credentials")
    .action(() => {
      try {
        runLogoutCommand();
      } catch (error) {
        handleCliError(error);
      }
    });

  cli
    .command("fix [findingId]", "Generate and apply remediation patches or open GitHub PRs")
    .option("-y, --yes", "Apply fix automatically without interactive prompt")
    .option("--dry-run", "Preview the patch without modifying any files")
    .option("--apply-locally", "Apply the patch directly to local working tree")
    .option("--open-pr", "Dispatch autonomous remediation agent to open a pull request")
    .option("--repo <repo>", "Target GitHub repository (owner/repo)")
    .option("--file <file>", "Target file path to patch")
    .action(async (findingId, options) => {
      try {
        const exitCode = await runFixCommand(findingId, {
          yes: options.yes,
          dryRun: options.dryRun,
          applyLocally: options.applyLocally,
          openPr: options.openPr,
          repo: options.repo,
          file: options.file,
        });
        process.exit(exitCode);
      } catch (error) {
        handleCliError(error);
      }
    });

  cli
    .command("watch [path]", "Watch codebase for file changes and re-scan automatically")
    .action(async (targetPath = ".") => {
      try {
        await runWatchCommand(targetPath);
      } catch (error) {
        handleCliError(error);
      }
    });

  cli
    .command("mcp [path]", "Start Wren MCP server over stdio for AI coding agents")
    .option("--timeout <ms>", "Hard timeout per tool call in milliseconds (default: 20000)")
    .action(async (targetPath = ".", options) => {
      try {
        const parsedTimeout = options.timeout ? Number(options.timeout) : undefined;
        const timeoutMs =
          parsedTimeout !== undefined && Number.isFinite(parsedTimeout) && parsedTimeout > 0
            ? parsedTimeout
            : undefined;
        await startMcpServer({ targetDir: targetPath, timeoutMs, version });
      } catch (error) {
        handleCliError(error);
      }
    });

  cli
    .command("hook <action>", "Install, uninstall, or run the Wren pre-commit git hook")
    .action(async (action) => {
      try {
        const exitCode = await runHookCommand(action);
        process.exit(exitCode);
      } catch (error) {
        handleCliError(error);
      }
    });

  cli
    .command("live [path]", "Open read-only live view of MCP agent requests")
    .action(async (targetPath = ".") => {
      try {
        const exitCode = await startLiveMcpView(targetPath);
        process.exit(exitCode);
      } catch (error) {
        handleCliError(error);
      }
    });

  cli.help();
  cli.version(version);

  try {
    cli.parse();
  } catch (error) {
    handleCliError(error);
  }
}
