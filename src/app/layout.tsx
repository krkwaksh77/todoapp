import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import { Nav } from "@/components/Nav";
import { Providers } from "@/components/Providers";
import { UserMenu } from "@/components/UserMenu";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "할일 관리",
  description: "일일 할 일 · 주간 계획 · 1년 목표를 한 흐름으로",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <Providers>
          <div className="sticky top-0 z-10 border-b border-line bg-bg/90 backdrop-blur">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
              <span className="text-sm font-semibold tracking-tight text-ink">할일 관리</span>
              <div className="flex items-center gap-3">
                <Nav />
                <UserMenu />
              </div>
            </div>
          </div>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
            {/* Pages read "today" on every visit, so they stream at request time. */}
            <Suspense fallback={<p className="text-sm text-muted">불러오는 중…</p>}>{children}</Suspense>
          </main>
        </Providers>
      </body>
    </html>
  );
}
