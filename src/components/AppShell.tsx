"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  BookOpen,
  Scissors,
  ShoppingBasket,
  Printer,
  ReceiptText,
  Boxes,
  Users,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
} from "lucide-react";
import clsx from "clsx";
import { APP_NAME_AR, APP_NAME_EN, APP_SLOGAN, ROLE_LABELS } from "@/lib/constants";
import { useToast } from "@/components/ui";

const ZOOM_MIN = 80;
const ZOOM_MAX = 130;
const ZOOM_STEP = 10;
const ZOOM_STORAGE_KEY = "algammal_zoom";

const NAV_ITEMS = [
  { href: "/", label: "لوحة التحكم", icon: LayoutDashboard },
  { href: "/library", label: "المكتبة الرقمية", icon: BookOpen },
  { href: "/pdf-studio", label: "استوديو PDF", icon: Scissors },
  { href: "/basket", label: "سلة الطالب والتسعير", icon: ShoppingBasket },
  { href: "/print-center", label: "مركز الطباعة", icon: Printer },
  { href: "/orders", label: "الطلبات والفواتير", icon: ReceiptText },
  { href: "/inventory", label: "المخزون", icon: Boxes },
  { href: "/contacts", label: "العملاء والموردون", icon: Users },
  { href: "/finance", label: "المالية والتقارير", icon: BarChart3 },
  { href: "/settings", label: "الإعدادات والنسخ", icon: Settings },
];

interface UserInfo {
  id: number;
  username: string;
  fullName: string;
  role: string;
}

interface SearchResults {
  books: { id: number; title: string; pageCount: number }[];
  orders: { id: number; orderNumber: string; customerName: string; status: string }[];
  customers: { id: number; name: string; phone: string | null }[];
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const [dark, setDark] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<UserInfo | null>(null);
  const [lowStock, setLowStock] = useState<{ id: number; name: string; currentQty: number; unit: string }[]>([]);
  const [openBaskets, setOpenBaskets] = useState(0);
  const [bellOpen, setBellOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const isInvoice = pathname.endsWith("/invoice");
  const isBare = pathname === "/login" || isInvoice;

  useEffect(() => {
    const saved = typeof window !== "undefined" ? localStorage.getItem("algammal_theme") : null;
    if (saved === "dark") {
      document.documentElement.classList.add("dark");
      setDark(true);
    }

    const savedZoomRaw = typeof window !== "undefined" ? localStorage.getItem(ZOOM_STORAGE_KEY) : null;
    if (savedZoomRaw) {
      const parsed = Number(savedZoomRaw);
      if (Number.isFinite(parsed) && parsed >= ZOOM_MIN && parsed <= ZOOM_MAX) {
        setZoom(parsed);
      }
    }

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    if (isInvoice || zoom === 100) {
      document.documentElement.style.fontSize = "";
    } else {
      document.documentElement.style.fontSize = `${zoom}%`;
    }
  }, [zoom, isInvoice]);

  const changeZoom = (next: number) => {
    const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, next));
    setZoom(clamped);
    localStorage.setItem(ZOOM_STORAGE_KEY, String(clamped));
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      toast("وضع ملء الشاشة غير متاح داخل هذا الإطار، يمكنك استخدام أزرار التكبير والتصغير أو فتح البرنامج في نافذة مستقلة.", "info");
    }
  };

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("algammal_theme", next ? "dark" : "light");
  };

  useEffect(() => {
    if (isBare) return;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user) setUser(d.user);
        else router.push("/login");
      })
      .catch(() => {});

    fetch("/api/dashboard")
      .then((r) => r.json())
      .then((d) => {
        if (d.lowStockItems) setLowStock(d.lowStockItems);
        if (typeof d.kpis?.openBaskets === "number") setOpenBaskets(d.kpis.openBaskets);
      })
      .catch(() => {});
  }, [pathname, isBare, router]);

  useEffect(() => {
    if (query.trim().length < 2) {
      setResults(null);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query.trim())}`)
        .then((r) => r.json())
        .then(setResults)
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setResults(null);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    router.push("/login");
  };

  if (isBare) {
    return <>{children}</>;
  }

  const currentNav = NAV_ITEMS.find((n) =>
    n.href === "/" ? pathname === "/" : pathname.startsWith(n.href)
  );

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0F1E3A] text-slate-100">
      {/* Brand Header */}
      <div className="flex items-center gap-3 border-b border-white/10 px-4 py-4">
        <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-white p-1 shadow-md">
          <img
            src="/images/logo-mark.png"
            alt={APP_NAME_AR}
            className="h-full w-full object-contain"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-base font-extrabold tracking-tight text-white">
            {APP_NAME_AR}
          </div>
          <div className="truncate text-[10px] font-semibold tracking-wider text-orange-400">
            {APP_NAME_EN}
          </div>
          <div className="truncate text-[10px] text-slate-300/80">{APP_SLOGAN}</div>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3">
        {NAV_ITEMS.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={clsx(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition whitespace-nowrap",
                active
                  ? "bg-blue-600/25 text-white shadow-inner"
                  : "text-slate-300 hover:bg-white/8 hover:text-white"
              )}
            >
              {active && (
                <span className="absolute right-0 top-1.5 bottom-1.5 w-1 rounded-l-full bg-orange-400" />
              )}
              <Icon
                className={clsx(
                  "h-4.5 w-4.5 shrink-0 transition",
                  active ? "text-orange-400" : "text-slate-400 group-hover:text-slate-200"
                )}
              />
              <span className="flex-1 truncate">{item.label}</span>
              {item.href === "/basket" && openBaskets > 0 && (
                <span className="rounded-full bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                  {openBaskets}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* User Footer */}
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5 rounded-xl bg-white/6 p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-orange-500 text-sm font-bold text-white">
            {user?.fullName?.slice(0, 1) || "أ"}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-bold text-white">
              {user?.fullName || "جاري التحميل..."}
            </div>
            <div className="truncate text-[11px] text-slate-300">
              {user ? ROLE_LABELS[user.role] || user.role : ""}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="تسجيل الخروج / تبديل المستخدم"
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-orange-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full overflow-x-hidden">
      {/* Desktop Right Sidebar (RTL first flex child = right side) */}
      <aside className="no-print hidden w-64 shrink-0 lg:block">
        <div className="fixed right-0 top-0 bottom-0 z-30 w-64 shadow-xl">
          {sidebarContent}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="relative w-64 shrink-0 shadow-2xl">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute left-3 top-4 z-10 rounded-lg bg-white/10 p-1 text-white"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </div>
          <div
            className="flex-1 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Command Bar */}
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur-md dark:border-slate-800 dark:bg-[#0F172A]/85 lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 lg:hidden dark:border-slate-700 dark:text-slate-300"
              aria-label="القائمة"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-slate-900 dark:text-white lg:text-lg">
                {currentNav?.label || APP_NAME_AR}
              </h1>
            </div>
          </div>

          {/* Global Search */}
          <div ref={searchRef} className="relative hidden min-w-0 max-w-md flex-1 md:block">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث سريع في الكتب، الطلبات، العملاء..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-9 pl-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            {results && (
              <div className="absolute right-0 left-0 top-full mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                {results.books.length === 0 &&
                results.orders.length === 0 &&
                results.customers.length === 0 ? (
                  <div className="p-3 text-center text-xs text-slate-500">لا توجد نتائج مطابقة</div>
                ) : (
                  <>
                    {results.books.length > 0 && (
                      <div className="mb-2">
                        <div className="px-2 py-1 text-[11px] font-bold text-slate-400">الكتب والمذكرات</div>
                        {results.books.map((b) => (
                          <Link
                            key={b.id}
                            href={`/library?q=${encodeURIComponent(b.title)}`}
                            onClick={() => {
                              setResults(null);
                              setQuery("");
                            }}
                            className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <span className="truncate">{b.title}</span>
                            <span className="text-xs text-slate-400 tabular-nums">{b.pageCount} ص</span>
                          </Link>
                        ))}
                      </div>
                    )}
                    {results.orders.length > 0 && (
                      <div className="mb-2">
                        <div className="px-2 py-1 text-[11px] font-bold text-slate-400">الطلبات</div>
                        {results.orders.map((o) => (
                          <Link
                            key={o.id}
                            href={`/orders?q=${encodeURIComponent(o.orderNumber)}`}
                            onClick={() => {
                              setResults(null);
                              setQuery("");
                            }}
                            className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <span className="font-semibold text-blue-600 tabular-nums">{o.orderNumber}</span>
                            <span className="truncate text-xs text-slate-500">{o.customerName}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                    {results.customers.length > 0 && (
                      <div>
                        <div className="px-2 py-1 text-[11px] font-bold text-slate-400">العملاء</div>
                        {results.customers.map((c) => (
                          <Link
                            key={c.id}
                            href="/contacts"
                            onClick={() => {
                              setResults(null);
                              setQuery("");
                            }}
                            className="flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <span>{c.name}</span>
                            <span className="text-xs text-slate-400 tabular-nums">{c.phone || ""}</span>
                          </Link>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right/Left Actions */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Page Zoom Controls */}
            <div
              dir="ltr"
              className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs dark:border-slate-700 dark:bg-slate-800"
              role="group"
              aria-label="تكبير وتصغير الصفحة"
            >
              <button
                type="button"
                onClick={() => changeZoom(zoom - ZOOM_STEP)}
                disabled={zoom <= ZOOM_MIN}
                title="تصغير الصفحة"
                aria-label="تصغير الصفحة"
                className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-blue-400"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => changeZoom(100)}
                title="إعادة الحجم الافتراضي (100%)"
                aria-label="إعادة الحجم الافتراضي"
                className={clsx(
                  "hidden min-w-[3rem] rounded-md px-1 py-1 text-center text-[11px] font-bold tabular-nums transition sm:inline-block",
                  zoom === 100
                    ? "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
                    : "bg-blue-50 text-blue-600 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                )}
              >
                {zoom}%
              </button>
              <button
                type="button"
                onClick={() => changeZoom(zoom + ZOOM_STEP)}
                disabled={zoom >= ZOOM_MAX}
                title="تكبير الصفحة"
                aria-label="تكبير الصفحة"
                className="rounded-lg p-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-blue-600 disabled:cursor-not-allowed disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-blue-400"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
            </div>

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 hover:text-blue-600 sm:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-blue-400"
              title={isFullscreen ? "إنهاء ملء الشاشة" : "تكبير لملء الشاشة"}
              aria-label={isFullscreen ? "إنهاء ملء الشاشة" : "تكبير لملء الشاشة"}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>

            <Link
              href="/basket"
              className="relative flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-orange-300 hover:text-orange-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 whitespace-nowrap"
            >
              <ShoppingBasket className="h-4 w-4 text-orange-500" />
              <span className="hidden sm:inline">السلال</span>
              {openBaskets > 0 && (
                <span className="rounded-full bg-orange-500 px-1.5 text-[10px] font-bold text-white tabular-nums">
                  {openBaskets}
                </span>
              )}
            </Link>

            <div className="relative">
              <button
                onClick={() => setBellOpen((v) => !v)}
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                title="تنبيهات المخزون"
              >
                <Bell className="h-4 w-4" />
                {lowStock.length > 0 && (
                  <span className="absolute -top-1 -left-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white tabular-nums">
                    {lowStock.length}
                  </span>
                )}
              </button>
              {bellOpen && (
                <div className="absolute left-0 top-full mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-2 flex items-center justify-between text-xs font-bold">
                    <span>تنبيهات انخفاض المخزون</span>
                    <button onClick={() => setBellOpen(false)} className="text-slate-400 hover:text-slate-600">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {lowStock.length === 0 ? (
                    <p className="py-3 text-center text-xs text-slate-500">جميع الأصناف أعلى من حد إعادة الطلب</p>
                  ) : (
                    <div className="space-y-1.5">
                      {lowStock.map((it) => (
                        <Link
                          key={it.id}
                          href="/inventory"
                          onClick={() => setBellOpen(false)}
                          className="flex items-center gap-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
                        >
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                          <span className="flex-1 truncate font-medium">{it.name}</span>
                          <span className="font-bold tabular-nums">
                            {it.currentQty} {it.unit}
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              title={dark ? "الوضع الفاتح" : "الوضع الداكن"}
            >
              {dark ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="min-w-0 flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
