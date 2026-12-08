"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/client/api";
import { Button } from "@/components/ui";

/** Signed-in user (from `/api/me`, fetched in the browser) with a logout button, or a login link. */
export function UserMenu() {
  const { data: me, isPending } = useQuery({ queryKey: ["me"], queryFn: api.me });
  if (isPending) return <div className="h-9 w-24" aria-hidden />;
  if (!me) {
    return (
      <a href="/login" className="rounded-md px-3 py-1.5 text-sm font-medium text-muted hover:bg-line/60 hover:text-ink">
        로그인
      </a>
    );
  }
  return (
    <div className="flex items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- 24px external avatar; no image optimization needed */}
      <img src={me.avatar_url} alt="" width={24} height={24} className="h-6 w-6 rounded-full border border-line" />
      <span className="text-sm font-medium text-ink">{me.username}</span>
      <form method="post" action="/auth/logout">
        <Button type="submit" variant="ghost">
          로그아웃
        </Button>
      </form>
    </div>
  );
}
