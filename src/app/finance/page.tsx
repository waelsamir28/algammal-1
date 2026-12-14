"use client";

import React, { useEffect, useState } from "react";
import {
  Download,
  Plus,
  Trash2,
  Printer,
  TrendingUp,
  Wallet,
  Banknote,
  AlertCircle,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Card, Modal, Spinner, useToast } from "@/components/ui";
import { formatEGP, parseEGPToPiasters } from "@/lib/money";
import { formatDateAr } from "@/lib/format";
import { EXPENSE_CATEGORY_LABELS } from "@/lib/constants";

interface ReportData {
  summary: {
    ordersCount: number;
    totalSalesPiasters: number;
    totalDiscountsPiasters: number;
    totalCostPiasters: number;
    grossProfitPiasters: number;
    totalExpensesPiasters: number;
    accountingNetProfitPiasters: number;
    collectedCashPiasters: number;
    creditSalesPiasters: number;
    supplierPaidPiasters: number;
    netCashFlowPiasters: number;
    totalSheetsPrinted: number;
    totalReceivablesPiasters: number;
    overdueCount: number;
    inventoryValuePiasters: number;
  };
  expensesByCategory: { category: string; label: string; amountEgp: number; amountPiasters: number }[];
  topItems: { title: string; qty: number; revenuePiasters: number; sheets: number }[];
  receivables: { id: number; orderNumber: string; customerName: string; remainingPiasters: number }[];
}

interface ExpenseRow {
  id: number;
  title: string;
  category: string;
  amountPiasters: number;
  expenseDate: string;
  note: string | null;
}

export default function FinancePage() {
  const { toast } = useToast();
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

  const [from, setFrom] = useState(monthAgo);
  const [to, setTo] = useState(today);
  const [report, setReport] = useState<ReportData | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [expOpen, setExpOpen] = useState(false);
  const [expTitle, setExpTitle] = useState("");
  const [expCat, setExpCat] = useState("operating");
  const [expAmt, setExpAmt] = useState("");
  const [expDate, setExpDate] = useState(today);
  const [expNote, setExpNote] = useState("");

  const load = async () => {
    setLoading(true);
    const [rRes, eRes] = await Promise.all([
      fetch(`/api/reports?from=${from}&to=${to}`, { cache: "no-store" }),
      fetch("/api/expenses", { cache: "no-store" }),
    ]);
    setReport(await rRes.json());
    setExpenses((await eRes.json()).expenses || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/expenses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: expTitle,
        category: expCat,
        amountPiasters: parseEGPToPiasters(expAmt),
        expenseDate: expDate,
        note: expNote,
      }),
    });
    if (res.ok) {
      toast("تم تسجيل المصروف");
      setExpOpen(false);
      setExpTitle("");
      setExpAmt("");
      setExpNote("");
      load();
    }
  };

  const deleteExpense = async (id: number) => {
    if (!confirm("حذف هذا المصروف؟")) return;
    await fetch(`/api/expenses?id=${id}`, { method: "DELETE" });
    load();
  };

  if (loading && !report) return <Spinner />;
  const s = report?.summary;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button className="fluent-btn-primary text-xs" onClick={() => { setFrom(today); setTo(today); }}>تقرير مبيعات اليوم</button>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="fluent-input w-auto text-xs" />
          <span className="text-xs text-slate-400">إلى</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="fluent-input w-auto text-xs" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={`/api/reports?from=${from}&to=${to}&type=summary&format=csv`} className="fluent-btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" />
            تصدير ملخص (Excel CSV)
          </a>
          <a href={`/api/reports?from=${from}&to=${to}&type=orders&format=csv`} className="fluent-btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" />
            تقرير المبيعات CSV
          </a>
          <a href={`/api/reports?type=inventory&format=csv`} className="fluent-btn-secondary text-xs">
            <Download className="h-3.5 w-3.5" />
            المخزون CSV
          </a>
          <button onClick={() => window.print()} className="fluent-btn-secondary text-xs">
            <Printer className="h-3.5 w-3.5" />
            طباعة / PDF
          </button>
          <button onClick={() => setExpOpen(true)} className="fluent-btn-accent text-xs">
            <Plus className="h-3.5 w-3.5" />
            تسجيل مصروف
          </button>
        </div>
      </div>

      {s && from === to && <Card className="p-4"><h3 className="font-bold">ملخص المبيعات اليومية — {from}</h3><p className="mt-2 text-sm">عدد الطلبات: {s.ordersCount} · إجمالي المبيعات: {formatEGP(s.totalSalesPiasters)} · المبالغ المحصلة: {formatEGP(s.collectedCashPiasters)}</p></Card>}
      {/* Accounting vs Cash Flow Separation */}
      {s && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-blue-600" />
              <div>
                <h3 className="text-sm font-extrabold">الربح المحاسبي (الاستحقاق)</h3>
                <p className="text-[11px] text-slate-400">يشمل المبيعات النقدية والآجلة — بدون ضرائب</p>
              </div>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">إجمالي المبيعات ({s.ordersCount} طلب):</span>
                <span className="font-bold tabular-nums">{formatEGP(s.totalSalesPiasters)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">تكلفة الخامات والطباعة:</span>
                <span className="font-semibold text-rose-600 tabular-nums">-{formatEGP(s.totalCostPiasters)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                <span className="font-semibold">مجمل الربح:</span>
                <span className="font-bold text-blue-600 tabular-nums">{formatEGP(s.grossProfitPiasters)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">المصروفات التشغيلية والإدارية:</span>
                <span className="font-semibold text-rose-600 tabular-nums">-{formatEGP(s.totalExpensesPiasters)}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-slate-50 p-3 text-base font-extrabold dark:bg-slate-800">
                <span>صافي الربح المحاسبي:</span>
                <span className={s.accountingNetProfitPiasters >= 0 ? "text-emerald-600 tabular-nums" : "text-rose-600 tabular-nums"}>
                  {formatEGP(s.accountingNetProfitPiasters)}
                </span>
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2">
              <Banknote className="h-5 w-5 text-emerald-600" />
              <div>
                <h3 className="text-sm font-extrabold">التدفق النقدي والتحصيل الفعلي</h3>
                <p className="text-[11px] text-slate-400">فصل واضح بين الإيرادات المحصلة والمبيعات الآجلة</p>
              </div>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">الإيرادات المحصلة فعلياً:</span>
                <span className="font-bold text-emerald-600 tabular-nums">{formatEGP(s.collectedCashPiasters)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">مبيعات آجلة (غير محصلة بعد):</span>
                <span className="font-semibold text-amber-600 tabular-nums">{formatEGP(s.creditSalesPiasters)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">مصروفات الفترة:</span>
                <span className="font-semibold text-rose-600 tabular-nums">-{formatEGP(s.totalExpensesPiasters)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">مدفوعات الموردين:</span>
                <span className="font-semibold text-rose-600 tabular-nums">-{formatEGP(s.supplierPaidPiasters)}</span>
              </div>
              <div className="flex justify-between rounded-xl bg-slate-50 p-3 text-base font-extrabold dark:bg-slate-800">
                <span>صافي التدفق النقدي:</span>
                <span className={s.netCashFlowPiasters >= 0 ? "text-emerald-600 tabular-nums" : "text-rose-600 tabular-nums"}>
                  {formatEGP(s.netCashFlowPiasters)}
                </span>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Extra KPIs */}
      {s && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="p-3.5 text-center">
            <div className="text-[11px] text-slate-400">استهلاك الورق المؤكد</div>
            <div className="mt-1 text-lg font-extrabold tabular-nums">{s.totalSheetsPrinted} ورقة</div>
          </Card>
          <Card className="p-3.5 text-center">
            <div className="text-[11px] text-slate-400">إجمالي المستحقات</div>
            <div className="mt-1 text-lg font-extrabold text-amber-600 tabular-nums">{formatEGP(s.totalReceivablesPiasters)}</div>
          </Card>
          <Card className="p-3.5 text-center">
            <div className="text-[11px] text-slate-400">قيمة المخزون الحالي</div>
            <div className="mt-1 text-lg font-extrabold text-blue-600 tabular-nums">{formatEGP(s.inventoryValuePiasters)}</div>
          </Card>
          <Card className="p-3.5 text-center">
            <div className="text-[11px] text-slate-400">أعمال متأخرة</div>
            <div className="mt-1 text-lg font-extrabold text-rose-600 tabular-nums">{s.overdueCount} طلب</div>
          </Card>
        </div>
      )}

      {/* Expenses Chart + Top Items */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-bold">توزيع المصروفات حسب التصنيف</h3>
          <div className="h-56" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report?.expensesByCategory || []}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Bar dataKey="amountEgp" name="المبلغ (ج.م)" fill="#F97316" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5">
          <h3 className="mb-3 text-sm font-bold">أكثر الكتب والأجزاء مبيعاً في الفترة</h3>
          <div className="space-y-2 text-xs">
            {(report?.topItems || []).map((it, i) => (
              <div key={i} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                <span className="truncate font-semibold">{i + 1}. {it.title}</span>
                <span className="shrink-0 font-bold text-blue-600 tabular-nums">
                  {it.qty} نسخة · {formatEGP(it.revenuePiasters)}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Expenses Ledger */}
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-orange-500" />
            <h3 className="text-sm font-bold">سجل المصروفات</h3>
          </div>
          <a href={`/api/reports?from=${from}&to=${to}&type=expenses&format=csv`} className="text-xs font-semibold text-blue-600 hover:underline">
            تصدير CSV
          </a>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-500 dark:bg-slate-900/60">
              <tr>
                <th className="px-4 py-2.5">التاريخ</th>
                <th className="px-4 py-2.5">البيان</th>
                <th className="px-4 py-2.5">التصنيف</th>
                <th className="px-4 py-2.5">المبلغ</th>
                <th className="px-4 py-2.5">ملاحظات</th>
                <th className="no-print px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {expenses.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-2.5 text-slate-400">{formatDateAr(e.expenseDate)}</td>
                  <td className="px-4 py-2.5 font-bold">{e.title}</td>
                  <td className="px-4 py-2.5">{EXPENSE_CATEGORY_LABELS[e.category] || e.category}</td>
                  <td className="px-4 py-2.5 font-extrabold text-rose-600 tabular-nums">{formatEGP(e.amountPiasters)}</td>
                  <td className="px-4 py-2.5 text-slate-400">{e.note || "—"}</td>
                  <td className="no-print px-4 py-2.5">
                    <button onClick={() => deleteExpense(e.id)} className="text-rose-500 hover:text-rose-700">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Receivables */}
      {report && report.receivables.length > 0 && (
        <Card className="p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-amber-700 dark:text-amber-400">
            <AlertCircle className="h-4 w-4" />
            المبالغ المستحقة على العملاء ({report.receivables.length} طلب)
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {report.receivables.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950/30">
                <div>
                  <div className="font-bold">{r.customerName}</div>
                  <div className="text-[10px] text-slate-500 tabular-nums">{r.orderNumber}</div>
                </div>
                <span className="font-extrabold text-amber-700 tabular-nums">{formatEGP(r.remainingPiasters)}</span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Add Expense Modal */}
      <Modal open={expOpen} onClose={() => setExpOpen(false)} title="تسجيل مصروف جديد">
        <form onSubmit={addExpense} className="space-y-3">
          <input value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="بيان المصروف *" className="fluent-input" required />
          <div className="grid grid-cols-2 gap-3">
            <select value={expCat} onChange={(e) => setExpCat(e.target.value)} className="fluent-input">
              {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input type="number" step="0.5" min="1" value={expAmt} onChange={(e) => setExpAmt(e.target.value)} placeholder="المبلغ (ج.م) *" className="fluent-input tabular-nums" required />
          </div>
          <input type="date" value={expDate} onChange={(e) => setExpDate(e.target.value)} className="fluent-input" />
          <input value={expNote} onChange={(e) => setExpNote(e.target.value)} placeholder="ملاحظات" className="fluent-input" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setExpOpen(false)} className="fluent-btn-secondary">إلغاء</button>
            <button type="submit" className="fluent-btn-primary">حفظ المصروف</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
