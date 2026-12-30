import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "DevMate — Autonomous Coding Agent Workbench",
    template: "%s · DevMate",
  },
  description:
    "可观察、可审批、可验证的浏览器端 Coding Agent 工作台：结构化任务规划、18 工具沙箱执行、代码 Diff 评审、OTel 级轨迹观测与自动化回归评测。",
  keywords: [
    "DevMate",
    "Coding Agent",
    "AI IDE",
    "Tool Calling",
    "Sandbox",
    "Observability",
    "Next.js",
    "TypeScript",
  ],
  authors: [{ name: "SeupLio" }],
  icons: { icon: "/logo.svg" },
  openGraph: {
    title: "DevMate — Autonomous Coding Agent Workbench",
    description: "自主规划 · 沙箱工具执行 · 审批护栏 · 轨迹观测",
    siteName: "DevMate",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground selection:bg-blue-500/20 selection:text-foreground`}
      >
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
