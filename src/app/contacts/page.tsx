"use client";

import React, { useEffect, useState } from "react";
import { Users, Truck, Plus, FileText, Wallet, Printer } from "lucide-react";
import { Card, Modal, Spinner, useToast } from "@/components/ui";
import { formatEGP, parseEGPToPiasters } from "@/lib/money";
import { formatDateAr } from "@/lib/format";
import { ORDER_STATUS_META } from "@/lib/constants";

interface Customer {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  totalPurchasesPiasters: number;
  totalPaidPiasters: number;
  balancePiasters: number;
  ordersCount: number;
}

interface Supplier {
  id: number;
  name: string;
  phone: string | null;
  address: string | null;
  suppliedItems: string | null;
  totalPurchasesPiasters: number;
  totalPaidPiasters: number;
  balanceDuePiasters: number;
}

export default function ContactsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<"customers" | "suppliers">("customers");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [extra, setExtra] = useState("");

  const [statement, setStatement] = useState<{
    kind: "customer" | "supplier";
    title: string;
    rows: { date: string; desc: string; debit: number; credit: number }[];
  } | null>(null);

  const [supTxTarget, setSupTxTarget] = useState<Supplier | null>(null);
  const [supTxType, setSupTxType] = useState<"purchase" | "payment">("payment");
  const [supTxAmount, setSupTxAmount] = useState("");
  const [supTxNote, setSupTxNote] = useState("");

  const load = async () => {
    setLoading(true);
    const [cRes, sRes] = await Promise.all([
      fetch("/api/customers", { cache: "no-store" }),
      fetch("/api/suppliers", { cache: "no-store" }),
    ]);
    setCustomers((await cRes.json()).customers || []);
    setSuppliers((await sRes.json()).suppliers || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const endpoint = tab === "customers" ? "/api/customers" : "/api/suppliers";
    const body =
      tab === "customers"
        ? { name, phone, address, notes: extra }
        : { name, phone, address, suppliedItems: extra };
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      toast("تم الحفظ بنجاح");
      setAddOpen(false);
      setName("");
      setPhone("");
      setAddress("");
      setExtra("");
      load();
    }
  };

  const openCustomerStatement = async (c: Customer) => {
    const res = await fetch(`/api/customers?id=${c.id}`);
    const data = await res.json();
    const rows = [
      ...(data.orders || [])
        .filter((o: { status: string }) => o.status !== "cancelled")
        .map((o: { createdAt: string; orderNumber: string; status: string; totalPiasters: number }) => ({
          date: o.createdAt,
          desc: `طلب ${o.orderNumber} (${ORDER_STATUS_META[o.status]?.label || o.status})`,
          debit: o.totalPiasters,
          credit: 0,
        })),
      ...(data.payments || []).map((p: { createdAt: string; note: string | null; amountPiasters: number }) => ({
        date: p.createdAt,
        desc: `دفعة مسددة — ${p.note || "نقدي"}`,
        debit: 0,
        credit: p.amountPiasters,
      })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    setStatement({ kind: "customer", title: `كشف حساب عميل: ${c.name}`, rows });
  };

  const openSupplierStatement = async (s: Supplier) => {
    const res = await fetch(`/api/suppliers?id=${s.id}`);
    const data = await res.json();
    const rows = (data.transactions || []).map(
      (t: { createdAt: string; type: string; note: string | null; amountPiasters: number }) => ({
        date: t.createdAt,
        desc: t.type === "purchase" ? `توريد/مشتريات — ${t.note || ""}` : `سداد للمورد — ${t.note || ""}`,
        debit: t.type === "payment" ? t.amountPiasters : 0,
        credit: t.type === "purchase" ? t.amountPiasters : 0,
      })
    );
    setStatement({ kind: "supplier", title: `كشف حساب مورد: ${s.name}`, rows });
  };

  const handleSupplierTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supTxTarget) return;
    const res = await fetch("/api/suppliers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "transaction",
        supplierId: supTxTarget.id,
        type: supTxType,
        amountPiasters: parseEGPToPiasters(supTxAmount),
        note: supTxNote,
      }),
    });
    if (res.ok) {
      toast("تم تسجيل حركة المورد بنجاح");
      setSupTxTarget(null);
      setSupTxAmount("");
      setSupTxNote("");
      load();
    }
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
          <button
            onClick={() => setTab("customers")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ${tab === "customers" ? "bg-blue-600 text-white" : "text-slate-600 dark:text-slate-300"}`}
          >
            <Users className="h-4 w-4" />
            العملاء ({customers.length})
          </button>
          <button
            onClick={() => setTab("suppliers")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ${tab === "suppliers" ? "bg-blue-600 text-white" : "text-slate-600 dark:text-slate-300"}`}
          >
            <Truck className="h-4 w-4" />
            الموردون ({suppliers.length})
          </button>
        </div>
        <button onClick={() => setAddOpen(true)} className="fluent-btn-primary text-xs">
          <Plus className="h-4 w-4" />
          {tab === "customers" ? "إضافة عميل" : "إضافة مورد"}
        </button>
      </div>

      {tab === "customers" ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-slate-900/60">
                <tr>
                  <th className="px-4 py-3">الاسم</th>
                  <th className="px-4 py-3">الهاتف</th>
                  <th className="px-4 py-3">العنوان</th>
                  <th className="px-4 py-3">الطلبات</th>
                  <th className="px-4 py-3">إجمالي المشتريات</th>
                  <th className="px-4 py-3">المدفوع</th>
                  <th className="px-4 py-3">المتبقي (الرصيد)</th>
                  <th className="px-4 py-3">كشف حساب</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-bold">{c.name}</td>
                    <td className="px-4 py-3 text-xs tabular-nums" dir="ltr">{c.phone || "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{c.address || "—"}</td>
                    <td className="px-4 py-3 text-xs font-bold tabular-nums">{c.ordersCount}</td>
                    <td className="px-4 py-3 text-xs font-semibold tabular-nums">{formatEGP(c.totalPurchasesPiasters)}</td>
                    <td className="px-4 py-3 text-xs text-emerald-600 tabular-nums">{formatEGP(c.totalPaidPiasters)}</td>
                    <td className="px-4 py-3 font-extrabold tabular-nums">
                      <span className={c.balancePiasters > 0 ? "text-amber-600" : "text-emerald-600"}>
                        {formatEGP(c.balancePiasters)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => openCustomerStatement(c)} className="fluent-btn-secondary px-2.5 py-1 text-xs">
                        <FileText className="h-3.5 w-3.5" />
                        كشف حساب
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-slate-900/60">
                <tr>
                  <th className="px-4 py-3">المورد</th>
                  <th className="px-4 py-3">الهاتف</th>
                  <th className="px-4 py-3">الأصناف</th>
                  <th className="px-4 py-3">إجمالي المشتريات</th>
                  <th className="px-4 py-3">المدفوع</th>
                  <th className="px-4 py-3">المستحق له</th>
                  <th className="px-4 py-3">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-bold">{s.name}</td>
                    <td className="px-4 py-3 text-xs tabular-nums" dir="ltr">{s.phone || "—"}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{s.suppliedItems || "—"}</td>
                    <td className="px-4 py-3 text-xs font-semibold tabular-nums">{formatEGP(s.totalPurchasesPiasters)}</td>
                    <td className="px-4 py-3 text-xs text-emerald-600 tabular-nums">{formatEGP(s.totalPaidPiasters)}</td>
                    <td className="px-4 py-3 font-extrabold tabular-nums">
                      <span className={s.balanceDuePiasters > 0 ? "text-rose-600" : "text-emerald-600"}>
                        {formatEGP(s.balanceDuePiasters)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => setSupTxTarget(s)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700">
                          <Wallet className="h-3 w-3" />
                          حركة / سداد
                        </button>
                        <button onClick={() => openSupplierStatement(s)} className="fluent-btn-secondary px-2 py-1 text-[11px]">
                          كشف
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title={tab === "customers" ? "إضافة عميل جديد" : "إضافة مورد جديد"}>
        <form onSubmit={handleAdd} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">الاسم *</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="fluent-input" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">رقم الهاتف</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="fluent-input tabular-nums" dir="ltr" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">العنوان</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="fluent-input" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">{tab === "customers" ? "ملاحظات" : "الأصناف التي يوفرها"}</label>
            <input value={extra} onChange={(e) => setExtra(e.target.value)} className="fluent-input" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="fluent-btn-secondary">إلغاء</button>
            <button type="submit" className="fluent-btn-primary">حفظ</button>
          </div>
        </form>
      </Modal>

      {/* Supplier Tx Modal */}
      <Modal open={!!supTxTarget} onClose={() => setSupTxTarget(null)} title={`تسجيل حركة مورد — ${supTxTarget?.name}`}>
        <form onSubmit={handleSupplierTx} className="space-y-3">
          <select value={supTxType} onChange={(e) => setSupTxType(e.target.value as "purchase" | "payment")} className="fluent-input">
            <option value="payment">سداد دفعة للمورد</option>
            <option value="purchase">فاتورة مشتريات جديدة</option>
          </select>
          <input type="number" step="0.5" min="1" value={supTxAmount} onChange={(e) => setSupTxAmount(e.target.value)} placeholder="المبلغ (ج.م)" className="fluent-input tabular-nums" required />
          <input value={supTxNote} onChange={(e) => setSupTxNote(e.target.value)} placeholder="البيان / رقم الفاتورة" className="fluent-input" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSupTxTarget(null)} className="fluent-btn-secondary">إلغاء</button>
            <button type="submit" className="fluent-btn-primary">حفظ الحركة</button>
          </div>
        </form>
      </Modal>

      {/* Account Statement Modal */}
      <Modal open={!!statement} onClose={() => setStatement(null)} title={statement?.title || ""} maxWidth="max-w-2xl">
        {statement && (
          <div className="space-y-3">
            <div className="flex justify-end">
              <button onClick={() => window.print()} className="fluent-btn-secondary text-xs">
                <Printer className="h-3.5 w-3.5" />
                طباعة كشف الحساب
              </button>
            </div>
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-100 font-bold dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2">التاريخ</th>
                  <th className="px-3 py-2">البيان</th>
                  <th className="px-3 py-2">مدين</th>
                  <th className="px-3 py-2">دائن</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {statement.rows.map((r, i) => (
                  <tr key={i}>
                    <td className="px-3 py-2 text-slate-400">{formatDateAr(r.date)}</td>
                    <td className="px-3 py-2 font-medium">{r.desc}</td>
                    <td className="px-3 py-2 font-bold tabular-nums">{r.debit ? formatEGP(r.debit) : "—"}</td>
                    <td className="px-3 py-2 font-bold text-emerald-600 tabular-nums">{r.credit ? formatEGP(r.credit) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
