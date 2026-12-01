import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import pc from "picocolors";
import { scanFilesIncremental } from "@wren/core";
import { loadIgnoreStore, isFindingIgnored } from "../ignore/ignore-store";
import { ExitCode } from "../utils/exit-codes";
import { logger } from "../utils/logger";

const HOOK_MARKER = "# wren-security pre-commit hook";

const HOOK_SNIPPET = `${HOOK_MARKER}
if command -v wren-security >/dev/null 2>&1; then
  wren-security hook run
else
  npx -y wren-security hook run
fi
`;

export interface HookInstallResult {
  installed: boolean;
  hookPath: string;
  reason: string;
}

export interface HookUninstallResult {
  removed: boolean;
  hookPath: string;
  reason: string;
}

function resolveGitHooksDir(targetDir: string): string | null {
  const rootDir = path.resolve(targetDir);
  try {
    const gitDirRaw = execFileSync("git", ["rev-parse", "--git-dir"], {
      cwd: rootDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    const gitDir = path.isAbsolute(gitDirRaw) ? gitDirRaw : path.resolve(rootDir, gitDirRaw);
    return path.join(gitDir, "hooks");
  } catch {
    return null;
  }
}

export function installPreCommitHook(targetDir: string = process.cwd()): HookInstallResult {
  const hooksDir = resolveGitHooksDir(targetDir);
  if (!hooksDir) {
    return {
      installed: false,
      hookPath: "",
      reason: "Not a git repository. Run 'git init' before installing hooks.",
    };
  }

  if (!fs.existsSync(hooksDir)) {
    fs.mkdirSync(hooksDir, { recursive: true });
  }

  const hookPath = path.join(hooksDir, "pre-commit");

  if (fs.existsSync(hookPath)) {
    const existing = fs.readFileSync(hookPath, "utf8");
    if (existing.includes(HOOK_MARKER)) {
      return {
        installed: true,
        hookPath,
        reason: "Wren pre-commit hook is already installed.",
      };
    }
    const separator = existing.endsWith("\n") ? "\n" : "\n\n";
    fs.writeFileSync(hookPath, existing + separator + HOOK_SNIPPET, { encoding: "utf8", mode: 0o755 });
    try {
      fs.chmodSync(hookPath, 0o755);
    } catch {
      // Ignore chmod errors on platforms that do not support POSIX mode bits
    }
    return {
      installed: true,
      hookPath,
      reason: `Appended Wren pre-commit gate to existing ${hookPath}.`,
    };
  }

  const script = `#!/bin/sh\n${HOOK_SNIPPET}`;
  fs.writeFileSync(hookPath, script, { encoding: "utf8", mode: 0o755 });
  try {
    fs.chmodSync(hookPath, 0o755);
  } catch {
    // Ignore chmod errors on platforms that do not support POSIX mode bits
  }

  return {
    installed: true,
    hookPath,
    reason: `Installed Wren pre-commit hook at ${hookPath}.`,
  };
}

export function uninstallPreCommitHook(targetDir: string = process.cwd()): HookUninstallResult {
  const hooksDir = resolveGitHooksDir(targetDir);
  if (!hooksDir) {
    return {
      removed: false,
      hookPath: "",
      reason: "Not a git repository.",
    };
  }

  const hookPath = path.join(hooksDir, "pre-commit");
  if (!fs.existsSync(hookPath)) {
    return {
      removed: false,
      hookPath,
      reason: "No pre-commit hook found.",
    };
  }

  const content = fs.readFileSync(hookPath, "utf8");
  if (!content.includes(HOOK_MARKER)) {
    return {
      removed: false,
      hookPath,
      reason: "Pre-commit hook does not contain Wren.",
    };
  }

  const stripped = content
    .replace(HOOK_SNIPPET, "")
    .replace("#!/bin/sh\n", "")
    .trim();

  if (!stripped) {
    fs.unlinkSync(hookPath);
    return {
      removed: true,
      hookPath,
      reason: `Removed Wren pre-commit hook at ${hookPath}.`,
    };
  }

  fs.writeFileSync(hookPath, content.replace(HOOK_SNIPPET, "").trimEnd() + "\n", "utf8");
  return {
    removed: true,
    hookPath,
    reason: `Removed Wren pre-commit gate from ${hookPath}.`,
  };
}

function getStagedFiles(targetDir: string): string[] {
  try {
    const output = execFileSync(
      "git",
      ["diff", "--cached", "--name-only", "--diff-filter=ACMRTUXB"],
      {
        cwd: path.resolve(targetDir),
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }
    );
    return output
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => Boolean(l) && !l.startsWith(".wren/") && !l.startsWith(".wren\\"));
  } catch {
    return [];
  }
}

export async function runPreCommitGate(targetDir: string = process.cwd()): Promise<number> {
  const rootDir = path.resolve(targetDir);
  const stagedFiles = getStagedFiles(rootDir);

  if (stagedFiles.length === 0) {
    console.log(pc.green("✔ Wren pre-commit gate: no staged files to scan."));
    return ExitCode.SUCCESS;
  }

  const res = await scanFilesIncremental(rootDir, stagedFiles, { timeoutMs: 20000 });
  const ignoreStore = loadIgnoreStore(rootDir);
  const activeFindings = res.findings.filter((f) => !isFindingIgnored(f, ignoreStore));
  const criticalFindings = activeFindings.filter((f) => f.severity === "critical");

  if (criticalFindings.length > 0) {
    console.error(
      pc.red(
        `\n✖ Commit blocked by Wren: ${criticalFindings.length} critical security finding(s) in staged files:\n`
      )
    );
    for (const f of criticalFindings) {
      console.error(
        `  ${pc.red("CRITICAL")} ${pc.bold(f.ruleId)} ${f.location.filePath}:${f.location.startLine} — ${f.title}`
      );
      console.error(`    ${pc.dim(f.message)}`);
    }
    console.error(
      pc.dim("\nFix these issues before committing (or bypass with --no-verify).\n")
    );
    return ExitCode.VULNERABILITIES_FOUND;
  }

  console.log(
    pc.green(
      `✔ Wren pre-commit gate passed (${res.filesScanned} staged file(s), 0 critical findings).`
    )
  );
  return ExitCode.SUCCESS;
}

export async function runHookCommand(
  action: string,
  targetDir: string = process.cwd()
): Promise<number> {
  if (action === "install") {
    const res = installPreCommitHook(targetDir);
    if (!res.installed) {
      logger.error(res.reason);
      return ExitCode.FATAL_ERROR;
    }
    logger.success(res.reason);
    return ExitCode.SUCCESS;
  }

  if (action === "uninstall") {
    const res = uninstallPreCommitHook(targetDir);
    if (!res.removed) {
      logger.info(res.reason);
      return ExitCode.SUCCESS;
    }
    logger.success(res.reason);
    return ExitCode.SUCCESS;
  }

  if (action === "run") {
    return runPreCommitGate(targetDir);
  }

  logger.error(`Unknown hook action "${action}". Use: install, uninstall, or run.`);
  return ExitCode.FATAL_ERROR;
}
