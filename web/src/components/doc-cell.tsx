"use client";
import { useState } from "react";

/** Case de pointage. N'envoie sa valeur que si elle a changé par rapport à la base. */
export function DocCell({ id, received, label }: { id: string; received: boolean; label: string }) {
  const [server, setServer] = useState(received), [on, setOn] = useState(received);
  if (server !== received) { setServer(received); setOn(received); }
  return (
    <label className="grid min-h-10 place-items-center">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} aria-label={label} className={"h-5 w-5 " + (on !== received ? "outline-2 outline-offset-2 outline-amber-600" : "")} />
      {on !== received && <input type="hidden" name="change" value={`${id}:${on ? "recu" : "manquant"}`} />}
    </label>
  );
}
