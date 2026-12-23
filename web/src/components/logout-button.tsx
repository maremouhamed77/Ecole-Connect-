"use client";
import { LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";
import { logout } from "@/app/actions/auth";
import { clearTrail } from "./back-button";

function Inner({ className, label }: { className: string; label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={"inline-flex cursor-pointer items-center justify-center gap-1.5 disabled:cursor-wait disabled:opacity-70 " + className}>
      <LogOut size={17} aria-hidden className="shrink-0" /> {pending ? "Un instant…" : label}
    </button>
  );
}

/** Déconnexion en un seul geste, identique partout. */
export function LogoutButton({ className = "btn-secondary", formClassName, label = "Se déconnecter" }: { className?: string; formClassName?: string; label?: string }) {
  return <form action={logout} onSubmit={clearTrail} className={formClassName}><Inner className={className} label={label} /></form>;
}
