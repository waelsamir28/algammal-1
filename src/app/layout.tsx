import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource/cairo/400.css";
import "@fontsource/cairo/500.css";
import "@fontsource/cairo/600.css";
import "@fontsource/cairo/700.css";
import "@fontsource/cairo/800.css";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { SplashScreen } from "@/components/SplashScreen";
import { ToastProvider } from "@/components/ui";

export const metadata: Metadata = {
  title: "الجمال برنت | ALGAMMAL PRINT – نظام إدارة المكتبة الرقمية والطباعة",
  description:
    "مكتبتك .. وطابعتك .. في مكان واحد. نظام متكامل لإدارة المكتبة الرقمية والمذكرات وتقسيم PDF والطباعة والمبيعات والمخزون.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl" className="font-cairo" suppressHydrationWarning>
      <body className="min-h-screen bg-[#F4F7FB] text-slate-900 antialiased dark:bg-[#0B1220] dark:text-slate-100">
        <SplashScreen />
        <ToastProvider>
          <AppShell>{children}</AppShell>
        </ToastProvider>
      </body>
    </html>
  );
}
