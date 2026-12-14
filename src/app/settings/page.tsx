"use client";

import React, { useEffect, useState } from "react";
import {
  Settings,
  Calculator,
  DatabaseBackup,
  Shield,
  Activity,
  Save,
  Download,
  CheckCircle2,
  Plus,
  Sparkles,
} from "lucide-react";
import { Card, Modal, Spinner, useToast } from "@/components/ui";
import { triggerSplashScreen } from "@/components/SplashScreen";
import { formatEGP, parseEGPToPiasters } from "@/lib/money";
import { formatBytes, formatDateTimeAr } from "@/lib/format";
import { COLOR_MODE_LABELS, ROLE_LABELS, SIDE_MODE_LABELS } from "@/lib/constants";

interface Paper {
  id: number;
  name: string;
  size: string;
  sheetCostPiasters: number;
  wastePercentBps: number;
}
interface Rate {
  id: number;
  paperId: number;
  colorMode: string;
  sideMode: string;
  pricePerPagePiasters: number;
  costPerPagePiasters: number;
}
interface Finishing {
  id: number;
  name: string;
  category: string;
  costPiasters: number;
  pricePiasters: number;
}
interface BackupRow {
  id: number;
  fileName: string;
  filePath: string;
  backupType: string;
  sizeBytes: number;
  recordCount: number;
  status: string;
  createdAt: string;
}
interface UserRow {
  id: number;
  username: string;
  fullName: string;
  role: string;
  isActive: boolean;
}
interface LogRow {
  id: number;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  userName: string | null;
  createdAt: string;
}

export default function SettingsPage() {
  const { toast } = useToast();
  const [tab, setTab] = useState<"general" | "pricing" | "backups" | "users" | "logs">("general");
  const [loading, setLoading] = useState(true);

  const [cfg, setCfg] = useState<Record<string, string>>({});
  const [papers, setPapers] = useState<Paper[]>([]);
  const [rates, setRates] = useState<Rate[]>([]);
  const [finishings, setFinishings] = useState<Finishing[]>([]);
  const [priceReviewRequired, setPriceReviewRequired] = useState(false);
  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [backingUp, setBackingUp] = useState(false);

  const [userOpen, setUserOpen] = useState(false);
  const [uName, setUName] = useState("");
  const [uFull, setUFull] = useState("");
  const [uPass, setUPass] = useState("");
  const [uRole, setURole] = useState("sales");

  const load = async () => {
    setLoading(true);
    const [sRes, pRes, bRes, uRes, lRes] = await Promise.all([
      fetch("/api/settings", { cache: "no-store" }),
      fetch("/api/pricing", { cache: "no-store" }),
      fetch("/api/backups", { cache: "no-store" }),
      fetch("/api/users", { cache: "no-store" }),
      fetch("/api/activity-logs", { cache: "no-store" }),
    ]);
    setCfg((await sRes.json()).settings || {});
    const pData = await pRes.json();
    setPapers(pData.papers || []);
    setRates(pData.rates || []);
    setFinishings(pData.finishings || []);
    setPriceReviewRequired(!!pData.priceReviewRequired);
    setBackups((await bRes.json()).backups || []);
    setUsers((await uRes.json()).users || []);
    setLogs((await lRes.json()).logs || []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cfg),
    });
    if (res.ok) toast("تم حفظ الإعدادات العامة بنجاح");
  };

  const updateRate = async (r: Rate, priceEgp: string, costEgp: string) => {
    const res = await fetch("/api/pricing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "rate",
        id: r.id,
        pricePerPagePiasters: parseEGPToPiasters(priceEgp),
        costPerPagePiasters: parseEGPToPiasters(costEgp),
      }),
    });
    if (res.ok) toast("تم تحديث سعر الطباعة (الطلبات القديمة لا تتأثر)");
  };

  const updateFinishing = async (f: Finishing, priceEgp: string, costEgp: string) => {
    const res = await fetch("/api/pricing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "finishing",
        id: f.id,
        name: f.name,
        pricePiasters: parseEGPToPiasters(priceEgp),
        costPiasters: parseEGPToPiasters(costEgp),
      }),
    });
    if (res.ok) toast("تم تحديث سعر التشطيب");
  };

  const createBackup = async (backupType: "manual" | "daily") => {
    setBackingUp(true);
    try {
      const res = await fetch("/api/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ backupType }),
      });
      const data = await res.json();
      if (res.ok) {
        toast(`تم إنشاء النسخة الاحتياطية والتحقق من سلامتها (${data.backup.recordCount} سجل)`);
        load();
      } else {
        toast(data.error || "فشل النسخ الاحتياطي", "error");
      }
    } finally {
      setBackingUp(false);
    }
  };

  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: uName, fullName: uFull, password: uPass, role: uRole }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast(data.error || "تعذر إضافة المستخدم", "error");
      return;
    }
    toast("تم إضافة المستخدم بنجاح");
    setUserOpen(false);
    setUName("");
    setUFull("");
    setUPass("");
    load();
  };

  const toggleUserActive = async (u: UserRow) => {
    const res = await fetch("/api/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, isActive: !u.isActive }),
    });
    if (res.ok) load();
  };

  if (loading) return <Spinner />;

  return (
    <div className="space-y-5">
      <div className="inline-flex flex-wrap rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900">
        {(
          [
            { id: "general", label: "عام والمكتبة", icon: Settings },
            { id: "pricing", label: "إعدادات الكتب والأسعار", icon: Calculator },
            { id: "backups", label: "النسخ الاحتياطي", icon: DatabaseBackup },
            { id: "users", label: "المستخدمون والصلاحيات", icon: Shield },
            { id: "logs", label: "سجل العمليات", icon: Activity },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                tab === t.id ? "bg-blue-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "general" && (
        <Card className="max-w-3xl p-6">
          <h3 className="mb-1 text-base font-extrabold">بيانات المكتبة والفواتير العادية</h3>
          <p className="mb-4 text-xs text-slate-500">لا توجد أي إعدادات ضريبية ضمن نطاق النظام.</p>
          <form onSubmit={saveSettings} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold">اسم المكتبة (عربي)</label>
                <input value={cfg.shop_name_ar || ""} onChange={(e) => setCfg({ ...cfg, shop_name_ar: e.target.value })} className="fluent-input" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">الاسم الإنجليزي</label>
                <input value={cfg.shop_name_en || ""} onChange={(e) => setCfg({ ...cfg, shop_name_en: e.target.value })} className="fluent-input" dir="ltr" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">الشعار النصي</label>
                <input value={cfg.shop_slogan || ""} onChange={(e) => setCfg({ ...cfg, shop_slogan: e.target.value })} className="fluent-input" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">أرقام التواصل</label>
                <input value={cfg.shop_phone || ""} onChange={(e) => setCfg({ ...cfg, shop_phone: e.target.value })} className="fluent-input" dir="ltr" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">التقريب الافتراضي</label>
                <select value={cfg.rounding_step_piasters || "50"} onChange={(e) => setCfg({ ...cfg, rounding_step_piasters: e.target.value })} className="fluent-input">
                  <option value="25">أقرب 0.25 ج.م</option>
                  <option value="50">أقرب 0.50 ج.م</option>
                  <option value="100">أقرب 1.00 ج.م</option>
                  <option value="1">بدون تقريب</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">العنوان</label>
                <input value={cfg.shop_address || ""} onChange={(e) => setCfg({ ...cfg, shop_address: e.target.value })} className="fluent-input" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">تذييل فاتورة البيع العادية</label>
                <textarea value={cfg.invoice_footer || ""} onChange={(e) => setCfg({ ...cfg, invoice_footer: e.target.value })} rows={2} className="fluent-input" />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-semibold">مسار Foxit Reader</label>
                <input value={cfg.foxit_reader_path || ""} onChange={(e) => setCfg({ ...cfg, foxit_reader_path: e.target.value })} className="fluent-input font-mono text-xs" dir="ltr" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" className="fluent-btn-primary">
                <Save className="h-4 w-4" />
                حفظ الإعدادات
              </button>
              <button
                type="button"
                onClick={() => triggerSplashScreen()}
                className="fluent-btn-secondary"
              >
                <Sparkles className="h-4 w-4 text-orange-500" />
                معاينة شاشة البداية
              </button>
            </div>
          </form>
        </Card>
      )}

      {tab === "pricing" && (
        <div className="space-y-5">
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
            تعديل الأسعار هنا ينطبق على الطلبات الجديدة فقط. جميع الطلبات السابقة تحتفظ بلقطة التسعير المثبّتة وقت إنشائها.
          </div>

          {priceReviewRequired && <div className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-900">
            تغيرت طريقة الحساب من الصفحة المطبوعة إلى الورقة الفعلية. راجع واحفظ الأسعار الأربعة بالأسفل ثم أكدها قبل أي بيع جديد. لن تتغير الفواتير القديمة.
            <button className="fluent-btn-secondary mt-2" onClick={async () => { if (!confirm("هل راجعت أسعار الوجه والوجهين للألوان والأبيض والأسود لكل ورقة؟")) return; const r = await fetch("/api/pricing", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "confirm_sheet_prices" }) }); if (r.ok) setPriceReviewRequired(false); }}>أكدت مراجعة الأسعار</button>
          </div>}
          <Card className="p-5 space-y-4">
            <h3 className="font-extrabold">أسعار الكتب</h3>
            <p className="text-xs text-slate-500">سعر الطباعة يشمل الورق، ويحسب لكل ورقة فعلية. ضع سعراً لكل من الوجه والوجهين بالأبيض والأسود والألوان، بالجنيه لكل ورقة.</p>
            {rates.filter(r => r.paperId === papers[0]?.id).map(r => (
              <SimplePrice key={r.id} label={`${r.colorMode === "color" ? "ألوان" : "أبيض وأسود"} — ${r.sideMode === "single" ? "وجه واحد" : "وجهين"}`} value={r.pricePerPagePiasters} onSave={price => updateRate(r, price, "0")} />
            ))}
            {(["cover", "wire"] as const).map(category => {
              const f = finishings.find(item => item.category === category);
              return f ? <SimplePrice key={f.id} label={category === "cover" ? "غلاف وتدبيس" : "تكعيب سلك"} value={f.pricePiasters} onSave={price => updateFinishing(f, price, "0")} /> : null;
            })}
          </Card>
          <Card className="p-5 space-y-2">
            <h3 className="font-bold">تفريغ المكتبة الحالية</h3>
            <p className="text-xs text-slate-500">يحذف كل سجلات الكتب وأجزائها من المكتبة؛ لا يحذف ملفات PDF من القرص أو الفواتير السابقة. خذ نسخة احتياطية قبل المتابعة.</p>
            <button className="fluent-btn-secondary text-red-600" onClick={async () => {
              if (!confirm("هل تريد حذف جميع الكتب وأجزائها من المكتبة؟ لا يمكن التراجع عن ذلك.")) return;
              const res = await fetch("/api/books/clear", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirm: "DELETE_ALL_BOOKS" }) });
              const data = await res.json();
              toast(res.ok ? `تم حذف ${data.deleted} كتاب` : data.error || "تعذر تفريغ المكتبة", res.ok ? "success" : "error");
            }}>حذف كل الكتب من المكتبة</button>
          </Card>
        </div>
      )}

      {tab === "backups" && (
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold">النسخ الاحتياطي والتحقق من السلامة</h3>
              <p className="text-xs text-slate-500">
                يتم تصدير جميع الجداول في نسخة متسقة وآمنة داخل مجلد <code dir="ltr">data/backups/</code> مع فحص تلقائي لسلامة الملف.
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => createBackup("daily")} disabled={backingUp} className="fluent-btn-secondary text-xs">
                نسخة يومية
              </button>
              <button onClick={() => createBackup("manual")} disabled={backingUp} className="fluent-btn-primary text-xs">
                <DatabaseBackup className="h-4 w-4" />
                {backingUp ? "جاري إنشاء النسخة..." : "إنشاء نسخة احتياطية يدوية"}
              </button>
            </div>
          </div>
          <div className="space-y-2">
            {backups.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-400">لم يتم إنشاء نسخ احتياطية بعد.</p>
            ) : (
              backups.map((b) => (
                <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700">
                  <div>
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                      <span className="font-mono" dir="ltr">{b.fileName}</span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                      {b.backupType === "daily" ? "يومية" : "يدوية"} · {b.recordCount} سجل · {formatBytes(b.sizeBytes)} · {formatDateTimeAr(b.createdAt)}
                    </div>
                  </div>
                  <a
                    href={`/api/files?path=${encodeURIComponent(b.filePath)}&download=1`}
                    className="fluent-btn-secondary px-3 py-1 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    تنزيل
                  </a>
                </div>
              ))
            )}
          </div>
        </Card>
      )}

      {tab === "users" && (
        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-extrabold">المستخدمون والأدوار (RBAC)</h3>
            <button onClick={() => setUserOpen(true)} className="fluent-btn-primary text-xs">
              <Plus className="h-4 w-4" />
              مستخدم جديد
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-500 dark:bg-slate-900/60">
                <tr>
                  <th className="px-4 py-2.5">الاسم الكامل</th>
                  <th className="px-4 py-2.5">اسم المستخدم</th>
                  <th className="px-4 py-2.5">الدور</th>
                  <th className="px-4 py-2.5">الحالة</th>
                  <th className="px-4 py-2.5">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5 font-bold">{u.fullName}</td>
                    <td className="px-4 py-2.5 font-mono" dir="ltr">{u.username}</td>
                    <td className="px-4 py-2.5">{ROLE_LABELS[u.role] || u.role}</td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${u.isActive ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"}`}>
                        {u.isActive ? "نشط" : "موقوف"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {u.username !== "admin" && (
                        <button onClick={() => toggleUserActive(u)} className="text-blue-600 hover:underline">
                          {u.isActive ? "إيقاف" : "تفعيل"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === "logs" && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 font-semibold text-slate-500 dark:bg-slate-900/60">
                <tr>
                  <th className="px-4 py-2.5">الوقت</th>
                  <th className="px-4 py-2.5">المستخدم</th>
                  <th className="px-4 py-2.5">العملية</th>
                  <th className="px-4 py-2.5">التفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2 text-slate-400">{formatDateTimeAr(l.createdAt)}</td>
                    <td className="px-4 py-2 font-semibold">{l.userName || "النظام"}</td>
                    <td className="px-4 py-2 font-bold text-blue-600">{l.action}</td>
                    <td className="px-4 py-2 text-slate-500">{l.details || l.entityId || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={userOpen} onClose={() => setUserOpen(false)} title="إضافة مستخدم جديد">
        <form onSubmit={addUser} className="space-y-3">
          <input value={uFull} onChange={(e) => setUFull(e.target.value)} placeholder="الاسم الكامل *" className="fluent-input" required />
          <input value={uName} onChange={(e) => setUName(e.target.value)} placeholder="اسم المستخدم (إنجليزي) *" className="fluent-input" dir="ltr" required />
          <input type="password" value={uPass} onChange={(e) => setUPass(e.target.value)} placeholder="كلمة المرور (4 أحرف على الأقل) *" className="fluent-input" dir="ltr" required />
          <select value={uRole} onChange={(e) => setURole(e.target.value)} className="fluent-input">
            {Object.entries(ROLE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUserOpen(false)} className="fluent-btn-secondary">إلغاء</button>
            <button type="submit" className="fluent-btn-primary">إضافة</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function RateRow({
  rate,
  paperName,
  onSave,
}: {
  rate: Rate;
  paperName: string;
  onSave: (r: Rate, price: string, cost: string) => void;
}) {
  const [price, setPrice] = useState((rate.pricePerPagePiasters / 100).toFixed(2));
  const [cost, setCost] = useState((rate.costPerPagePiasters / 100).toFixed(2));
  return (
    <tr>
      <td className="px-4 py-2 font-semibold">{paperName}</td>
      <td className="px-4 py-2">{COLOR_MODE_LABELS[rate.colorMode]}</td>
      <td className="px-4 py-2">{SIDE_MODE_LABELS[rate.sideMode]}</td>
      <td className="px-4 py-2">
        <input type="number" step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} className="fluent-input w-24 py-1 text-xs tabular-nums" />
      </td>
      <td className="px-4 py-2">
        <input type="number" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="fluent-input w-24 py-1 text-xs tabular-nums" />
      </td>
      <td className="px-4 py-2">
        <button onClick={() => onSave(rate, price, cost)} className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700">
          حفظ
        </button>
      </td>
    </tr>
  );
}

function FinishingRow({
  item,
  onSave,
}: {
  item: Finishing;
  onSave: (f: Finishing, price: string, cost: string) => void;
}) {
  const [price, setPrice] = useState((item.pricePiasters / 100).toFixed(2));
  const [cost, setCost] = useState((item.costPiasters / 100).toFixed(2));
  return (
    <tr>
      <td className="px-4 py-2 font-semibold">{item.name}</td>
      <td className="px-4 py-2">
        <input type="number" step="0.25" value={cost} onChange={(e) => setCost(e.target.value)} className="fluent-input w-24 py-1 text-xs tabular-nums" />
      </td>
      <td className="px-4 py-2">
        <input type="number" step="0.25" value={price} onChange={(e) => setPrice(e.target.value)} className="fluent-input w-24 py-1 text-xs tabular-nums" />
      </td>
      <td className="px-4 py-2">
        <button onClick={() => onSave(item, price, cost)} className="rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-blue-700">
          حفظ
        </button>
      </td>
    </tr>
  );
}

function SimplePrice({ label, value, onSave }: { label: string; value: number; onSave: (value: string) => void }) {
  const [price, setPrice] = useState((value / 100).toFixed(2));
  return <div className="flex flex-wrap items-center gap-3"><label className="w-40 text-sm font-bold">{label}</label><input type="number" min="0" step="0.01" value={price} onChange={e => setPrice(e.target.value)} className="fluent-input w-32" /><button className="fluent-btn-secondary" onClick={() => onSave(price)}>حفظ</button></div>;
}
