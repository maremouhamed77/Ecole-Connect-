"use client";
import { useFormStatus } from "react-dom";
import { ArrowRight, LoaderCircle } from "lucide-react";

/** Bouton « Entrer » de la démonstration, avec état de chargement pendant la connexion. */
export function DemoEnter({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
      className="inline-flex w-full items-center justify-center gap-2 whitespace-nowrap rounded-full bg-crimson px-6 py-3.5 font-bold text-white shadow-lg shadow-crimson/30 transition hover:bg-[#c3101f] disabled:opacity-70 sm:w-auto">
      {pending ? <><LoaderCircle className="size-5 animate-spin" /> Ouverture de l&apos;espace…</> : <>{label} <ArrowRight className="size-5" /></>}
    </button>
  );
}
