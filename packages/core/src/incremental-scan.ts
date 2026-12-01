import * as crypto from "crypto";
import { execFileSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import type { Finding, Severity } from "@wren/shared-types";
import type { DiscoveredFile } from "./file-discovery";
import { DEFAULT_MAX_FILE_SIZE_BYTES } from "./file-discovery";
import { runStaticScan } from "./static-scan";
import { runAstScan } from "./ast-scan";
import { enrichFindingsWithLlm } from "./llm-reasoning";
import { applyConfidenceThreshold, DEFAULT_CONFIDENCE_THRESHOLD } from "./confidence";

export const DEFAULT_INCREMENTAL_TIMEOUT_MS = 20000;

export interface CachedFileEntry {
  hash: string;
  findings: Finding[];
  cachedAt: string;
}

export type FileHashCache = Record<string, CachedFileEntry>;

export type FindingsIndex = Record<string, Finding>;

export interface IncrementalScanOptions {
  targetDir?: string;
  timeoutMs?: number;
  bypassCache?: boolean;
  ignoreRules?: string[];
  enableLlmReasoning?: boolean;
  apiKey?: string;
  apiUrl?: string;
  confidenceThreshold?: number;
}

export interface IncrementalScanResult {
  targetDir: string;
  filesScanned: number;
  filesRequested: number;
  cacheHits: number;
  cacheMisses: number;
  findings: Finding[];
  timedOut: boolean;
  durationMs: number;
  note?: string;
}

export interface VerifyFixResult {
  found: boolean;
  resolved: boolean;
  timedOut: boolean;
  finding?: Finding;
  remainingFinding?: Finding;
  reason: string;
}

function normalizeRelPath(filePath: string): string {
  return filePath.replace(/\\/g, "/");
}

function getCacheDir(targetDir: string): string {
  return path.join(path.resolve(targetDir), ".wren", "cache");
}

function getHashCachePath(targetDir: string): string {
  return path.join(getCacheDir(targetDir), "file-hashes.json");
}

function getFindingsIndexPath(targetDir: string): string {
  return path.join(getCacheDir(targetDir), "findings-index.json");
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as T;
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath: string, data: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
}

export function hashFileContent(content: string | Buffer): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

export function loadFileHashCache(targetDir: string): FileHashCache {
  return readJsonFile<FileHashCache>(getHashCachePath(targetDir), {});
}

export function loadFindingsIndex(targetDir: string): FindingsIndex {
  return readJsonFile<FindingsIndex>(getFindingsIndexPath(targetDir), {});
}

export function getCachedFinding(targetDir: string, findingId: string): Finding | null {
  const index = loadFindingsIndex(path.resolve(targetDir));
  return index[findingId] ?? null;
}

function toDiscoveredFile(rootDir: string, inputPath: string): DiscoveredFile | null {
  const abs = path.isAbsolute(inputPath)
    ? path.resolve(inputPath)
    : path.resolve(rootDir, inputPath);

  if (!fs.existsSync(abs)) {
    return null;
  }

  let stat: fs.Stats;
  try {
    stat = fs.statSync(abs);
  } catch {
    return null;
  }

  if (!stat.isFile() || stat.size > DEFAULT_MAX_FILE_SIZE_BYTES) {
    return null;
  }

  const rel = normalizeRelPath(path.relative(rootDir, abs));
  const ext = path.extname(abs).toLowerCase();

  return {
    absolutePath: abs,
    relativePath: rel,
    extension: ext,
    sizeBytes: stat.size,
  };
}

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 5,
  high: 4,
  medium: 3,
  low: 2,
  info: 1,
};

export async function scanFilesIncremental(
  targetDir: string,
  filePaths: string[],
  options: IncrementalScanOptions = {}
): Promise<IncrementalScanResult> {
  const startTime = Date.now();
  const rootDir = path.resolve(targetDir);
  const timeoutMs = options.timeoutMs ?? DEFAULT_INCREMENTAL_TIMEOUT_MS;
  const ignoredSet = new Set(options.ignoreRules ?? []);

  const hashCache = loadFileHashCache(rootDir);
  const findingsIndex = loadFindingsIndex(rootDir);

  let cacheHits = 0;
  let cacheMisses = 0;
  let filesScanned = 0;
  let timedOut = false;
  let cacheDirty = false;
  const allFindings: Finding[] = [];

  for (const rawPath of filePaths) {
    if (Date.now() - startTime >= timeoutMs) {
      timedOut = true;
      break;
    }

    const discovered = toDiscoveredFile(rootDir, rawPath);
    if (!discovered) {
      continue;
    }

    let content: string;
    try {
      content = fs.readFileSync(discovered.absolutePath, "utf8");
    } catch {
      continue;
    }

    filesScanned++;
    const contentHash = hashFileContent(content);
    const cacheKey = discovered.relativePath;
    const cached = hashCache[cacheKey];

    let fileFindings: Finding[];

    if (!options.bypassCache && cached && cached.hash === contentHash) {
      cacheHits++;
      fileFindings = cached.findings;
    } else {
      cacheMisses++;
      const staticFindings = runStaticScan([discovered]);
      const astFindings = runAstScan([discovered]);
      const contentMap = new Map<string, string>([[discovered.relativePath, content]]);
      const threshold = options.confidenceThreshold ?? DEFAULT_CONFIDENCE_THRESHOLD;
      fileFindings = applyConfidenceThreshold([...staticFindings, ...astFindings], threshold, contentMap);

      if (options.enableLlmReasoning && fileFindings.length > 0) {
        const remainingMs = timeoutMs - (Date.now() - startTime);
        if (remainingMs <= 0) {
          timedOut = true;
          allFindings.push(...fileFindings.filter((f) => !ignoredSet.has(f.ruleId)));
          break;
        }
        try {
          let timer: NodeJS.Timeout | undefined;
          const timeoutPromise = new Promise<{ findings: Finding[]; llmApplied: boolean }>((_, reject) => {
            timer = setTimeout(() => reject(new Error("Incremental scan timed out")), remainingMs);
          });
          const llmPromise = enrichFindingsWithLlm(fileFindings, {
            apiKey: options.apiKey,
            apiUrl: options.apiUrl,
            targetPath: rootDir,
            timeoutMs: remainingMs,
          });
          const llmResult = await Promise.race([llmPromise, timeoutPromise]).finally(() => {
            if (timer) clearTimeout(timer);
          });
          fileFindings = llmResult.findings;
        } catch (err) {
          if (err instanceof Error && err.message.includes("timed out")) {
            timedOut = true;
          }
        }
      }

      hashCache[cacheKey] = {
        hash: contentHash,
        findings: fileFindings,
        cachedAt: new Date().toISOString(),
      };
      cacheDirty = true;
    }

    for (const finding of fileFindings) {
      if (ignoredSet.has(finding.ruleId)) {
        continue;
      }
      allFindings.push(finding);
      if (!findingsIndex[finding.id]) {
        findingsIndex[finding.id] = finding;
        cacheDirty = true;
      }
    }

    if (timedOut) {
      break;
    }
  }

  if (cacheDirty) {
    try {
      writeJsonFile(getHashCachePath(rootDir), hashCache);
      writeJsonFile(getFindingsIndexPath(rootDir), findingsIndex);
    } catch {
      // Ignore cache persistence errors in read-only environments
    }
  }

  allFindings.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);

  return {
    targetDir: rootDir,
    filesScanned,
    filesRequested: filePaths.length,
    cacheHits,
    cacheMisses,
    findings: allFindings,
    timedOut,
    durationMs: Date.now() - startTime,
  };
}

export async function scanSingleFile(
  filePath: string,
  options: IncrementalScanOptions = {}
): Promise<IncrementalScanResult> {
  const rootDir = options.targetDir ? path.resolve(options.targetDir) : process.cwd();
  const absPath = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(rootDir, filePath);
  return scanFilesIncremental(rootDir, [absPath], options);
}

export function getUncommittedFiles(targetDir: string = process.cwd()): {
  files: string[];
  isGitRepo: boolean;
} {
  const rootDir = path.resolve(targetDir);
  try {
    execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
      cwd: rootDir,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return { files: [], isGitRepo: false };
  }

  const changed = new Set<string>();
  const gitCommands: string[][] = [
    ["diff", "--name-only", "--diff-filter=ACMRTUXB"],
    ["diff", "--cached", "--name-only", "--diff-filter=ACMRTUXB"],
    ["ls-files", "--others", "--exclude-standard"],
  ];

  for (const args of gitCommands) {
    try {
      const output = execFileSync("git", args, {
        cwd: rootDir,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
      for (const line of output.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith(".wren/") && !trimmed.startsWith(".wren\\")) {
          changed.add(trimmed);
        }
      }
    } catch {
      // Ignore individual git subcommand errors (e.g. unborn HEAD)
    }
  }

  return { files: Array.from(changed), isGitRepo: true };
}

export async function scanGitDiff(
  targetDir: string = process.cwd(),
  options: IncrementalScanOptions = {}
): Promise<IncrementalScanResult> {
  const rootDir = path.resolve(targetDir);
  const { files, isGitRepo } = getUncommittedFiles(rootDir);

  if (!isGitRepo) {
    return {
      targetDir: rootDir,
      filesScanned: 0,
      filesRequested: 0,
      cacheHits: 0,
      cacheMisses: 0,
      findings: [],
      timedOut: false,
      durationMs: 0,
      note: "Target directory is not a git repository.",
    };
  }

  if (files.length === 0) {
    return {
      targetDir: rootDir,
      filesScanned: 0,
      filesRequested: 0,
      cacheHits: 0,
      cacheMisses: 0,
      findings: [],
      timedOut: false,
      durationMs: 0,
      note: "No uncommitted changes found.",
    };
  }

  return scanFilesIncremental(rootDir, files, options);
}

export async function verifyFindingFix(
  targetDir: string,
  findingId: string,
  options: IncrementalScanOptions = {}
): Promise<VerifyFixResult> {
  const rootDir = path.resolve(targetDir);
  const original = getCachedFinding(rootDir, findingId);

  if (!original) {
    return {
      found: false,
      resolved: false,
      timedOut: false,
      reason: `Finding "${findingId}" not found in .wren/cache. Run a scan first.`,
    };
  }

  const targetFile = path.resolve(rootDir, original.location.filePath);
  if (!fs.existsSync(targetFile)) {
    return {
      found: true,
      resolved: true,
      timedOut: false,
      finding: original,
      reason: `Resolved: ${original.location.filePath} no longer exists.`,
    };
  }

  const rescan = await scanFilesIncremental(rootDir, [targetFile], {
    ...options,
    bypassCache: true,
  });

  if (rescan.timedOut) {
    return {
      found: true,
      resolved: false,
      timedOut: true,
      finding: original,
      reason: `Verification timed out after ${rescan.durationMs}ms.`,
    };
  }

  const normalizedOrigPath = normalizeRelPath(original.location.filePath);
  const matchingRemaining = rescan.findings.find(
    (f) =>
      f.ruleId === original.ruleId &&
      normalizeRelPath(f.location.filePath) === normalizedOrigPath
  );

  if (!matchingRemaining) {
    return {
      found: true,
      resolved: true,
      timedOut: false,
      finding: original,
      reason: `Resolved: ${original.ruleId} is no longer detected in ${original.location.filePath}.`,
    };
  }

  return {
    found: true,
    resolved: false,
    timedOut: false,
    finding: original,
    remainingFinding: matchingRemaining,
    reason: `Still failing: ${matchingRemaining.ruleId} (${matchingRemaining.severity.toUpperCase()}) at ${matchingRemaining.location.filePath}:${matchingRemaining.location.startLine} — ${matchingRemaining.message}`,
  };
}
