import { Suspense } from "react";
import { LoginCard, LoginPanel } from "@/components/LoginPanel";

export const metadata = { title: "로그인 · 할일 관리" };

/** Static page; the query string (`next`, `error`) is read in the browser by LoginPanel. */
export default function LoginPage() {
  return (
    <Suspense fallback={<LoginCard next={null} error={null} />}>
      <LoginPanel />
    </Suspense>
  );
}
