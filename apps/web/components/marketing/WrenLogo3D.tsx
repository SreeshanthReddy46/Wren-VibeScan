"use client";

import * as React from "react";

export function WrenLogo3D() {
  return (
    <div
      className="wren-logo-3d-stage relative h-9 w-9 rounded-full border border-sky-200/80 bg-gradient-to-br from-white/95 via-sky-50/90 to-sky-100/80 shadow-sm shrink-0 overflow-hidden flex items-center justify-center transition-transform duration-300 group-hover:scale-105"
      aria-hidden="true"
    >
      <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.95),rgba(186,230,253,0.25)_60%,rgba(14,165,233,0.18)_100%)]" />
      <div className="pointer-events-none absolute inset-[1px] rounded-full border border-white/70" />

      <div className="wren-logo-3d-flight relative h-7 w-7 flex items-center justify-center">
        <svg
          viewBox="0 0 64 64"
          className="h-7 w-7 overflow-visible drop-shadow-[0_3px_4px_rgba(12,74,110,0.28)]"
          shapeRendering="geometricPrecision"
        >
          <defs>
            <linearGradient id="wrenBodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0f172a" />
              <stop offset="55%" stopColor="#0369a1" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <linearGradient id="wrenBreastGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#e0f2fe" />
              <stop offset="65%" stopColor="#7dd3fc" />
              <stop offset="100%" stopColor="#0284c7" />
            </linearGradient>
            <linearGradient id="wrenWingBackGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0369a1" />
            </linearGradient>
            <linearGradient id="wrenWingFrontGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f0f9ff" />
              <stop offset="45%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#0c4a6e" />
            </linearGradient>
          </defs>

          <g className="wren-logo-wing-back">
            <path
              d="M28 29 C22 16, 13 10, 6 12 C12 20, 18 26, 25 32 Z"
              fill="url(#wrenWingBackGrad)"
              opacity="0.9"
            />
          </g>

          <g>
            <path
              d="M10 38 L22 33 L24 38 L12 43 Z"
              fill="#0f172a"
            />
            <path
              d="M20 35 C23 26, 33 22, 43 24 C47 25, 50 28, 51 31 C48 37, 40 42, 30 42 C25 42, 21 39, 20 35 Z"
              fill="url(#wrenBodyGrad)"
            />
            <path
              d="M27 36 C31 31, 39 29, 46 31 C43 37, 36 41, 28 40 Z"
              fill="url(#wrenBreastGrad)"
              opacity="0.92"
            />
            <circle cx="44" cy="27.5" r="4.6" fill="#0f172a" />
            <circle cx="45.6" cy="26.8" r="1.15" fill="#ffffff" />
            <circle cx="45.9" cy="26.5" r="0.45" fill="#0ea5e9" />
            <path
              d="M48.5 26.8 L57 28.5 L48.5 30.2 Z"
              fill="#f59e0b"
            />
          </g>

          <g className="wren-logo-wing-front">
            <path
              d="M33 30 C27 14, 17 7, 7 8 C14 19, 20 27, 29 34 Z"
              fill="url(#wrenWingFrontGrad)"
            />
            <path
              d="M11 10 C18 15, 23 22, 29 31"
              stroke="#e0f2fe"
              strokeWidth="1.2"
              strokeLinecap="round"
              fill="none"
              opacity="0.85"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}
