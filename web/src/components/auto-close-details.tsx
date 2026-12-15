"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/** Menu déroulant (<details>) qui se referme dès qu'on choisit un lien ou qu'on change de page. */
export function AutoCloseDetails({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  useEffect(() => { if (ref.current) ref.current.open = false; }, [path]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      const d = ref.current;
      if (d?.open && !d.contains(e.target as Node)) d.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <details
      ref={ref}
      className={className}
      onClick={(e) => {
        const t = e.target as HTMLElement;
        if (t.closest("a") || t.closest("button[type=submit], form button")) ref.current!.open = false;
      }}
    >
      {children}
    </details>
  );
}
