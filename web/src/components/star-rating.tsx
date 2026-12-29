"use client";
import { useState } from "react";
import { Star } from "lucide-react";

const WORD = ["", "Très insuffisant", "Insuffisant", "Correct", "Bien", "Très bien"];

/** Note de 1 à 5 : un clic sur l'étoile voulue. Ce sont de vrais boutons radio, donc utilisables au clavier et au lecteur d'écran. */
export function StarInput({ name = "stars", legend }: { name?: string; legend: string }) {
  const [value, setValue] = useState(0);
  const [over, setOver] = useState(0);
  const shown = over || value;
  return (
    <fieldset>
      <legend className="label">{legend} <span className="text-red-600">*</span></legend>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex" onPointerLeave={() => setOver(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} title={WORD[n]} onPointerEnter={(e) => e.pointerType === "mouse" && setOver(n)}
              className="cursor-pointer rounded-lg p-1.5 transition hover:scale-110 has-focus-visible:outline-2 has-focus-visible:outline-electric">
              <input type="radio" name={name} value={n} checked={value === n} onChange={() => setValue(n)} className="sr-only" aria-label={`${n} étoile${n > 1 ? "s" : ""} sur 5, ${WORD[n].toLowerCase()}`} />
              <Star size={32} strokeWidth={1.6} aria-hidden className={n <= shown ? "fill-amber-400 text-amber-400" : "text-slate-400"} />
            </label>
          ))}
        </div>
        <span className="text-sm font-medium text-slate-600" aria-hidden>{shown ? `${shown} sur 5 · ${WORD[shown]}` : "Touchez une étoile"}</span>
      </div>
    </fieldset>
  );
}
