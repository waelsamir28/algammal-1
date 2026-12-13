"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Layers,
  Clock,
  CheckCircle2,
  TrendingUp,
  Wallet,
  AlertTriangle,
  ArrowLeft,
  ShoppingBasket,
  Printer,
  Plus,
  ReceiptText,
  Activity,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { Card, Spinner, StatusBadge } from "@/components/ui";
import { formatEGP } from "@/lib/money";
import { formatDateTimeAr } from "@/lib/format";
import { ORDER_STATUS_META } from "@/lib/constants";

interface DashboardData {
  kpis: {
    totalBooks: number;
    totalParts: number;
    newOrdersCount: number;
    inProgressOrdersCount: number;
    readyOrdersCount: number;
    todaySalesPiasters: number;
    monthSalesPiasters: number;
    monthCollectedPiasters: number;
    monthExpensesPiasters: number;
    monthGrossProfitPiasters: number;
    totalSalesPiasters: number;
    totalExpensesPiasters: number;
    totalGrossProfitPiasters: number;
    totalReceivablesPiasters: number;
    lowStockCount: number;
    openBaskets: number;
    pendingPrintJobs: number;
  };
  chart: {
    date: string;
    label: string;
    salesEgp: number;
    collectedEgp: number;
    expensesEgp: number;
  }[];
  recentOrders: {
    id: number;
    orderNumber: string;
    customerName: string;
    totalPages: number;
    totalSheets: number;
    totalPiasters: number;
    paidPiasters: number;
    remainingPiasters: number;
    status: string;
    createdAt: string;
  }[];
  lowStockItems: {
    id: number;
    code: string;
    name: string;
    currentQty: number;
    reorderLevel: number;
    unit: string;
  }[];
  topBooks: {
    id: number;
    title: string;
    pageCount: number;
    usageCount: number;
    coverUrl: string | null;
  }[];
  recentActivity: {
    id: number;
    action: string;
    details: string | null;
    createdAt: string;
    userName: string | null;
  }[];
}

export default function DashboardPage() {
  const [range, setRange] = useState<"week" | "month">("week");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async (r: "week" | "month") => {
    setLoading(true);
    try {
      const res = await fetch(`/api/dashboard?range=${r}`, { cache: "no-store" });
      const json = await res.json();
      setData(json);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(range);
  }, [range]);

  if (loading && !data) return <Spinner label="جاري تحميل لوحة التحكم..." />;
  if (!data?.kpis) {
    return (
      <Card className="p-8 text-center text-sm text-slate-500">
        تعذر تحميل بيانات لوحة التحكم. تأكد من تهيئة قاعدة البيانات.
      </Card>
    );
  }

  const k = data.kpis;

  const kpiCards = [
    {
      label: "المكتبة الرقمية",
      value: `${k.totalBooks} كتاب`,
      sub: `${k.totalParts} جزء مقسّم`,
      icon: BookOpen,
      accent: "bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400",
      href: "/library",
    },
    {
      label: "طلبات جديدة وقيد التنفيذ",
      value: `${k.newOrdersCount + k.inProgressOrdersCount}`,
      sub: `${k.newOrdersCount} جديد · ${k.readyOrdersCount} جاهز للاستلام`,
      icon: Clock,
      accent: "bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-400",
      href: "/orders",
    },
    {
      label: "مبيعات اليوم",
      value: formatEGP(k.todaySalesPiasters),
      sub: `الشهر: ${formatEGP(k.monthSalesPiasters)}`,
      icon: TrendingUp,
      accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
      href: "/finance",
    },
    {
      label: "مجمل ربح الشهر",
      value: formatEGP(k.monthGrossProfitPiasters),
      sub: `مصروفات: ${formatEGP(k.monthExpensesPiasters)}`,
      icon: Wallet,
      accent: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400",
      href: "/finance",
    },
    {
      label: "مبالغ مستحقة (آجل)",
      value: formatEGP(k.totalReceivablesPiasters),
      sub: `محصّل الشهر: ${formatEGP(k.monthCollectedPiasters)}`,
      icon: ReceiptText,
      accent: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
      href: "/contacts",
    },
    {
      label: "مهام طباعة نشطة",
      value: `${k.pendingPrintJobs}`,
      sub: `${k.openBaskets} سلة طالب مفتوحة`,
      icon: Printer,
      accent: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400",
      href: "/print-center",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner + Quick Actions */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl bg-gradient-to-l from-[#0F1E3A] via-[#172D56] to-[#1E3A6E] p-5 text-white shadow-md sm:flex-row sm:items-center">
        <div>
          <div className="text-xs font-semibold text-orange-300">الجمال برنت — ALGAMMAL PRINT</div>
          <h2 className="mt-1 text-xl font-extrabold">مرحباً بك في مركز إدارة المكتبة والطباعة</h2>
          <p className="mt-1 text-xs text-slate-300">
            مكتبتك .. وطابعتك .. في مكان واحد — فواتير بيع عادية فقط (بدون أي حسابات ضريبية)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/basket" className="fluent-btn-accent">
            <ShoppingBasket className="h-4 w-4" />
            طلب جديد / سلة
          </Link>
          <Link
            href="/library?new=1"
            className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/20"
          >
            <Plus className="h-4 w-4" />
            إضافة كتاب PDF
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} href={c.href} className="group block">
              <Card className="flex items-center gap-4 p-4 transition group-hover:-translate-y-0.5 group-hover:border-blue-300 group-hover:shadow-md dark:group-hover:border-blue-700">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${c.accent}`}>
                  <Icon className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-medium text-slate-500 dark:text-slate-400">
                    {c.label}
                  </div>
                  <div className="mt-0.5 truncate text-xl font-extrabold text-slate-900 tabular-nums dark:text-white">
                    {c.value}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-400 tabular-nums">{c.sub}</div>
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Chart + Low Stock */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                حركة المبيعات والتحصيل والمصروفات
              </h3>
              <p className="text-xs text-slate-500">مقارنة مالية دقيقة بالجنيه المصري</p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                onClick={() => setRange("week")}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  range === "week"
                    ? "bg-white text-blue-600 shadow-xs dark:bg-slate-900 dark:text-blue-400"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                أسبوعي
              </button>
              <button
                onClick={() => setRange("month")}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  range === "month"
                    ? "bg-white text-blue-600 shadow-xs dark:bg-slate-900 dark:text-blue-400"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                شهري
              </button>
            </div>
          </div>
          <div className="h-64 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.chart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F97316" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#F97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid #e2e8f0",
                    fontSize: 12,
                    direction: "rtl",
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="salesEgp"
                  name="المبيعات (ج.م)"
                  stroke="#2563EB"
                  strokeWidth={2.2}
                  fill="url(#salesGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="collectedEgp"
                  name="المحصّل (ج.م)"
                  stroke="#10B981"
                  strokeWidth={2}
                  fill="url(#colGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="expensesEgp"
                  name="المصروفات (ج.م)"
                  stroke="#F97316"
                  strokeWidth={1.8}
                  fill="url(#expGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Low Stock Alerts */}
        <Card className="flex flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4.5 w-4.5 text-amber-500" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">تنبيهات المخزون</h3>
            </div>
            <Link href="/inventory" className="text-xs font-semibold text-blue-600 hover:underline">
              إدارة المخزون
            </Link>
          </div>
          {data.lowStockItems.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 py-8 text-center text-xs text-slate-500">
              <CheckCircle2 className="h-8 w-8 text-emerald-500" />
              <span>جميع أصناف المخزون في المستوى الآمن</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.lowStockItems.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between rounded-xl border border-amber-200/80 bg-amber-50/70 p-3 dark:border-amber-900/60 dark:bg-amber-950/30"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                      {it.name}
                    </div>
                    <div className="text-[11px] text-slate-500 tabular-nums">
                      {it.code} · الحد: {it.reorderLevel} {it.unit}
                    </div>
                  </div>
                  <div className="shrink-0 rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-extrabold text-rose-700 tabular-nums dark:bg-rose-950 dark:text-rose-300">
                    {it.currentQty} {it.unit}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Orders + Top Books & Activity */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="overflow-hidden xl:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">أحدث الطلبات</h3>
            <Link
              href="/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
            >
              عرض الكل
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">رقم الطلب</th>
                  <th className="px-4 py-3">العميل</th>
                  <th className="px-4 py-3">الصفحات / الأوراق</th>
                  <th className="px-4 py-3">الإجمالي</th>
                  <th className="px-4 py-3">المتبقي</th>
                  <th className="px-4 py-3">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.recentOrders.map((o) => {
                  const meta = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.new;
                  return (
                    <tr
                      key={o.id}
                      className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 font-bold text-blue-600 tabular-nums dark:text-blue-400">
                        <Link href={`/orders?q=${o.orderNumber}`} className="hover:underline">
                          {o.orderNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium">{o.customerName}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums">
                        {o.totalPages} ص / <span className="font-bold text-slate-700 dark:text-slate-200">{o.totalSheets} ورقة</span>
                      </td>
                      <td className="px-4 py-3 font-bold tabular-nums">{formatEGP(o.totalPiasters)}</td>
                      <td className="px-4 py-3 tabular-nums">
                        <span
                          className={
                            o.remainingPiasters > 0
                              ? "font-semibold text-amber-600 dark:text-amber-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          }
                        >
                          {o.remainingPiasters > 0 ? formatEGP(o.remainingPiasters) : "مسدد"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge label={meta.label} colorClass={meta.color} dotClass={meta.dot} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="space-y-6">
          {/* Top Books */}
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <Layers className="h-4.5 w-4.5 text-blue-600" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">أكثر المذكرات طلباً</h3>
            </div>
            <div className="space-y-2.5">
              {data.topBooks.map((b, idx) => (
                <div key={b.id} className="flex items-center gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-xs font-bold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                    {idx + 1}
                  </span>
                  <img
                    src={b.coverUrl || "/images/covers/math-cover.jpg"}
                    alt={b.title}
                    className="h-10 w-8 shrink-0 rounded object-cover shadow-xs"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                      {b.title}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">{b.pageCount} صفحة</div>
                  </div>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700 tabular-nums dark:bg-blue-950/60 dark:text-blue-300">
                    {b.usageCount}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          {/* Recent Activity */}
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <Activity className="h-4.5 w-4.5 text-orange-500" />
              <h3 className="text-base font-bold text-slate-900 dark:text-white">آخر العمليات</h3>
            </div>
            <div className="space-y-2.5">
              {data.recentActivity.slice(0, 5).map((a) => (
                <div key={a.id} className="border-r-2 border-blue-500/40 pr-2.5 text-xs">
                  <div className="font-bold text-slate-800 dark:text-slate-200">{a.action}</div>
                  {a.details && <div className="truncate text-slate-500">{a.details}</div>}
                  <div className="text-[10px] text-slate-400">
                    {a.userName || "النظام"} · {formatDateTimeAr(a.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
