"use client";
import { useState } from "react";
import { Field } from "@/components/form";
import { PREFIXES, prefixOf } from "@/lib/identifiants";

/** Champ « Identifiant » : dès que le préfixe est reconnu, l'espace qui va s'ouvrir s'affiche. */
export function IdentifierField() {
  const [value, setValue] = useState("");
  const p = PREFIXES[prefixOf(value) ?? ""];
  return (
    <div onInput={(e) => { const t = e.target as HTMLInputElement; if (t.name === "identifier") setValue(t.value); }} className="relative">
      <Field name="identifier" label="Identifiant" autoComplete="username" autoCapitalize="characters" />
      <span role="status" className={"absolute top-0 right-0 rounded-full px-2.5 py-0.5 text-xs font-bold text-white transition-opacity duration-200 " + (p ? "opacity-100" : "opacity-0")}
        style={p && { background: `linear-gradient(90deg, ${p.from}, ${p.to})` }}>{p?.label}</span>
    </div>
  );
}
