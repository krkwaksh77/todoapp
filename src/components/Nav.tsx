"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const LINKS = [
  { href: "/", label: "보드" },
  { href: "/todos", label: "할 일" },
  { href: "/weekly-plans", label: "주간 계획" },
  { href: "/goals", label: "1년 목표" },
];

/** Highlights the current section; the pathname is only known at request time. */
export function Nav() {
  return (
    <Suspense fallback={<NavLinks pathname={null} />}>
      <CurrentNav />
    </Suspense>
  );
}

function CurrentNav() {
  return <NavLinks pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="주 메뉴" className="flex flex-wrap gap-2">
      {LINKS.map(({ href, label }) => {
        const active = pathname !== null && (href === "/" ? pathname === "/" : pathname.startsWith(href));
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 items-center rounded-pill px-4 text-sm font-bold transition-colors duration-200 ease-out ${
              active ? "bg-ink-deep text-canvas" : "border border-hairline bg-canvas text-ink hover:bg-surface"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
