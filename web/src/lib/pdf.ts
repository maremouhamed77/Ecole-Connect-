import "server-only";
import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { note2, ordinal, type BulletinData } from "./bulletin";
import { fmtDate } from "./format";
import { PERIOD_LABEL } from "./scolarite";
import { isAdultSchool } from "@/lib/terms";

export const W = 595.28, H = 841.89, M = 40; // A4 portrait
export const INK = rgb(0.06, 0.09, 0.16), GREY = rgb(0.38, 0.43, 0.52), LINE = rgb(0.8, 0.83, 0.88), SOFT = rgb(0.955, 0.965, 0.98);

/** Les polices standard du PDF ne couvrent que l'alphabet occidental : les autres signes sont simplifiés. */
export function clean(s: string | null | undefined): string {
  return (s ?? "").replace(/[\u202f\u00a0\u2009]/g, " ").replace(/[ŋɲ]/g, "n").replace(/[ŊƝ]/g, "N").replace(/ɓ/g, "b").replace(/ɗ/g, "d").replace(/ƴ/g, "y")
    .replace(/[\r\n\t]+/g, " ").replace(/[^\x20-\x7e\u00a1-\u00ff–—‘’“”…•€ŒœŠšŽžŸ]/gu, (c) => {
      const base = c.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return /^[\x20-\x7e]+$/.test(base) ? base : "";
    });
}
export function wrap(text: string, font: PDFFont, size: number, width: number, max: number): string[] {
  const out: string[] = [];
  let line = "";
  const push = (w: string) => {
    // Un mot plus large que la colonne est coupé
    while (font.widthOfTextAtSize(w, size) > width && w.length > 1) {
      let n = w.length - 1;
      while (n > 1 && font.widthOfTextAtSize(w.slice(0, n), size) > width) n--;
      out.push(w.slice(0, n)); w = w.slice(n);
    }
    line = w;
  };
  for (const w of clean(text).split(" ").filter(Boolean)) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= width) line = next;
    else { if (line) out.push(line); push(w); }
  }
  if (line) out.push(line);
  if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/.{1,2}$/, "") + "…"; }
  return out;
}

export type PdfSchool = { name: string; school_type: string | null; address: string | null; city: string | null; phone: string | null; email: string | null; brand_primary: string | null; logo: { mime: string; data: string } | null };
export async function pdfSchool(supabase: SupabaseClient, schoolId: string): Promise<PdfSchool | null> {
  const [{ data: s }, { data: logo }] = await Promise.all([
    supabase.from("schools").select("name, school_type, address, city, phone, email, brand_primary").eq("id", schoolId).maybeSingle(),
    supabase.from("school_logos").select("mime, data").eq("school_id", schoolId).maybeSingle(),
  ]);
  return s ? { ...s, logo } : null;
}

export async function open(school: PdfSchool) {
  const doc = await PDFDocument.create();
  const [font, bold] = await Promise.all([doc.embedFont(StandardFonts.Helvetica), doc.embedFont(StandardFonts.HelveticaBold)]);
  let logo: PDFImage | null = null;
  try { // le format WebP n'existe pas en PDF : le nom de l'école suffit alors
    if (school.logo?.mime === "image/png") logo = await doc.embedPng(school.logo.data);
    else if (school.logo?.mime === "image/jpeg") logo = await doc.embedJpg(school.logo.data);
  } catch { logo = null; }
  const hex = /^#[0-9a-f]{6}$/i.test(school.brand_primary ?? "") ? school.brand_primary! : "#2563EB";
  const brand = rgb(...([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]));
  return { doc, font, bold, logo, brand, school };
}
export type Ctx = Awaited<ReturnType<typeof open>>;
type TextOpt = { size?: number; bold?: boolean; color?: RGB; align?: "left" | "right" | "center"; width?: number };
export function pen(c: Ctx, page: PDFPage) {
  return (s: string, x: number, y: number, o: TextOpt = {}) => {
    const f = o.bold ? c.bold : c.font, size = o.size ?? 9, t = clean(s);
    const w = f.widthOfTextAtSize(t, size);
    const dx = o.align === "right" ? (o.width ?? 0) - w : o.align === "center" ? ((o.width ?? 0) - w) / 2 : 0;
    page.drawText(t, { x: x + dx, y, size, font: f, color: o.color ?? INK });
  };
}
/** En-tête de l'établissement ; renvoie la hauteur où continuer. */
export function header(c: Ctx, page: PDFPage, title: string, subtitle: string) {
  const text = pen(c, page);
  page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: c.brand });
  let x = M;
  if (c.logo) {
    const k = Math.min(52 / c.logo.width, 52 / c.logo.height);
    page.drawImage(c.logo, { x: M, y: H - 82 + (52 - c.logo.height * k) / 2, width: c.logo.width * k, height: c.logo.height * k });
    x += 64;
  }
  const left = wrap(c.school.name, c.bold, 12, 250, 2);
  left.forEach((l, i) => text(l, x, H - 42 - i * 14, { bold: true, size: 12 }));
  const y0 = H - 42 - left.length * 14;
  text([c.school.address, c.school.city].filter(Boolean).join(", "), x, y0, { size: 8, color: GREY });
  text([c.school.phone, c.school.email].filter(Boolean).join(" · "), x, y0 - 11, { size: 8, color: GREY });
  text(title, W - M - 200, H - 44, { bold: true, size: 15, align: "right", width: 200, color: c.brand });
  text(subtitle, W - M - 200, H - 60, { size: 9, align: "right", width: 200, color: GREY });
  page.drawLine({ start: { x: M, y: H - 94 }, end: { x: W - M, y: H - 94 }, thickness: 0.8, color: LINE });
  return H - 94;
}
export const footer = (c: Ctx, page: PDFPage, s: string) => pen(c, page)(s, M, 22, { size: 7, color: GREY });

export type BulletinPdf = {
  student: { first_name: string; last_name: string; matricule: string; birth_date: string | null; birth_place: string | null };
  data: BulletinData; council_comment: string | null; mention: string | null; decision: string | null; published_at: string | null;
};
export async function bulletinsPdf(school: PdfSchool, list: BulletinPdf[]): Promise<Uint8Array> {
  const c = await open(school);
  c.doc.setTitle(clean(`Bulletins - ${school.name}`));
  for (const b of list) bulletin(c, b);
  return c.doc.save();
}

function bulletin(c: Ctx, b: BulletinPdf) {
  let page = c.doc.addPage([W, H]);
  let text = pen(c, page);
  const d = b.data, inner = W - 2 * M;
  const title = b.published_at ? "Bulletin de notes" : "Bulletin PROVISOIRE";
  const sub = `${PERIOD_LABEL(d.period_type, d.period)} · ${d.year}`;
  let y = header(c, page, title, sub) - 14;

  page.drawRectangle({ x: M, y: y - 44, width: inner, height: 48, color: SOFT });
  text(`${b.student.last_name.toUpperCase()} ${b.student.first_name}`, M + 10, y - 13, { bold: true, size: 13 });
  text([`N° d'identifiant ${b.student.matricule}`, b.student.birth_date ? `Naissance : ${fmtDate(b.student.birth_date)}${b.student.birth_place ? ` à ${b.student.birth_place}` : ""}` : ""].filter(Boolean).join("   ·   "), M + 10, y - 31, { size: 8.5, color: GREY });
  text(`Classe : ${d.class}`, W - M - 160, y - 13, { bold: true, size: 11, align: "right", width: 150 });
  text(`Effectif : ${d.class_size}`, W - M - 160, y - 31, { size: 8.5, align: "right", width: 150, color: GREY });
  y -= 58;

  const cols = [{ t: "Matière", w: 138 }, { t: "Coef.", w: 32 }, { t: "Moy.", w: 40 }, { t: "Classe", w: 40 }, { t: "Min", w: 36 }, { t: "Max", w: 36 }, { t: "Appréciation de l'enseignant", w: inner - 322 }];
  const head = () => {
    page.drawRectangle({ x: M, y: y - 16, width: inner, height: 18, color: c.brand });
    let x = M;
    cols.forEach((k, i) => { text(k.t, x + 5, y - 10, { bold: true, size: 8, color: rgb(1, 1, 1), align: i && i < 6 ? "right" : "left", width: k.w - 10 }); x += k.w; });
    y -= 16;
  };
  head();
  for (const [i, l] of d.subjects.entries()) {
    const name = wrap(l.subject, c.bold, 9, cols[0].w - 10, 2), com = wrap(l.comment ?? "", c.font, 8, cols[6].w - 10, 4);
    const h = Math.max(name.length * 11 + (l.teacher ? 9 : 0) + 7, com.length * 10 + 8, 22);
    if (y - h < 60) { page = c.doc.addPage([W, H]); text = pen(c, page); y = header(c, page, title, sub) - 14; head(); }
    if (i % 2) page.drawRectangle({ x: M, y: y - h, width: inner, height: h, color: SOFT });
    name.forEach((n, k) => text(n, M + 5, y - 12 - k * 11, { bold: true, size: 9 }));
    if (l.teacher) text(l.teacher, M + 5, y - 11 - name.length * 11, { size: 7, color: GREY });
    let x = M + cols[0].w;
    [String(Number(l.coef)).replace(".", ","), note2(l.avg), note2(l.class_avg), note2(l.min), note2(l.max)].forEach((v, k) => {
      const w = cols[k + 1].w; text(v, x + 5, y - 13, { size: 9, bold: k === 1, color: k > 1 ? GREY : INK, align: "right", width: w - 10 }); x += w;
    });
    com.forEach((n, k) => text(n, x + 5, y - 12 - k * 10, { size: 8 }));
    y -= h;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: LINE });
  }

  const council = wrap(b.council_comment ?? "", c.font, 9, inner - 20, 5);
  if (y - (185 + council.length * 12) < 40) { page = c.doc.addPage([W, H]); text = pen(c, page); y = header(c, page, title, sub); }
  y -= 14;
  const box = (x: number, w: number, label: string, value: string, small: string) => {
    page.drawRectangle({ x, y: y - 50, width: w, height: 50, borderColor: LINE, borderWidth: 0.8, color: rgb(1, 1, 1) });
    text(label, x + 8, y - 13, { size: 7.5, color: GREY });
    text(value, x + 8, y - 31, { size: 15, bold: true });
    text(small, x + 8, y - 43, { size: 7, color: GREY });
  };
  const boxes: [string, string, string][] = [
    ["Moyenne générale", `${note2(d.general)} / 20`, `Total des coefficients : ${note2(d.coefs).replace(",00", "")}`],
    ...(d.rank ? [["Rang", `${ordinal(d.rank)} / ${d.ranked}`, "Ex æquo compris"] as [string, string, string]] : []),
    ["Moyenne de la classe", note2(d.class_avg), `De ${note2(d.class_min)} à ${note2(d.class_max)}`],
    d.annual !== null ? ["Moyenne annuelle", `${note2(d.annual)} / 20`, `Absences ${d.absences} · retards ${d.lates}`]
      : ["Absences", String(d.absences), `${d.unjustified} non justifiée(s) · ${d.lates} retard(s)`],
  ];
  const bw = (inner - 8 * (boxes.length - 1)) / boxes.length;
  boxes.forEach((v, i) => box(M + i * (bw + 8), bw, ...v));
  y -= 68;
  text("Appréciation du conseil de classe", M, y, { bold: true, size: 10 });
  if (b.mention) text(b.mention, W - M - 220, y, { bold: true, size: 10, color: c.brand, align: "right", width: 220 });
  y -= 15;
  council.forEach((l) => { text(l, M, y, { size: 9 }); y -= 12; });
  if (b.decision) { text(`Décision : ${b.decision}`, M, y - 2, { bold: true, size: 9 }); y -= 14; }
  y -= 14;
  text(isAdultSchool(c.school.school_type) ? "Signature de l'étudiant" : "Signature du parent/tuteur", M, y, { size: 8, color: GREY });
  text("Le chef d'établissement", W - M - 160, y, { size: 8, color: GREY, align: "right", width: 160 });
  footer(c, page, b.published_at ? `Publié le ${fmtDate(b.published_at)}. Absent, dispensé et non rendu ne comptent pas dans les moyennes.` : "Document provisoire, sans valeur officielle : les bulletins ne sont pas encore publiés.");
}

export type ReceiptPdf = {
  receipt_no: string; amount_xof: number; method: string; reference: string | null; paid_on: string; note: string | null; recorded_name: string | null;
  cancelled_at: string | null; cancel_reason: string | null; student: string; matricule: string; className: string | null; year: string; balance: { total: number; paid: number } | null;
};
export async function receiptPdf(school: PdfSchool, r: ReceiptPdf): Promise<Uint8Array> {
  const c = await open(school);
  c.doc.setTitle(clean(`Reçu ${r.receipt_no}`));
  const page = c.doc.addPage([W, H]), text = pen(c, page);
  const money = (n: number) => `${n.toLocaleString("fr-FR")} FCFA`;
  let y = header(c, page, r.cancelled_at ? "Reçu ANNULÉ" : "Reçu de paiement", `N° ${r.receipt_no}`) - 24;
  page.drawRectangle({ x: M, y: y - 46, width: W - 2 * M, height: 54, color: SOFT });
  text("Montant reçu", M + 12, y - 8, { size: 9, color: GREY });
  text(money(r.amount_xof), M + 12, y - 32, { size: 20, bold: true, color: r.cancelled_at ? GREY : INK });
  text(`Le ${fmtDate(r.paid_on)}`, W - M - 212, y - 30, { size: 11, align: "right", width: 200 });
  y -= 74;
  const rows: [string, string][] = [["Élève", r.student], ["Matricule", r.matricule], ["Classe", r.className ?? "–"], ["Année scolaire", r.year], ["Moyen de paiement", r.method]];
  if (r.reference) rows.push(["Référence", r.reference]);
  if (r.note) rows.push(["Objet", r.note]);
  if (r.recorded_name) rows.push(["Encaissé par", r.recorded_name]);
  if (r.cancelled_at) rows.push(["Annulé le", `${fmtDate(r.cancelled_at)} · ${r.cancel_reason ?? ""}`]);
  if (r.balance) rows.push(["Total des frais de l'année", money(r.balance.total)], ["Total payé à ce jour", money(r.balance.paid)],
    [r.balance.total - r.balance.paid >= 0 ? "Reste à payer sur l'année" : "Avance", money(Math.abs(r.balance.total - r.balance.paid))]);
  for (const [k, v] of rows) {
    const lines = wrap(v, c.bold, 10, 320, 3);
    text(k, M, y, { size: 9.5, color: GREY });
    lines.forEach((l, i) => text(l, M + 180, y - i * 12, { size: 10, bold: true }));
    y -= 10 + lines.length * 12;
    page.drawLine({ start: { x: M, y: y + 9 }, end: { x: W - M, y: y + 9 }, thickness: 0.5, color: LINE });
    y -= 6;
  }
  text("Cachet et signature", W - M - 160, y - 20, { size: 9, color: GREY, align: "right", width: 160 });
  footer(c, page, `Reçu numéroté par ÉcoleConnect. Situation au ${fmtDate(new Date().toISOString().slice(0, 10))}.`);
  return c.doc.save();
}

export const pdfResponse = (bytes: Uint8Array, name: string) => new Response(Buffer.from(bytes), {
  headers: { "Content-Type": "application/pdf", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `inline; filename="${name.normalize("NFD").replace(/[^\w.-]+/g, "-")}"` },
});
