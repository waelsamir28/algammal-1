import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Cairo } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { SplashScreen } from "@/components/SplashScreen";
import { ToastProvider } from "@/components/ui";

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-cairo",
  display: "swap",
});

export const metadata: Metadata = {
  title: "الجمال برنت | ALGAMMAL PRINT – نظام إدارة المكتبة الرقمية والطباعة",
  description:
    "مكتبتك .. وطابعتك .. في مكان واحد. نظام متكامل لإدارة المكتبة الرقمية والمذكرات وتقسيم PDF والطباعة والمبيعات والمخزون.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className={cairo.variable} suppressHydrationWarning>
      <body className="min-h-screen bg-[#F4F7FB] text-slate-900 antialiased dark:bg-[#0B1220] dark:text-slate-100">
        <SplashScreen />
        <ToastProvider>
          <AppShell>{children}</AppShell>
        </ToastProvider>
      </body>
    </html>
  );
}
