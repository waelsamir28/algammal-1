"use client";
import Link from "next/link";

export default function PrintTestPage() {
  return <main className="mx-auto max-w-3xl p-6 print:p-0">
    <div className="no-print mb-5 flex flex-wrap gap-2"><Link href="/print-center" className="fluent-btn-secondary">العودة لمركز الطباعة</Link><button className="fluent-btn-primary" onClick={() => window.print()}>طباعة صفحة الاختبار</button></div>
    <article className="rounded-xl border border-slate-300 bg-white p-8 text-black print:border-0">
      <h1 className="text-2xl font-bold">الجمال برنت — صفحة اختبار الطابعة</h1>
      <p className="mt-4">اطبع صفحة واحدة وتأكد من وضوح النصوص وحدود الصفحة واتجاهها وجودة الألوان قبل طباعة كمية كبيرة.</p>
      <p className="mt-3">هذه الصفحة اختبار فقط ولا تخصم من المخزون تلقائياً.</p>
      <p dir="ltr" className="mt-5">ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 — Test Print</p>
      <div className="mt-8 flex h-16 gap-2"><span className="w-1/4 bg-black"/><span className="w-1/4 bg-cyan-500"/><span className="w-1/4 bg-fuchsia-500"/><span className="w-1/4 bg-yellow-400"/></div>
      <div className="mt-8 h-24 border-2 border-black p-3">حدود الصفحة — تأكد أن الإطار ظاهر بالكامل</div>
    </article>
  </main>;
}
