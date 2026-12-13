"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Printer, ArrowRight } from "lucide-react";
import { formatEGP } from "@/lib/money";
import { formatDateAr, formatDateTimeAr } from "@/lib/format";
import { COLOR_MODE_LABELS, SIDE_MODE_LABELS } from "@/lib/constants";
import { Spinner } from "@/components/ui";

interface InvoicePayload {
  order: {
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
  };
  invoice: {
    invoiceNumber: string;
    status: string;
    issuedAt: string;
  } | null;
  items: {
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
  }[];
  payments: {
    id: number;
    amountPiasters: number;
    method: string;
    createdAt: string;
  }[];
}

export default function OrdinaryInvoicePage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<InvoicePayload | null>(null);
  const [shop, setShop] = useState<Record<string, string>>({});

  useEffect(() => {
    Promise.all([
      fetch(`/api/orders/${params.id}`).then((r) => r.json()),
      fetch("/api/settings").then((r) => r.json()),
    ]).then(([o, s]) => {
      setData(o);
      setShop(s.settings || {});
    });
  }, [params.id]);

  if (!data?.order) return <Spinner label="جاري تجهيز فاتورة البيع..." />;

  const { order, invoice, items } = data;

  return (
    <div className="min-h-screen bg-slate-100 p-4 sm:p-8 print:bg-white print:p-0">
      {/* Toolbar (hidden when printing) */}
      <div className="no-print mx-auto mb-4 flex max-w-3xl items-center justify-between gap-2">
        <Link href="/orders" className="fluent-btn-secondary text-xs">
          <ArrowRight className="h-4 w-4" />
          العودة للطلبات
        </Link>
        <button onClick={() => window.print()} className="fluent-btn-primary text-xs">
          <Printer className="h-4 w-4" />
          طباعة / حفظ PDF
        </button>
      </div>

      {/* Printable Ordinary Sales Invoice (STRICTLY NO TAX / VAT / E-INVOICE) */}
      <div className="print-sheet mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-8 text-slate-900 shadow-lg">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b-2 border-[#0F1E3A] pb-5">
          <div className="flex items-center gap-3">
            <img src="/images/logo-mark.png" alt="Logo" className="h-14 w-14 rounded-xl object-contain" />
            <div>
              <h1 className="text-2xl font-extrabold text-[#0F1E3A]">
                {shop.shop_name_ar || "الجمال برنت"}
              </h1>
              <div className="text-xs font-bold tracking-wider text-orange-600">
                {shop.shop_name_en || "ALGAMMAL PRINT"}
              </div>
              <div className="mt-0.5 text-[11px] text-slate-500">
                {shop.shop_slogan || "مكتبتك .. وطابعتك .. في مكان واحد"}
              </div>
            </div>
          </div>
          <div className="text-left">
            <div className="inline-block rounded-lg bg-[#0F1E3A] px-3 py-1 text-sm font-extrabold text-white">
              فاتورة بيع عادية
            </div>
            <div className="mt-2 space-y-0.5 text-xs tabular-nums">
              <div>
                <span className="text-slate-500">رقم الفاتورة: </span>
                <strong className="text-blue-700">{invoice?.invoiceNumber || "—"}</strong>
              </div>
              <div>
                <span className="text-slate-500">رقم الطلب: </span>
                <strong>{order.orderNumber}</strong>
              </div>
              <div>
                <span className="text-slate-500">التاريخ: </span>
                <span>{formatDateTimeAr(invoice?.issuedAt || order.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>

        {order.status === "cancelled" && (
          <div className="mt-4 rounded-xl border-2 border-rose-500 bg-rose-50 p-3 text-center text-sm font-extrabold text-rose-700">
            فاتورة ملغاة — السبب: {order.cancelReason || "غير محدد"}
          </div>
        )}

        {/* Customer & Shop Info */}
        <div className="mt-5 grid grid-cols-2 gap-4 text-xs">
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="mb-1 font-bold text-slate-400">بيانات العميل</div>
            <div className="text-sm font-extrabold">{order.customerName}</div>
            {order.customerPhone && <div className="mt-0.5 tabular-nums">{order.customerPhone}</div>}
            {order.deliveryDate && (
              <div className="mt-1 text-slate-500">موعد التسليم: {formatDateAr(order.deliveryDate)}</div>
            )}
          </div>
          <div className="rounded-xl bg-slate-50 p-3.5">
            <div className="mb-1 font-bold text-slate-400">بيانات المكتبة</div>
            <div>{shop.shop_address || "القاهرة - مصر"}</div>
            <div className="mt-0.5 tabular-nums">{shop.shop_phone || ""}</div>
          </div>
        </div>

        {/* Items Table */}
        <table className="mt-6 w-full border-collapse text-right text-xs">
          <thead>
            <tr className="border-y border-slate-300 bg-slate-100 font-bold text-slate-700">
              <th className="px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">البيان (الكتاب / الجزء)</th>
              <th className="px-3 py-2.5">المواصفات</th>
              <th className="px-3 py-2.5">ص / ورق</th>
              <th className="px-3 py-2.5">الكمية</th>
              <th className="px-3 py-2.5">سعر النسخة</th>
              <th className="px-3 py-2.5">الإجمالي</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {items.map((it, idx) => (
              <tr key={it.id}>
                <td className="px-3 py-2.5 tabular-nums">{idx + 1}</td>
                <td className="px-3 py-2.5 font-bold">{it.titleSnapshot}</td>
                <td className="px-3 py-2.5 text-[11px] text-slate-600">
                  {COLOR_MODE_LABELS[it.colorMode]} · {SIDE_MODE_LABELS[it.sideMode]}
                  <br />
                  {it.finishingSummary || "بدون تشطيب"}
                </td>
                <td className="px-3 py-2.5 tabular-nums">
                  {it.pageCount} ص / {it.sheetsPerCopy} و
                </td>
                <td className="px-3 py-2.5 font-bold tabular-nums">{it.quantity}</td>
                <td className="px-3 py-2.5 tabular-nums">{formatEGP(it.unitPricePiasters)}</td>
                <td className="px-3 py-2.5 font-extrabold tabular-nums">{formatEGP(it.lineTotalPiasters)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals (NO TAX ROWS) */}
        <div className="mt-6 flex flex-col items-end">
          <div className="w-full max-w-xs space-y-1.5 text-sm">
            <div className="flex justify-between text-xs text-slate-600">
              <span>إجمالي الصفحات / الأوراق:</span>
              <span className="tabular-nums">
                {order.totalPages} ص / {order.totalSheets} ورقة
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">المجموع الفرعي:</span>
              <span className="font-semibold tabular-nums">{formatEGP(order.subtotalPiasters)}</span>
            </div>
            {order.discountPiasters > 0 && (
              <div className="flex justify-between text-orange-600">
                <span>الخصم:</span>
                <span className="font-semibold tabular-nums">-{formatEGP(order.discountPiasters)}</span>
              </div>
            )}
            <div className="flex justify-between border-y-2 border-[#0F1E3A] py-2 text-base font-extrabold text-[#0F1E3A]">
              <span>الإجمالي النهائي:</span>
              <span className="tabular-nums">{formatEGP(order.totalPiasters)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>المدفوع:</span>
              <span className="font-bold tabular-nums">{formatEGP(order.paidPiasters)}</span>
            </div>
            <div className="flex justify-between text-amber-700">
              <span>المتبقي:</span>
              <span className="font-extrabold tabular-nums">{formatEGP(order.remainingPiasters)}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-10 border-t border-dashed border-slate-300 pt-4 text-center text-[11px] text-slate-500">
          {shop.invoice_footer || "شكراً لتعاملكم مع الجمال برنت – فاتورة بيع عادية."}
        </div>
      </div>
    </div>
  );
}
