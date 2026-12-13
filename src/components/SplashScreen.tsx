"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, BookOpen, Printer, Sparkles } from "lucide-react";
import { APP_NAME_AR, APP_NAME_EN, APP_SLOGAN } from "@/lib/constants";

export const SPLASH_EVENT = "algammal:show-splash";

export function triggerSplashScreen() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SPLASH_EVENT));
  }
}

const LOADING_STEPS = [
  { threshold: 0, label: "جاري تهيئة النظام والواجهة..." },
  { threshold: 26, label: "تحميل المكتبة الرقمية ومحرك PDF..." },
  { threshold: 56, label: "تجهيز محرك التسعير ومركز الطباعة..." },
  { threshold: 82, label: "مزامنة قاعدة البيانات والمخزون..." },
  { threshold: 100, label: "مرحباً بك في الجمال برنت" },
];

function getStepLabel(progress: number): string {
  let current = LOADING_STEPS[0].label;
  for (const step of LOADING_STEPS) {
    if (progress >= step.threshold) current = step.label;
  }
  return current;
}

// Smooth eased curve that feels like a real desktop startup sequence
function startupEase(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  // Slightly brisk start, gentle mid glide, crisp finish
  return t < 0.7
    ? 0.78 * (1 - Math.pow(1 - t / 0.7, 2.1))
    : 0.78 + 0.22 * (1 - Math.pow(1 - (t - 0.7) / 0.3, 2));
}

const DURATION_MS = 2300;
const HOLD_MS = 260;
const EXIT_MS = 450;

export function SplashScreen() {
  const pathname = usePathname();
  const isInvoice = pathname?.endsWith("/invoice") ?? false;

  const [visible, setVisible] = useState(!isInvoice);
  const [exiting, setExiting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [runKey, setRunKey] = useState(0);

  const rafRef = useRef<number | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const dismiss = useCallback(() => {
    clearTimers();
    setProgress(100);
    setExiting(true);
    exitTimerRef.current = setTimeout(() => {
      setVisible(false);
      setExiting(false);
    }, EXIT_MS);
  }, [clearTimers]);

  // Run progress animation whenever visible & runKey changes
  useEffect(() => {
    if (!visible) return;

    clearTimers();

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = reducedMotion ? 900 : DURATION_MS;

    let start: number | null = null;
    const tick = (now: number) => {
      if (start === null) start = now;
      const elapsed = now - start;
      const ratio = Math.min(1, elapsed / duration);
      const eased = Math.round(startupEase(ratio) * 100);
      setProgress(eased);

      if (ratio < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        holdTimerRef.current = setTimeout(() => {
          setExiting(true);
          exitTimerRef.current = setTimeout(() => {
            setVisible(false);
            setExiting(false);
          }, EXIT_MS);
        }, HOLD_MS);
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      clearTimers();
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [visible, runKey, clearTimers, dismiss]);

  // Listen for manual replay (e.g., after login or from Settings)
  useEffect(() => {
    const onTrigger = () => {
      clearTimers();
      setExiting(false);
      setProgress(0);
      setRunKey((k) => k + 1);
      setVisible(true);
    };
    window.addEventListener(SPLASH_EVENT, onTrigger);
    return () => window.removeEventListener(SPLASH_EVENT, onTrigger);
  }, [clearTimers]);

  if (!visible) return null;

  return (
    <div
      key={runKey}
      role="status"
      aria-live="polite"
      aria-label="جاري تشغيل برنامج الجمال برنت"
      className={`no-print fixed inset-0 z-[100] flex items-center justify-center overflow-hidden bg-gradient-to-br from-[#060E1D] via-[#0F1E3A] to-[#132B52] p-4 transition-all duration-[450ms] ease-out ${
        exiting ? "pointer-events-none scale-[1.02] opacity-0" : "scale-100 opacity-100"
      }`}
    >
      {/* Subtle architectural grid */}
      <div className="splash-grid-bg pointer-events-none absolute inset-0" />

      {/* Ambient animated color orbs */}
      <div className="splash-orb pointer-events-none absolute -top-28 -right-24 h-96 w-96 rounded-full bg-blue-600/25 blur-3xl" />
      <div className="splash-orb-alt pointer-events-none absolute -bottom-28 -left-24 h-96 w-96 rounded-full bg-orange-500/20 blur-3xl" />
      <div className="pointer-events-none absolute top-1/2 left-1/2 h-[30rem] w-[30rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-500/10 blur-3xl" />

      {/* Center Fluent Glass Card */}
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/15 bg-white/[0.05] px-7 py-9 text-center text-white shadow-[0_30px_90px_-20px_rgba(0,0,0,0.75)] backdrop-blur-2xl sm:px-10 sm:py-11">
        {/* Top glowing gradient edge */}
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-blue-500 via-sky-400 to-orange-400" />

        {/* Logo emblem with rotating halo ring */}
        <div className="splash-logo-in relative mx-auto mb-6 flex h-32 w-32 items-center justify-center">
          {/* Outer animated gradient halo border (chasing light around rounded square) */}
          <div className="absolute inset-0 overflow-hidden rounded-[2rem] p-[2px]">
            <div
              className="splash-ring-spin absolute -inset-1/2"
              style={{
                background:
                  "conic-gradient(from 0deg, rgba(37,99,235,0.08), rgba(56,189,248,0.9), rgba(249,115,22,0.95), rgba(37,99,235,0.08))",
              }}
            />
            <div className="relative h-full w-full rounded-[calc(2rem-2px)] bg-[#0D1B35]" />
          </div>

          {/* Soft glow behind logo */}
          <div className="absolute inset-3 rounded-3xl bg-blue-500/30 blur-xl" />

          {/* Crisp white logo tile */}
          <div className="splash-float relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl bg-white p-2.5 shadow-[0_14px_35px_-8px_rgba(15,30,58,0.75)] ring-1 ring-white/60">
            <img
              src="/images/logo-mark.png"
              alt={APP_NAME_AR}
              className="h-full w-full object-contain"
            />
          </div>
        </div>

        {/* Brand Titles */}
        <div className="splash-fade-up-1">
          <h1 className="text-3xl font-extrabold tracking-tight text-white drop-shadow-xs sm:text-4xl">
            {APP_NAME_AR}
          </h1>
          <div
            className="mt-1.5 text-xs font-bold tracking-[0.3em] text-orange-400 sm:text-sm"
            dir="ltr"
          >
            {APP_NAME_EN}
          </div>
        </div>

        {/* Slogan & compact capability pills */}
        <div className="splash-fade-up-2 mt-3">
          <p className="text-sm font-medium text-slate-200/90">{APP_SLOGAN}</p>
          <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-slate-300/90">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5">
              <BookOpen className="h-3 w-3 text-sky-400" />
              مكتبة رقمية
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5">
              <Printer className="h-3 w-3 text-orange-400" />
              مركز طباعة
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5">
              <Sparkles className="h-3 w-3 text-blue-300" />
              إدارة متكاملة
            </span>
          </div>
        </div>

        {/* Animated Progress Bar */}
        <div className="splash-fade-up-3 mt-8">
          <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-white/10 ring-1 ring-white/10">
            {/* Subtle moving track sheen */}
            <div className="splash-shimmer pointer-events-none absolute inset-y-0 w-1/2 bg-gradient-to-l from-transparent via-white/15 to-transparent" />

            {/* Filled RTL progress bar */}
            <div
              className="relative h-full overflow-hidden rounded-full bg-gradient-to-l from-blue-500 via-sky-400 to-orange-400 shadow-[0_0_16px_rgba(56,189,248,0.65)] transition-[width] duration-100 ease-linear"
              style={{ width: `${Math.max(progress, 4)}%` }}
            >
              {/* Moving diagonal stripes */}
              <div className="splash-stripes absolute inset-0" />
              {/* Bright leading shimmer */}
              <div className="splash-shimmer absolute inset-y-0 w-1/2 bg-gradient-to-l from-transparent via-white/45 to-transparent" />
            </div>
          </div>

          {/* Status message + percentage */}
          <div className="mt-3 flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-medium text-slate-300">
              {getStepLabel(progress)}
            </span>
            <span
              className="shrink-0 font-bold text-orange-300 tabular-nums"
              dir="ltr"
            >
              {progress}%
            </span>
          </div>
        </div>

        {/* Footer row */}
        <div className="mt-7 flex items-center justify-between border-t border-white/10 pt-4 text-[11px] text-slate-400">
          <span>الإصدار 1.0 · نظام الإدارة المتكامل</span>
          <button
            type="button"
            onClick={dismiss}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            تخطي
            <ArrowLeft className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
