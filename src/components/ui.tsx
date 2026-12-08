import type { ComponentProps, ReactNode } from "react";

/** text-input: 44px high, 8px radius, 1px hairline; focus thickens to 2px in the primary colour (ring fills the extra px). */
export const inputCls =
  "h-11 rounded-field border border-hairline bg-canvas px-3 text-base text-ink placeholder:text-muted focus:border-primary focus:shadow-[0_0_0_1px_var(--primary)] focus:outline-none";

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const BUTTON_STYLES: Record<ButtonVariant, string> = {
  // in-product action: cobalt pill, deepens when pressed
  primary: "bg-primary px-[30px] text-on-primary hover:bg-primary-deep active:bg-primary-deep disabled:bg-disabled disabled:text-canvas",
  // outlined pill, 2px ink border
  secondary: "border-2 border-ink-deep px-7 text-ink-deep hover:bg-surface active:bg-surface disabled:opacity-40",
  // quiet outline for tertiary actions
  ghost: "border-2 border-ink-deep/12 px-[22px] text-ink-deep hover:bg-surface active:bg-surface disabled:opacity-40",
  danger: "border-2 border-critical/25 px-[22px] text-critical hover:bg-critical/5 active:bg-critical/10 disabled:opacity-40",
};

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return (
    <button
      className={`inline-flex h-11 items-center justify-center rounded-pill text-sm font-bold whitespace-nowrap transition-colors duration-200 ease-out disabled:cursor-not-allowed ${BUTTON_STYLES[variant]} ${className}`}
      {...props}
    />
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div className="flex items-center gap-3">
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-2 flex-1 overflow-hidden rounded-pill bg-line"
      >
        <div className="h-full rounded-pill bg-accent transition-[width] duration-300 ease-in-out" style={{ width: `${percent}%` }} />
      </div>
      <span className="w-11 text-right text-sm font-bold tabular-nums text-ink">{percent}%</span>
    </div>
  );
}

export function ErrorText({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p role="alert" className="rounded-tile border border-critical-strong bg-canvas px-4 py-3 text-sm text-critical">
      {error instanceof Error ? error.message : String(error)}
    </p>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <h1 className="text-[1.75rem] leading-[1.28] font-semibold text-ink-deep md:text-4xl">{title}</h1>
      {children}
    </header>
  );
}

/** Panel. Default is a white card with a hairline border; `soft` is the borderless surface-contrast variant. */
export function Section({
  title,
  children,
  aside,
  soft = false,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
  soft?: boolean;
}) {
  return (
    <section
      className={`p-6 sm:p-8 ${soft ? "rounded-panel bg-surface" : "rounded-feature border border-line bg-canvas"}`}
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-lg leading-[1.44] font-bold text-ink-deep">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted">{children}</p>;
}
