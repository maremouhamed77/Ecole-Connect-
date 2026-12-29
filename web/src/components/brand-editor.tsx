"use client";
import { useState } from "react";
import { ImageUp, RotateCcw } from "lucide-react";
import { saveBranding } from "@/app/admin/actions";
import { contrast, DEFAULT_BRAND, HEX_RE, MENU_CONTRAST, readable } from "@/lib/brand";
import { Form, Submit } from "./form";

const toHex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();

/** Couleurs dominantes d'un logo (calcul local, rien n'est envoyé ailleurs). */
function extractColors(img: HTMLImageElement): string[] {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 64, 64);
  const px = ctx.getImageData(0, 0, 64, 64).data;
  const buckets = new Map<string, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 200) continue;
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const min = Math.min(r, g, b);
    if (min > 235) continue; // blanc / fond
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const e = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    e.n++; e.r += r; e.g += g; e.b += b;
    buckets.set(key, e);
  }
  return [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 6)
    .map((e) => toHex(Math.round(e.r / e.n), Math.round(e.g / e.n), Math.round(e.b / e.n)));
}

function sat(hex: string) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const max = Math.max(...v), min = Math.min(...v);
  return max === 0 ? 0 : (max - min) / max;
}

export function BrandEditor({ primary, secondary, logoSrc, schoolName }: {
  primary: string; secondary: string; logoSrc: string | null; schoolName: string;
}) {
  const [p, setP] = useState(primary);
  const [s, setS] = useState(secondary);
  const [logo, setLogo] = useState<{ data: string; mime: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(logoSrc);
  const [swatches, setSwatches] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    setErr(null);
    const f = e.target.files?.[0];
    if (!f) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type)) return setErr("Format accepté : PNG, JPEG ou WebP.");
    if (f.size > 5_000_000) return setErr("Image trop lourde (5 Mo maximum).");
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      // Réduction à 256 px maximum : logo léger pour les connexions lentes
      const k = Math.min(1, 256 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      const mime = f.type === "image/jpeg" ? "image/jpeg" : "image/png";
      const dataUrl = c.toDataURL(mime, 0.9);
      setLogo({ data: dataUrl.split(",")[1], mime });
      setPreview(dataUrl);
      const cols = extractColors(img);
      setSwatches(cols);
      const vivid = cols.filter((x) => sat(x) > 0.35);
      const dark = [...cols].sort((a, b) => contrast(b, "#FFFFFF") - contrast(a, "#FFFFFF"));
      if (vivid[0]) setP(vivid[0]);
      if (dark[0] && contrast(dark[0], "#FFFFFF") >= 7) setS(dark[0]);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => setErr("Image illisible.");
    img.src = url;
  }

  const lowContrast = contrast(p, "#FFFFFF") < 4.5;
  const lowContrastSide = contrast(s, "#FFFFFF") < MENU_CONTRAST;

  const menu = HEX_RE.test(s) ? readable(s, MENU_CONTRAST) : DEFAULT_BRAND.secondary, action = HEX_RE.test(p) ? readable(p, 5) : DEFAULT_BRAND.primary;

  return (
    <Form action={saveBranding} className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div className="space-y-5">
        <div>
          <p className="label">Logo</p>
          <label className="flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed border-slate-300 p-4 transition hover:border-electric">
            {preview
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={preview} alt="Logo de l'établissement" className="h-16 w-16 rounded-xl bg-white object-contain ring-1 ring-slate-200" />
              : <span className="grid h-16 w-16 place-items-center rounded-xl bg-slate-100 text-slate-400"><ImageUp aria-hidden /></span>}
            <span className="text-sm text-slate-600">
              <span className="font-semibold text-electric">Choisir une image</span> (PNG, JPEG ou WebP).<br />
              Les couleurs du logo sont proposées automatiquement.
            </span>
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={onFile} className="sr-only" data-testid="logo-file" />
          </label>
          {err && <p className="mt-1 text-sm text-red-700">{err}</p>}
          {logo && <><input type="hidden" name="logo_data" value={logo.data} /><input type="hidden" name="logo_mime" value={logo.mime} /></>}
        </div>
        {swatches.length > 0 && (
          <div>
            <p className="label">Couleurs trouvées dans le logo</p>
            <div className="flex flex-wrap gap-2">
              {swatches.map((c) => (
                <span key={c} className="flex items-center gap-1 rounded-full bg-slate-50 p-1 pr-2 text-xs ring-1 ring-slate-200">
                  <span className="h-5 w-5 rounded-full ring-1 ring-black/10" style={{ background: c }} />{c}
                  <button type="button" onClick={() => setP(c)} className="ml-1 text-electric hover:underline">principale</button>
                  <button type="button" onClick={() => setS(c)} className="text-electric hover:underline">menu</button>
                </span>
              ))}
            </div>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="f-brand_primary" className="label">Couleur principale (boutons, liens)</label>
            <div className="flex gap-2">
              <input type="color" value={p} onChange={(e) => setP(e.target.value.toUpperCase())} aria-label="Choisir la couleur principale" className="h-11 w-14 rounded-lg border border-slate-300" />
              <input id="f-brand_primary" name="brand_primary" value={p} onChange={(e) => setP(e.target.value)} className="input font-mono" />
            </div>
            {lowContrast && <p className="mt-1 text-xs text-amber-700">Couleur claire : elle sera un peu foncée pour que les boutons et les liens restent lisibles.</p>}
          </div>
          <div>
            <label htmlFor="f-brand_secondary" className="label">Couleur des titres et des textes du menu</label>
            <div className="flex gap-2">
              <input type="color" value={s} onChange={(e) => setS(e.target.value.toUpperCase())} aria-label="Choisir la couleur du menu" className="h-11 w-14 rounded-lg border border-slate-300" />
              <input id="f-brand_secondary" name="brand_secondary" value={s} onChange={(e) => setS(e.target.value)} className="input font-mono" />
            </div>
            {lowContrastSide && <p className="mt-1 text-xs text-amber-700">Couleur claire : elle sera foncée pour que le menu et les titres restent lisibles.</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Submit>Enregistrer l&apos;identité visuelle</Submit>
          <button type="button" className="btn-secondary" onClick={() => { setP(DEFAULT_BRAND.primary); setS(DEFAULT_BRAND.secondary); }}>
            <RotateCcw size={15} aria-hidden /> Couleurs ÉcoleConnect
          </button>
        </div>
      </div>
      {/* Aperçu en direct */}
      <div aria-label="Aperçu" className="overflow-hidden rounded-2xl ring-1 ring-slate-200">
        <div className="border-b border-[#DFE9F5] bg-[#FFFFFF] p-4" style={{ color: menu }}>
          <div className="flex items-center gap-2">
            {preview
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={preview} alt="" className="h-9 w-9 rounded-lg bg-white object-contain p-0.5" />
              : <span className="h-9 w-9 rounded-lg" style={{ background: action }} />}
            <span className="text-sm font-semibold">{schoolName}</span>
          </div>
          <ul className="mt-4 space-y-1 text-xs"><li className="rounded-lg px-2 py-1.5 font-semibold" style={{ background: `color-mix(in oklab, ${action}, white 85%)` }}>Tableau de bord</li><li className="px-2 py-1.5">Élèves</li><li className="px-2 py-1.5">Classes</li></ul>
        </div>
        <div className="space-y-3 bg-[#F8FBFF] p-4">
          <p className="font-semibold" style={{ color: menu }}>Aperçu</p>
          <span className="inline-block rounded-xl px-4 py-2 text-sm font-semibold text-white" style={{ background: action }}>Bouton principal</span>
          <p className="text-sm" style={{ color: action }}>Lien d&apos;exemple</p>
        </div>
      </div>
    </Form>
  );
}
