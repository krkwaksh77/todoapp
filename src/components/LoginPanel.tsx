"use client";

import { useSearchParams } from "next/navigation";
import { ErrorText } from "@/components/ui";

const ERRORS: Record<string, string> = {
  denied: "GitHub 로그인이 취소되었습니다.",
  state_mismatch: "로그인 요청이 만료되었거나 올바르지 않습니다. 다시 시도해 주세요.",
  token_exchange: "GitHub 인증에 실패했습니다. 다시 시도해 주세요.",
  user_fetch: "GitHub 사용자 정보를 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.",
  user_invalid: "GitHub 사용자 정보가 올바르지 않습니다.",
  server: "서버 오류로 로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.",
};

export function LoginPanel() {
  const params = useSearchParams();
  return <LoginCard next={params.get("next")} error={params.get("error")} />;
}

export function LoginCard({ next, error }: { next: string | null; error: string | null }) {
  // `next` is passed through as-is; the server only ever redirects to a same-origin path (safeNext).
  const href = next ? `/auth/github?next=${encodeURIComponent(next)}` : "/auth/github";
  return (
    <section className="mx-auto mt-12 max-w-sm space-y-4 rounded-xl border border-line bg-paper p-6">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">로그인</h1>
      <p className="text-sm text-muted">GitHub 계정으로 로그인하면 본인의 할 일만 볼 수 있습니다.</p>
      {error && <ErrorText error={ERRORS[error] ?? "로그인에 실패했습니다. 다시 시도해 주세요."} />}
      <a
        href={href}
        className="inline-flex h-9 w-full items-center justify-center rounded-md bg-ink px-3 text-sm font-medium text-paper transition-colors hover:bg-ink/85"
      >
        GitHub로 로그인
      </a>
    </section>
  );
}
