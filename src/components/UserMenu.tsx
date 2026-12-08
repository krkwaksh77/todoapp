"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui";

/** Signed-in user (from `/api/me`, fetched in the browser) with a logout button, or a login link. */
export function UserMenu() {
  const { data: me, isPending } = useQuery({ queryKey: ["me"], queryFn: api.me });
  if (isPending) return <div className="h-11 w-24" aria-hidden />;
  if (!me) {
    return (
      <a href="/login" className="inline-flex min-h-11 items-center rounded-pill border-2 border-ink-deep/12 px-[22px] text-sm font-bold text-ink-deep transition-colors duration-200 hover:bg-surface">
        로그인
      </a>
    );
  }
  return (
    <div className="flex items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- 24px external avatar; no image optimization needed */}
      <img src={me.avatar_url} alt="" width={24} height={24} className="h-8 w-8 rounded-full border-2 border-canvas bg-surface" />
      <span className="text-sm font-bold text-ink">{me.username}</span>
      <form method="post" action="/auth/logout">
        <Button type="submit" variant="ghost">
          로그아웃
        </Button>
      </form>
    </div>
  );
}
