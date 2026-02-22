"use client";

import React from "react";

export function clsx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("rounded-xl border bg-white", className)} {...props} />;
}
export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("p-4 border-b", className)} {...props} />;
}
export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={clsx("text-base font-semibold", className)} {...props} />;
}
export function CardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("p-4", className)} {...props} />;
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "danger";
  size?: "sm" | "md";
}) {
  const base = "inline-flex items-center justify-center rounded-lg font-medium transition disabled:opacity-50 disabled:cursor-not-allowed";
  const sizes = size === "sm" ? "h-9 px-3 text-sm" : "h-10 px-4 text-sm";
  const variants =
    variant === "secondary"
      ? "bg-slate-100 text-slate-900 hover:bg-slate-200"
      : variant === "outline"
      ? "border bg-white hover:bg-slate-50"
      : variant === "danger"
      ? "bg-red-600 text-white hover:bg-red-700"
      : "bg-slate-900 text-white hover:bg-slate-800";
  return <button className={clsx(base, sizes, variants, className)} {...props} />;
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={clsx(
        "h-10 w-full rounded-lg border px-3 text-sm outline-none focus:ring-2 focus:ring-slate-300",
        className
      )}
      {...props}
    />
  );
}

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={clsx("text-sm font-medium", className)} {...props} />;
}

export function Badge({
  className,
  variant = "outline",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: "outline" | "secondary" | "ok" | "bad" }) {
  const base = "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold";
  const styles =
    variant === "secondary"
      ? "bg-slate-100 text-slate-700"
      : variant === "ok"
      ? "bg-emerald-100 text-emerald-700"
      : variant === "bad"
      ? "bg-red-100 text-red-700"
      : "border text-slate-700";
  return <span className={clsx(base, styles, className)} {...props} />;
}

export function Divider() {
  return <div className="h-px w-full bg-slate-200" />;
}

export function Switch({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={clsx(
        "relative inline-flex h-6 w-11 items-center rounded-full transition",
        checked ? "bg-slate-900" : "bg-slate-300"
      )}
      aria-pressed={checked}
    >
      <span
        className={clsx(
          "inline-block h-5 w-5 transform rounded-full bg-white transition",
          checked ? "translate-x-5" : "translate-x-1"
        )}
      />
    </button>
  );
}

export function Alert({
  title,
  desc,
  type = "info",
}: {
  title: string;
  desc: string;
  type?: "info" | "ok" | "bad";
}) {
  const style =
    type === "ok" ? "border-emerald-200 bg-emerald-50" : type === "bad" ? "border-red-200 bg-red-50" : "border-slate-200 bg-slate-50";
  return (
    <div className={clsx("rounded-xl border p-4", style)}>
      <div className="font-semibold text-sm">{title}</div>
      <div className="mt-1 text-sm text-slate-700 whitespace-pre-wrap">{desc}</div>
    </div>
  );
}
