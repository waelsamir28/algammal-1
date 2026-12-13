"use client";

import React, { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ReceiptText,
  Search,
  Wallet,
  Ban,
  Printer,
  Eye,
  Plus,
  Lock,
} from "lucide-react";
import { Card, Modal, Spinner, StatusBadge, useToast } from "@/components/ui";
import { formatEGP, parseEGPToPiasters } from "@/lib/money";
import { formatDateAr, formatDateTimeAr } from "@/lib/format";
import {
  COLOR_MODE_LABELS,
  ORDER_STATUS_LIST,
  ORDER_STATUS_META,
  PAYMENT_METHOD_LABELS,
  SIDE_MODE_LABELS,
} from "@/lib/constants";

interface OrderItem {
  id: number;
  titleSnapshot: string;
  pageCount: number;
  sheetsPerCopy: number;
  totalSheets: number;
  quantity: number;
  paperName: string;
  colorMode: string;
  sideMode: string;
  finishingSummary: string | null;
  unitPricePiasters: number;
  lineTotalPiasters: number;
}

interface Payment {
  id: number;
  amountPiasters: number;
  method: string;
  note: string | null;
  createdAt: string;
}

interface OrderRow {
  id: number;
  orderNumber: string;
  customerName: string;
  customerPhone: string | null;
  status: string;
  cancelReason: string | null;
  totalPages: number;
  totalSheets: number;
  subtotalPiasters: number;
  discountPiasters: number;
  totalPiasters: number;
  paidPiasters: number;
  remainingPiasters: number;
  deliveryDate: string | null;
  notes: string | null;
  createdAt: string;
  items: OrderItem[];
  invoice: { id: number; invoiceNumber: string; status: string } | null;
  payments: Payment[];
}

function OrdersContent() {
  const params = useSearchParams();
  const { toast } = useToast();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState(params.get("q") || "");
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<OrderRow | null>(null);
  const [payOrder, setPayOrder] = useState<OrderRow | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("cash");
  const [payNote, setPayNote] = useState("");

  const [cancelOrder, setCancelOrder] = useState<OrderRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const load = async () => {
    setLoading(true);
    const sp = new URLSearchParams();
    if (status !== "all") sp.set("status", status);
    if (q.trim()) sp.set("q", q.trim());
    const res = await fetch(`/api/orders?${sp.toString()}`, { cache: "no-store" });
    const data = await res.json();
    setOrders(data.orders || []);
    setLoading(false);
  };

  useEffect(() => {
    const t = setTimeout(load, 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, q]);

  const changeStatus = async (order: OrderRow, nextStatus: string) => {
    if (nextStatus === "cancelled") {
      setCancelOrder(order);
      return;
    }
    const res = await fetch(`/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "تعذر تحديث الحالة", "error");
      return;
    }
    toast(`تم تحديث حالة الطلب ${order.orderNumber}`);
    load();
  };

  const submitCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelOrder) return;
    const res = await fetch(`/api/orders/${cancelOrder.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "cancelled", cancelReason }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "تعذر الإلغاء", "error");
      return;
    }
    toast(`تم إلغاء الطلب ${cancelOrder.orderNumber} مع حفظ رقمه وسبب الإلغاء`);
    setCancelOrder(null);
    setCancelReason("");
    load();
  };

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payOrder) return;
    const res = await fetch(`/api/orders/${payOrder.id}/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amountPiasters: parseEGPToPiasters(payAmount),
        method: payMethod,
        note: payNote,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "تعذر تسجيل الدفعة", "error");
      return;
    }
    toast("تم تسجيل الدفعة وتحديث المتبقي بنجاح");
    setPayOrder(null);
    setPayAmount("");
    setPayNote("");
    load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            الطلبات والمبيعات وفواتير البيع العادية
          </h2>
          <p className="flex items-center gap-1.5 text-xs text-slate-500">
            <Lock className="h-3.5 w-3.5 text-slate-400" />
            ترقيم متسلسل غير قابل للحذف (يُستخدم الإلغاء مع تسجيل السبب) · بدون أي حقول ضريبية
          </p>
        </div>
        <Link href="/basket" className="fluent-btn-accent text-xs">
          <Plus className="h-4 w-4" />
          طلب جديد من السلة
        </Link>
      </div>

      {/* Filters */}
      <Card className="p-4 space-y-3">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="بحث برقم الطلب أو اسم العميل أو الهاتف..."
            className="fluent-input pr-9"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => setStatus("all")}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
              status === "all" ? "bg-[#0F1E3A] text-white" : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            الكل
          </button>
          {ORDER_STATUS_LIST.map((st) => (
            <button
              key={st}
              onClick={() => setStatus(st)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                status === st ? "bg-blue-600 text-white" : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              {ORDER_STATUS_META[st].label}
            </button>
          ))}
        </div>
      </Card>

      {loading ? (
        <Spinner />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-slate-900/60">
                <tr>
                  <th className="px-4 py-3">الطلب / الفاتورة</th>
                  <th className="px-4 py-3">العميل</th>
                  <th className="px-4 py-3">الصفحات / الأوراق</th>
                  <th className="px-4 py-3">الإجمالي</th>
                  <th className="px-4 py-3">المدفوع / المتبقي</th>
                  <th className="px-4 py-3">الحالة</th>
                  <th className="px-4 py-3">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {orders.map((o) => {
                  const meta = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.new;
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="font-extrabold text-blue-600 tabular-nums">{o.orderNumber}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {o.invoice?.invoiceNumber || "—"} · {formatDateAr(o.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold">{o.customerName}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">{o.customerPhone || "—"}</div>
                      </td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        {o.totalPages} ص / <strong>{o.totalSheets} ورقة</strong>
                      </td>
                      <td className="px-4 py-3 font-extrabold tabular-nums">{formatEGP(o.totalPiasters)}</td>
                      <td className="px-4 py-3 text-xs tabular-nums">
                        <div className="text-emerald-600 font-semibold">مدفوع: {formatEGP(o.paidPiasters)}</div>
                        <div className={o.remainingPiasters > 0 ? "text-amber-600 font-bold" : "text-slate-400"}>
                          متبقي: {formatEGP(o.remainingPiasters)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {o.status === "cancelled" ? (
                          <div>
                            <StatusBadge label={meta.label} colorClass={meta.color} dotClass={meta.dot} />
                            {o.cancelReason && (
                              <div className="mt-1 max-w-[160px] truncate text-[10px] text-rose-500" title={o.cancelReason}>
                                {o.cancelReason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <select
                            value={o.status}
                            onChange={(e) => changeStatus(o, e.target.value)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                          >
                            {ORDER_STATUS_LIST.filter((s) => s !== "cancelled").map((st) => (
                              <option key={st} value={st}>{ORDER_STATUS_META[st].label}</option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => setSelected(o)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                            title="التفاصيل"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <Link
                            href={`/orders/${o.id}/invoice`}
                            className="rounded-lg border border-blue-200 bg-blue-50 p-1.5 text-blue-600 hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/40"
                            title="طباعة فاتورة البيع العادية"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Link>
                          {o.status !== "cancelled" && o.remainingPiasters > 0 && (
                            <button
                              onClick={() => {
                                setPayOrder(o);
                                setPayAmount((o.remainingPiasters / 100).toFixed(2));
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-700"
                            >
                              <Wallet className="h-3 w-3" />
                              دفعة
                            </button>
                          )}
                          {o.status !== "cancelled" && (
                            <button
                              onClick={() => setCancelOrder(o)}
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                              title="إلغاء الطلب (مع سبب)"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Order Details Modal */}
      <Modal open={!!selected} onClose={() => setSelected(null)} title={`تفاصيل الطلب ${selected?.orderNumber}`} maxWidth="max-w-2xl">
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800">
                <div className="text-slate-400">العميل</div>
                <div className="font-bold">{selected.customerName}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800">
                <div className="text-slate-400">الفاتورة</div>
                <div className="font-bold tabular-nums">{selected.invoice?.invoiceNumber}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800">
                <div className="text-slate-400">التسليم</div>
                <div className="font-bold">{formatDateAr(selected.deliveryDate)}</div>
              </div>
              <div className="rounded-lg bg-slate-50 p-2.5 dark:bg-slate-800">
                <div className="text-slate-400">الإجمالي المثبّت</div>
                <div className="font-extrabold text-blue-600 tabular-nums">{formatEGP(selected.totalPiasters)}</div>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-bold">بنود الطلب (الأسعار مثبّتة وقت الإنشاء)</h4>
              <div className="space-y-1.5">
                {selected.items.map((it) => (
                  <div key={it.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                    <div>
                      <div className="font-bold">{it.titleSnapshot} × {it.quantity}</div>
                      <div className="text-[11px] text-slate-400">
                        {it.pageCount} ص ({it.sheetsPerCopy} ورقة/نسخة) · {it.paperName} · {COLOR_MODE_LABELS[it.colorMode]} · {SIDE_MODE_LABELS[it.sideMode]} · {it.finishingSummary}
                      </div>
                    </div>
                    <div className="font-extrabold tabular-nums">{formatEGP(it.lineTotalPiasters)}</div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-bold">سجل المدفوعات ({selected.payments.length})</h4>
              {selected.payments.length === 0 ? (
                <p className="text-slate-400">لا توجد مدفوعات مسجلة بعد.</p>
              ) : (
                <div className="space-y-1.5">
                  {selected.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-lg bg-emerald-50/70 px-3 py-2 dark:bg-emerald-950/30">
                      <span>{PAYMENT_METHOD_LABELS[p.method] || p.method} — {p.note || "دفعة"}</span>
                      <div className="text-left">
                        <span className="font-extrabold text-emerald-700 tabular-nums dark:text-emerald-300">{formatEGP(p.amountPiasters)}</span>
                        <div className="text-[10px] text-slate-400">{formatDateTimeAr(p.createdAt)}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Link href={`/orders/${selected.id}/invoice`} className="fluent-btn-primary text-xs">
                <ReceiptText className="h-3.5 w-3.5" />
                فتح فاتورة البيع العادية
              </Link>
            </div>
          </div>
        )}
      </Modal>

      {/* Payment Modal */}
      <Modal open={!!payOrder} onClose={() => setPayOrder(null)} title={`تسجيل دفعة — ${payOrder?.orderNumber}`}>
        <form onSubmit={submitPayment} className="space-y-3">
          <div className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            المتبقي الحالي: <strong className="tabular-nums">{formatEGP(payOrder?.remainingPiasters)}</strong>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">المبلغ المدفوع (ج.م)</label>
            <input type="number" step="0.25" min="0.25" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="fluent-input tabular-nums" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">طريقة الدفع</label>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="fluent-input">
              <option value="cash">نقدي</option>
              <option value="partial">دفع جزئي</option>
              <option value="full">دفع كامل</option>
              <option value="transfer">تحويل / محفظة</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">ملاحظة</label>
            <input value={payNote} onChange={(e) => setPayNote(e.target.value)} className="fluent-input" placeholder="مثال: سداد باقي الحساب عند الاستلام" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPayOrder(null)} className="fluent-btn-secondary">إلغاء</button>
            <button type="submit" className="fluent-btn-primary bg-emerald-600 hover:bg-emerald-700">حفظ الدفعة</button>
          </div>
        </form>
      </Modal>

      {/* Cancel Order Modal (mandatory reason, NO DELETE) */}
      <Modal open={!!cancelOrder} onClose={() => setCancelOrder(null)} title={`إلغاء الطلب ${cancelOrder?.orderNumber}`}>
        <form onSubmit={submitCancel} className="space-y-3">
          <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800">
            لا يُسمح بحذف الطلبات أو الفواتير للحفاظ على تسلسل الأرقام. سيتم إلغاء الطلب والفاتورة المرتبطة به مع توثيق سبب الإلغاء.
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold">سبب الإلغاء (إلزامي) *</label>
            <textarea
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={3}
              className="fluent-input"
              required
              placeholder="مثال: طلب العميل تغيير النسخة..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCancelOrder(null)} className="fluent-btn-secondary">تراجع</button>
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">
              <Ban className="h-4 w-4" />
              تأكيد الإلغاء
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <OrdersContent />
    </Suspense>
  );
}
