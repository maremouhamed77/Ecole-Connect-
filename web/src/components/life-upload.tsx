"use client";
import { ImagePlus } from "lucide-react";
import { useId, useState } from "react";
import { attachFile, prepareFile } from "@/app/actions/vie-ecole";

/** Réduit les photos avant l'envoi (1 600 px au plus) : plus rapide sur une connexion mobile. */
async function shrink(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const img = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * k); canvas.height = Math.round(img.height * k);
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, canvas.width, canvas.height);
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((ok) => canvas.toBlob((b) => ok(b ?? file), "image/jpeg", 0.82));
  } catch {
    return file;
  }
}

export function LifeUpload({ target }: { target: { activity_id?: string; event_id?: string } }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send(files: File[]) {
    setBusy(true); setError("");
    try {
      for (const file of files) {
        const blob = await shrink(file);
        const p = await prepareFile(blob.type, blob.size);
        if (!p.url || !p.path) { setError(p.error ?? "Envoi impossible."); break; }
        const r = await fetch(p.url, { method: "PUT", headers: { "Content-Type": blob.type }, body: blob });
        if (!r.ok) { setError("L'envoi a échoué. Vérifiez votre connexion et réessayez."); break; }
        const a = await attachFile(target, { path: p.path, name: file.name, mime: blob.type, size: blob.size });
        if (a.error) { setError(a.error); break; }
      }
    } catch {
      setError("L'envoi a échoué. Vérifiez votre connexion et réessayez.");
    }
    setBusy(false);
  }
  return (
    <div>
      <label htmlFor={id} className={"btn-secondary btn-sm focus-within:outline-2 " + (busy ? "pointer-events-none opacity-60" : "")}>
        <ImagePlus size={16} aria-hidden /> {busy ? "Envoi en cours…" : "Ajouter des photos ou un PDF"}
        <input id={id} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={busy}
          onChange={(e) => { const list = [...(e.target.files ?? [])]; e.target.value = ""; if (list.length) void send(list); }} />
      </label>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
    </div>
  );
}
