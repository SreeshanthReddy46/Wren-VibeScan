"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { WrenLogo3D } from "@/components/marketing/WrenLogo3D";

export function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [scrolled, setScrolled] = React.useState(false);
  const pathname = usePathname();

  React.useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    setMobileMenuOpen(false);
    if (href.startsWith("/#") && pathname === "/") {
      const targetId = href.slice(2);
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        e.preventDefault();
        window.history.pushState(null, "", href);
        targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  const navLinks = [
    { label: "The problem", href: "/#problem" },
    { label: "How it works", href: "/#how-it-works" },
    { label: "Demo", href: "/#demo" },
    { label: "Pricing", href: "/#pricing" },
    { label: "Docs", href: "/docs" },
    { label: "Runtime Audit", href: "/audit" },
  ];

  return (
    <header className="pointer-events-none fixed top-0 left-0 right-0 z-50 flex justify-center px-4 pt-4 sm:pt-6 transition-all duration-200">
      <nav
        className={cn(
          "pointer-events-auto w-full max-w-6xl rounded-full px-4 sm:px-6 py-2.5 transition-all duration-300 flex items-center justify-between bg-transparent",
          scrolled
            ? "border border-white/40 bg-white/75 backdrop-blur-md shadow-xs"
            : "border border-white/30 bg-white/35 backdrop-blur-sm shadow-none"
        )}
        aria-label="Main Navigation"
      >

        <Link
          href="/"
          className="flex items-center gap-2.5 focus:outline-none focus:ring-2 focus:ring-zinc-800 rounded-lg p-0.5 group"
          aria-label="Wren Home"
        >
          <WrenLogo3D />
          <span className="font-semibold text-lg tracking-tight text-zinc-950">Wren</span>
        </Link>

        <div className="hidden md:flex items-center gap-7">
          {navLinks.map((link) => {
            const isActive =
              link.href === pathname ||
              (link.href !== "/" && !link.href.startsWith("/#") && pathname?.startsWith(link.href));
            return (
              <Link
                key={link.label}
                href={link.href}
                prefetch={true}
                onClick={(e) => handleNavClick(e, link.href)}
                className={cn(
                  "text-sm font-medium transition-colors hover:text-zinc-950 focus:outline-none focus:ring-2 focus:ring-zinc-800 rounded-md px-1 py-0.5 cursor-pointer",
                  isActive ? "text-zinc-950 font-bold" : "text-zinc-800 hover:text-zinc-950"
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        <div className="hidden md:flex items-center gap-3">
          <Link href="/login" prefetch={true}>
            <Button size="small" variant="ghost" className="rounded-full px-4 text-xs font-semibold text-zinc-800 hover:text-zinc-950 hover:bg-white/25 cursor-pointer">
              Sign in
            </Button>
          </Link>
          <Link href="/#waitlist" prefetch={true} onClick={(e) => handleNavClick(e, "/#waitlist")}>
            <Button size="small" variant="primary" className="rounded-full px-5 text-xs font-semibold shadow-xs cursor-pointer">
              Join the waitlist
            </Button>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-2 text-zinc-800 hover:text-zinc-950 focus:outline-none focus:ring-2 focus:ring-zinc-800 rounded-full"
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>

      {mobileMenuOpen && (
        <div className="pointer-events-auto md:hidden fixed top-20 left-4 right-4 z-50 rounded-2xl border border-white/40 bg-white/85 p-6 shadow-2xl backdrop-blur-xl animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="flex flex-col gap-4">
            {navLinks.map((link) => (
              <Link
                key={link.label}
                href={link.href}
                prefetch={true}
                onClick={(e) => handleNavClick(e, link.href)}
                className="text-base font-medium text-zinc-800 hover:text-zinc-950 py-1"
              >
                {link.label}
              </Link>
            ))}
            <div className="pt-3 border-t border-white/40 flex flex-col gap-2.5">
              <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="outline" className="w-full justify-center rounded-xl py-2.5 text-zinc-800 font-semibold bg-white/60 border-white/50">
                  Sign in
                </Button>
              </Link>
              <Link href="/#waitlist" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="primary" className="w-full justify-center rounded-xl py-2.5 font-semibold">
                  Join the waitlist
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
