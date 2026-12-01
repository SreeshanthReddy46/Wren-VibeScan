import * as React from "react";
import Link from "next/link";
import { ShieldCheck, Terminal, GitCommitHorizontal, Activity, ArrowRight, CheckCircle2 } from "lucide-react";
import { CornerSparks } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function AgentMcpSection() {
  const tools = [
    {
      name: "wren_scan_file(path)",
      desc: "Scans a single file the agent just wrote or edited.",
    },
    {
      name: "wren_scan_diff()",
      desc: "Scans only uncommitted git changes, cached by file hash.",
    },
    {
      name: "wren_explain(finding_id)",
      desc: "Returns plain structured reasoning and suggested pattern.",
    },
    {
      name: "wren_verify_fix(finding_id)",
      desc: "Re-checks the patched file and confirms resolved ✓.",
    },
  ];

  const highlights = [
    {
      icon: Terminal,
      title: "One-command setup",
      command: "wren-security init --agent",
      description:
        "Writes MCP config for Cursor and Claude Code plus agent rules so every task is verified before completion.",
      sparkColor: "cyan" as const,
      glowClass: "sky-glow-cyan",
    },
    {
      icon: GitCommitHorizontal,
      title: "Pre-commit gate",
      command: "wren-security hook install",
      description:
        "Installs a fast git hook that blocks commits containing critical findings — even outside MCP editors.",
      sparkColor: "gold" as const,
      glowClass: "sky-glow-gold",
    },
    {
      icon: Activity,
      title: "Read-only live view",
      command: "wren-security live",
      description:
        "Streams a clean, read-only Ink terminal view of what your coding agent is asking Wren in real time.",
      sparkColor: "emerald" as const,
      glowClass: "sky-glow-emerald",
    },
  ];

  return (
    <section id="agent-mcp" className="py-20 sm:py-28 bg-transparent">
      <div className="container max-w-6xl mx-auto px-4 sm:px-6 space-y-14">
        <div className="flex flex-col items-center text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full border border-sky-200/80 bg-white/80 backdrop-blur-md text-xs font-semibold uppercase tracking-wider text-sky-900 shadow-xs">
            <ShieldCheck className="h-3.5 w-3.5 text-sky-700" />
            <span>Wren 3.0 · MCP Server</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-zinc-950 max-w-3xl">
            Built for the AI agent fix-and-verify loop
          </h2>
          <p className="text-base sm:text-lg text-zinc-700 max-w-2xl font-normal leading-relaxed">
            Connect Cursor, Claude Code, or any MCP client once. Your agent writes and patches the code while Wren acts as the independent, prompt-injection-safe judge.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <div className="lg:col-span-6 sky-glow-card sky-glow-cyan relative rounded-3xl border border-sky-200/90 bg-white/85 p-3 shadow-xl backdrop-blur-md flex flex-col">
            <CornerSparks color="cyan" />
            <div className="rounded-2xl bg-zinc-950 text-zinc-100 p-6 sm:p-7 flex-1 flex flex-col justify-between font-mono text-xs sm:text-sm space-y-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-zinc-400 text-xs pb-2 border-b border-zinc-800">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
                  <span className="ml-2">wren-security mcp · stdio</span>
                </div>
                <p className="text-sky-300 pt-2">
                  Agent writes <span className="text-white">app/api/users/[id]/route.ts</span>
                </p>
                <p className="text-zinc-400">
                  → calls <span className="text-amber-300">wren_scan_diff()</span>
                </p>
                <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 p-3.5 text-xs space-y-1">
                  <div className="text-rose-400 font-semibold">
                    HIGH · WREN-AUTH-001 · confidence 0.85 (actionable)
                  </div>
                  <div className="text-zinc-300">
                    /api/users/[id]/route.ts:12 — Route Handler Missing Authentication Check
                  </div>
                </div>
                <p className="text-zinc-400 pt-1">
                  → Agent patches handler, calls{" "}
                  <span className="text-amber-300">wren_verify_fix(finding_id)</span>
                </p>
                <div className="rounded-xl bg-emerald-950/50 border border-emerald-800/60 p-3.5 text-xs flex items-center gap-2 text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>resolved ✓ · WREN-AUTH-001 is no longer detected</span>
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>20s hard timeout · hash-cached in .wren/cache</span>
                <span className="text-sky-300">dataOnly: true</span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 sky-glow-card sky-glow-gold relative rounded-3xl border border-sky-200/80 bg-white/80 p-7 sm:p-8 shadow-xs backdrop-blur-md flex flex-col justify-between space-y-6">
            <CornerSparks color="gold" />
            <div className="space-y-4">
              <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-950">
                Four focused MCP tools
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Every tool returns plain structured JSON data — never imperative prompt text — and gates low-confidence matches as{" "}
                <code className="bg-sky-50 text-sky-900 px-1.5 py-0.5 rounded font-mono text-xs">
                  needs_review
                </code>{" "}
                so agents never &ldquo;fix&rdquo; safe code.
              </p>

              <div className="space-y-3 pt-2">
                {tools.map((tool) => (
                  <div
                    key={tool.name}
                    className="p-3.5 rounded-2xl border border-sky-200/70 bg-white/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5"
                  >
                    <code className="font-mono text-xs font-bold text-sky-950">
                      {tool.name}
                    </code>
                    <span className="text-xs text-zinc-600">{tool.desc}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link href="/docs/installation">
                <Button size="default" className="rounded-full gap-2 cursor-pointer">
                  <span>Set up MCP in 1 command</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/changelog">
                <Button variant="outline" size="default" className="rounded-full cursor-pointer">
                  Read 3.0 changelog
                </Button>
              </Link>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          {highlights.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className={`sky-glow-card ${item.glowClass} relative flex flex-col p-7 rounded-3xl border border-sky-200/80 bg-white/80 shadow-xs hover:bg-white/95 transition-all backdrop-blur-md space-y-3`}
              >
                <CornerSparks color={item.sparkColor} />
                <div className="h-10 w-10 rounded-xl bg-zinc-900 text-white flex items-center justify-center shadow-sm">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-zinc-950 tracking-tight">
                  {item.title}
                </h3>
                <code className="inline-block w-fit rounded-lg bg-sky-50 border border-sky-200/70 px-2.5 py-1 font-mono text-xs font-semibold text-sky-950">
                  {item.command}
                </code>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
