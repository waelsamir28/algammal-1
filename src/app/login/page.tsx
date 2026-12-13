"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, User, LogIn, ShieldCheck } from "lucide-react";
import { APP_NAME_AR, APP_NAME_EN, APP_SLOGAN } from "@/lib/constants";
import { triggerSplashScreen } from "@/components/SplashScreen";

const DEMO_ACCOUNTS = [
  { label: "مدير النظام", user: "admin", pass: "admin123" },
  { label: "موظف مبيعات", user: "sales", pass: "sales123" },
  { label: "موظف طباعة", user: "printer", pass: "printer123" },
  { label: "مسؤول مخزون", user: "inventory", pass: "inv123" },
];

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("admin123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "فشل تسجيل الدخول");
        return;
      }
      triggerSplashScreen();
      router.push("/");
      router.refresh();
    } catch {
      setError("تعذر الاتصال بالخادم");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#0F1E3A] via-[#162B52] to-[#0B1220] p-4">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-white/15 bg-white/95 shadow-2xl backdrop-blur-xl dark:bg-[#111A2E]/95">
        <div className="bg-gradient-to-l from-[#0F1E3A] to-[#1D396B] px-6 py-7 text-center text-white">
          <div className="mx-auto mb-3 h-16 w-16 overflow-hidden rounded-2xl bg-white p-1.5 shadow-lg">
            <img src="/images/logo-mark.png" alt={APP_NAME_AR} className="h-full w-full object-contain" />
          </div>
          <h1 className="text-2xl font-extrabold">{APP_NAME_AR}</h1>
          <div className="text-xs font-bold tracking-widest text-orange-400">{APP_NAME_EN}</div>
          <p className="mt-1 text-xs text-slate-300">{APP_SLOGAN}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          <div className="text-center">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">تسجيل الدخول للنظام</h2>
            <p className="text-xs text-slate-500">كلمات المرور محمية بتشفير bcrypt</p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              اسم المستخدم
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="fluent-input pr-9"
                required
                dir="ltr"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              كلمة المرور
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="fluent-input pr-9"
                required
                dir="ltr"
              />
            </div>
          </div>

          <button type="submit" disabled={loading} className="fluent-btn-primary w-full py-2.5">
            <LogIn className="h-4 w-4" />
            {loading ? "جاري التحقق..." : "دخول"}
          </button>

          <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
              حسابات تجريبية جاهزة (اضغط للتعبئة):
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.user}
                  type="button"
                  onClick={() => {
                    setUsername(acc.user);
                    setPassword(acc.pass);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-right text-xs transition hover:border-blue-400 hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800"
                >
                  <div className="font-bold text-slate-800 dark:text-slate-200">{acc.label}</div>
                  <div className="text-[10px] text-slate-400" dir="ltr">
                    {acc.user} / {acc.pass}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
