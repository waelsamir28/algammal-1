"use client";

import React, { useEffect, useState } from "react";
import {
  Boxes,
  Plus,
  ArrowLeftRight,
  AlertTriangle,
  History,
  CheckCircle2,
} from "lucide-react";
import { Card, Modal, Spinner, useToast } from "@/components/ui";
import { formatEGP, parseEGPToPiasters } from "@/lib/money";
import { formatDateTimeAr } from "@/lib/format";
import { INVENTORY_CATEGORY_LABELS, MOVEMENT_TYPE_LABELS } from "@/lib/constants";

interface InvItem {
  id: number;
  code: string;
  name: string;
  category: string;
  unit: string;
  purchasePricePiasters: number;
  salePricePiasters: number;
  currentQty: number;
  reorderLevel: number;
  supplierName: string | null;
}

interface InvMovement {
  id: number;
  itemId: number;
  itemCode: string;
  itemName: string;
  movementType: string;
  qtyDelta: number;
  qtyBefore: number;
  qtyAfter: number;
  unitCostPiasters: number;
  referenceId: string | null;
  note: string | null;
  createdAt: string;
}

export default function InventoryPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<"items" | "movements">("items");
  const [items, setItems] = useState<InvItem[]>([]);
  const [movements, setMovements] = useState<InvMovement[]>([]);
  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("paper");
  const [unit, setUnit] = useState("رزمة");
  const [buyEgp, setBuyEgp] = useState("");
  const [sellEgp, setSellEgp] = useState("");
  const [initialQty, setInitialQty] = useState("0");
  const [reorderLevel, setReorderLevel] = useState("5");
  const [supplierId, setSupplierId] = useState("");

  const [moveItem, setMoveItem] = useState<InvItem | null>(null);
  const [moveType, setMoveType] = useState("purchase");
  const [moveQty, setMoveQty] = useState("1");
  const [moveNote, setMoveNote] = useState("");

  const load = async () => {
    setLoading(true);
    const [iRes, sRes] = await Promise.all([
      fetch("/api/inventory", { cache: "no-store" }),
      fetch("/api/suppliers"),
    ]);
    const iData = await iRes.json();
    const sData = await sRes.json();
    setItems(iData.items || []);
    setMovements(iData.movements || []);
    setSuppliers(sData.suppliers || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        name,
        category,
        unit,
        purchasePricePiasters: parseEGPToPiasters(buyEgp),
        salePricePiasters: parseEGPToPiasters(sellEgp),
        initialQty: Number(initialQty),
        reorderLevel: Number(reorderLevel),
        supplierId: supplierId ? Number(supplierId) : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "تعذر إضافة الصنف", "error");
      return;
    }
    toast("تم إضافة الصنف وتوثيق رصيده الافتتاحي");
    setAddOpen(false);
    setCode("");
    setName("");
    setBuyEgp("");
    setSellEgp("");
    setInitialQty("0");
    load();
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveItem) return;
    const res = await fetch(`/api/inventory/${moveItem.id}/movements`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        movementType: moveType,
        quantity: Number(moveQty),
        note: moveNote,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "تعذر تسجيل الحركة", "error");
      return;
    }
    toast(`تم توثيق الحركة — الرصيد الجديد: ${data.item.currentQty} ${data.item.unit}`);
    setMoveItem(null);
    setMoveQty("1");
    setMoveNote("");
    load();
  };

  const totalValue = items.reduce((s, i) => s + i.currentQty * i.purchasePricePiasters, 0);
  const lowCount = items.filter((i) => i.currentQty <= i.reorderLevel).length;

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">إدارة المخزون وحركات الخامات</h2>
          <p className="text-xs text-slate-500">
            لا تتغير أي كمية في المخزون إلا عبر حركة موثقة في سجل الحركات
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
            <button
              onClick={() => setTab("items")}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === "items" ? "bg-blue-600 text-white" : "text-slate-600 dark:text-slate-300"}`}
            >
              الأصناف ({items.length})
            </button>
            <button
              onClick={() => setTab("movements")}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold ${tab === "movements" ? "bg-blue-600 text-white" : "text-slate-600 dark:text-slate-300"}`}
            >
              <History className="h-3.5 w-3.5" />
              سجل الحركات
            </button>
          </div>
          <button onClick={() => setAddOpen(true)} className="fluent-btn-primary text-xs">
            <Plus className="h-4 w-4" />
            صنف جديد
          </button>
        </div>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="flex items-center gap-3 p-4">
          <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-950/50">
            <Boxes className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">إجمالي الأصناف</div>
            <div className="text-lg font-extrabold tabular-nums">{items.length} صنف</div>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600 dark:bg-emerald-950/50">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">قيمة المخزون (بسعر الشراء)</div>
            <div className="text-lg font-extrabold tabular-nums">{formatEGP(totalValue)}</div>
          </div>
        </Card>
        <Card className="flex items-center gap-3 p-4">
          <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600 dark:bg-amber-950/50">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-slate-500">أصناف تحت حد الطلب</div>
            <div className="text-lg font-extrabold text-amber-600 tabular-nums">{lowCount} صنف</div>
          </div>
        </Card>
      </div>

      {tab === "items" ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-slate-900/60">
                <tr>
                  <th className="px-4 py-3">الكود</th>
                  <th className="px-4 py-3">الصنف</th>
                  <th className="px-4 py-3">التصنيف</th>
                  <th className="px-4 py-3">سعر الشراء</th>
                  <th className="px-4 py-3">الرصيد الحالي</th>
                  <th className="px-4 py-3">حد الطلب</th>
                  <th className="px-4 py-3">المورد</th>
                  <th className="px-4 py-3">حركة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((it) => {
                  const isLow = it.currentQty <= it.reorderLevel;
                  return (
                    <tr key={it.id} className={isLow ? "bg-amber-50/40 dark:bg-amber-950/15" : ""}>
                      <td className="px-4 py-3 font-mono text-xs font-bold text-slate-500">{it.code}</td>
                      <td className="px-4 py-3 font-bold">
                        {it.name}
                        {isLow && (
                          <span className="mr-2 inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            منخفض
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">{INVENTORY_CATEGORY_LABELS[it.category] || it.category}</td>
                      <td className="px-4 py-3 text-xs font-semibold tabular-nums">{formatEGP(it.purchasePricePiasters)}</td>
                      <td className="px-4 py-3 font-extrabold tabular-nums">
                        <span className={isLow ? "text-rose-600" : "text-slate-900 dark:text-white"}>
                          {it.currentQty} {it.unit}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 tabular-nums"><button className="text-blue-600 underline" title="تعديل حد التنبيه" onClick={async () => { const input = prompt(`حد التنبيه للصنف ${it.name} (${it.unit})`, String(it.reorderLevel)); if (input === null) return; const n = Number(input); if (!input.trim() || !Number.isInteger(n) || n < 0) { toast("أدخل عدداً صحيحاً غير سالب", "error"); return; } const res = await fetch(`/api/inventory/${it.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reorderLevel: n }) }); if (res.ok) { toast("تم تحديث حد التنبيه"); load(); } else toast("تعذر تحديث حد التنبيه", "error"); }}>{it.reorderLevel} {it.unit} ✎</button></td>
                      <td className="px-4 py-3 text-xs text-slate-500">{it.supplierName || "—"}</td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setMoveItem(it)}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700"
                        >
                          <ArrowLeftRight className="h-3 w-3" />
                          تسجيل حركة
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-500 dark:bg-slate-900/60">
                <tr>
                  <th className="px-4 py-3">التاريخ</th>
                  <th className="px-4 py-3">الصنف</th>
                  <th className="px-4 py-3">نوع الحركة</th>
                  <th className="px-4 py-3">التغير</th>
                  <th className="px-4 py-3">قبل ← بعد</th>
                  <th className="px-4 py-3">المرجع / ملاحظات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 text-slate-400">{formatDateTimeAr(m.createdAt)}</td>
                    <td className="px-4 py-2.5 font-bold">{m.itemName}</td>
                    <td className="px-4 py-2.5">{MOVEMENT_TYPE_LABELS[m.movementType]?.label || m.movementType}</td>
                    <td className="px-4 py-2.5 font-extrabold tabular-nums">
                      <span className={m.qtyDelta >= 0 ? "text-emerald-600" : "text-rose-600"}>
                        {m.qtyDelta >= 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-slate-500">
                      {m.qtyBefore} ← <strong className="text-slate-900 dark:text-white">{m.qtyAfter}</strong>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500">{m.note || m.referenceId || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add Item Modal */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة صنف جديد للمخزون">
        <form onSubmit={handleAddItem} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">الكود *</label>
              <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="PAP-A5-80" className="fluent-input font-mono" dir="ltr" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">التصنيف</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="fluent-input">
                {Object.entries(INVENTORY_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold">اسم الصنف *</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="fluent-input" required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">الوحدة</label>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} className="fluent-input" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">المورد</label>
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="fluent-input">
                <option value="">— اختر —</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">سعر الشراء (ج.م)</label>
              <input type="number" step="0.25" value={buyEgp} onChange={(e) => setBuyEgp(e.target.value)} className="fluent-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">سعر البيع (اختياري)</label>
              <input type="number" step="0.25" value={sellEgp} onChange={(e) => setSellEgp(e.target.value)} className="fluent-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">الرصيد الافتتاحي</label>
              <input type="number" min={0} value={initialQty} onChange={(e) => setInitialQty(e.target.value)} className="fluent-input tabular-nums" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">حد إعادة الطلب</label>
              <input type="number" min={0} value={reorderLevel} onChange={(e) => setReorderLevel(e.target.value)} className="fluent-input tabular-nums" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddOpen(false)} className="fluent-btn-secondary">إلغاء</button>
            <button type="submit" className="fluent-btn-primary">حفظ الصنف</button>
          </div>
        </form>
      </Modal>

      {/* Movement Modal */}
      <Modal open={!!moveItem} onClose={() => setMoveItem(null)} title={`تسجيل حركة مخزون — ${moveItem?.name}`}>
        <form onSubmit={handleMovement} className="space-y-3">
          <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">
            الرصيد الحالي: <strong className="tabular-nums">{moveItem?.currentQty} {moveItem?.unit}</strong>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">نوع الحركة</label>
            <select value={moveType} onChange={(e) => setMoveType(e.target.value)} className="fluent-input">
              {Object.entries(MOVEMENT_TYPE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">
              {moveType === "stocktake" ? "الكمية الفعلية بعد الجرد" : "الكمية"}
            </label>
            <input type="number" value={moveQty} onChange={(e) => setMoveQty(e.target.value)} className="fluent-input tabular-nums" required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">بيان / ملاحظة الحركة</label>
            <input value={moveNote} onChange={(e) => setMoveNote(e.target.value)} className="fluent-input" placeholder="مثال: فاتورة شراء من الفجالة" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setMoveItem(null)} className="fluent-btn-secondary">إلغاء</button>
            <button type="submit" className="fluent-btn-primary">توثيق الحركة</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
