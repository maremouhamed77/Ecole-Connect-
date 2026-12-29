import "server-only";
import { rgb, type PDFPage } from "pdf-lib";
import type { DocData, IssuedDoc } from "./documents";
import { fmtDate } from "./format";
import { hours, LINE_STATUS, monthLabel, type Statement } from "./heures";
import { clean, footer, GREY, H, header, INK, LINE, M, open, pen, SOFT, W, wrap, type Ctx, type PdfSchool } from "./pdf";
import { hhmm } from "./scolarite";
import { adapt, isAdultSchool } from "./terms";

const WHITE = rgb(1, 1, 1);
const long = (d: string) => new Date(d.slice(0, 10) + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(/^1 /, "1er ");
const xof = (n: number) => `${n.toLocaleString("fr-FR")} FCFA`;

// ------------------------------------------------------------------ Certificats, attestations, cartes
export async function documentsPdf(school: PdfSchool, list: IssuedDoc[]): Promise<Uint8Array> {
  const c = await open(school);
  c.doc.setTitle(clean(`${list.length === 1 ? list[0].number : "Documents"} - ${school.name}`));
  const cards = list.filter((d) => d.kind === "carte");
  for (const d of list) if (d.kind !== "carte") letter(c, d);
  for (let i = 0; i < cards.length; i += 10) {
    const page = c.doc.addPage([W, H]);
    cards.slice(i, i + 10).forEach((d, k) => card(c, page, d, k));
  }
  return c.doc.save();
}

function letter(c: Ctx, d: IssuedDoc) {
  const x = d.data, page = c.doc.addPage([W, H]), text = pen(c, page), inner = W - 2 * M - 40;
  const e = x.gender === "F" ? "e" : x.gender === "M" ? "" : "(e)";
  const cert = d.kind === "certificat", title = cert ? "CERTIFICAT DE SCOLARITÉ" : "ATTESTATION D'INSCRIPTION";
  let y = header(c, page, "", `N° ${d.number}`) - 80;
  text(title, M, y, { size: 21, bold: true, align: "center", width: W - 2 * M, color: c.brand });
  text(`Année scolaire ${x.year}`, M, y - 22, { size: 12, align: "center", width: W - 2 * M, color: GREY });
  y -= 80;
  const para = (s: string, gap = 14) => { for (const l of wrap(s, c.font, 12, inner, 12)) { text(l, M + 20, y, { size: 12 }); y -= 20; } y -= gap; };
  // Formule neutre : le site ne devine pas le genre du signataire
  const who = [x.signatory_name, x.signatory_title].filter(Boolean).join(", ");
  para(who ? `Je soussigné(e), ${who} de l'établissement ${c.school.name}, certifie que :` : `Le chef de l'établissement ${c.school.name} certifie que :`);
  const birth = x.birth_date ? `né${e} le ${long(x.birth_date)}${x.birth_place ? ` à ${x.birth_place}` : ""}` : "";
  const boxH = birth ? 78 : 60;
  page.drawRectangle({ x: M + 20, y: y - boxH + 18, width: inner, height: boxH, color: SOFT });
  text(`${x.first_name} ${x.last_name.toUpperCase()}`, M + 34, y - 6, { size: 16, bold: true });
  if (birth) text(birth, M + 34, y - 26, { size: 11.5 });
  text(`N° d'identifiant ${x.matricule}`, M + 34, y - (birth ? 45 : 26), { size: 10.5, color: GREY });
  y -= boxH + 16;
  para(cert ? `est régulièrement inscrit${e} dans notre établissement en classe de ${x.class} et y poursuit sa scolarité au titre de l'année ${x.year}.`
    : `est inscrit${e} dans notre établissement en classe de ${x.class}, au titre de l'année scolaire ${x.year}.`);
  para(`${cert ? "Le présent certificat" : "La présente attestation"} est délivré${cert ? "" : "e"} pour servir et valoir ce que de droit.`, 30);
  text(`Fait à ${c.school.city || "............................"}, le ${long(d.issued_at)}`, M + 20, y, { size: 11.5, align: "right", width: inner });
  text(x.signatory_title || "Le chef d'établissement", M + 20, y - 26, { size: 11.5, bold: true, align: "right", width: inner });
  if (x.signatory_name) text(x.signatory_name, M + 20, y - 42, { size: 11, align: "right", width: inner });
  text("Signature et cachet", M + 20, y - 58, { size: 9, align: "right", width: inner, color: GREY });
  footer(c, page, `Document n° ${d.number}, inscrit au registre de l'établissement, qui peut en confirmer l'authenticité. Valable avec signature et cachet.`);
}

const CW = 242.65, CH = 153.07; // carte au format bancaire : 85,6 x 54 mm
function card(c: Ctx, page: PDFPage, d: IssuedDoc, k: number) {
  const x: DocData = d.data, text = pen(c, page), adult = isAdultSchool(c.school.school_type);
  const X = (W - 2 * CW - 14) / 2 + (k % 2) * (CW + 14), Y = H - 28 - CH - Math.floor(k / 2) * (CH + 5);
  page.drawRectangle({ x: X, y: Y, width: CW, height: CH, color: WHITE, borderColor: LINE, borderWidth: 0.7 });
  page.drawRectangle({ x: X, y: Y + CH - 36, width: CW, height: 36, color: c.brand });
  let tx = X + 10;
  if (c.logo) {
    const r = Math.min(26 / c.logo.width, 26 / c.logo.height);
    page.drawRectangle({ x: X + 8, y: Y + CH - 32, width: 28, height: 28, color: WHITE });
    page.drawImage(c.logo, { x: X + 9 + (26 - c.logo.width * r) / 2, y: Y + CH - 31 + (26 - c.logo.height * r) / 2, width: c.logo.width * r, height: c.logo.height * r });
    tx += 34;
  }
  // Texte blanc sur une couleur foncée, noir sur une couleur claire
  const lum = 0.299 * c.brand.red + 0.587 * c.brand.green + 0.114 * c.brand.blue, on = lum > 0.6 ? INK : WHITE;
  const names = wrap(c.school.name, c.bold, 9, X + CW - 8 - tx, 2);
  names.forEach((l, i) => text(l, tx, Y + CH - (names.length > 1 ? 12 : 16) - i * 10, { size: 9, bold: true, color: on }));
  text(`Carte d'${adult ? "étudiant" : "élève"} · ${x.year}`, tx, Y + CH - 32, { size: 7, color: on });
  page.drawRectangle({ x: X + 10, y: Y + 24, width: 66, height: 84, borderColor: LINE, borderWidth: 0.8, color: SOFT });
  text("Photo", X + 10, Y + 63, { size: 8, color: GREY, align: "center", width: 66 });
  const lx = X + 86, lw = CW - 94;
  let y = Y + CH - 50;
  wrap(x.last_name.toUpperCase(), c.bold, 11, lw, 2).forEach((l) => { text(l, lx, y, { size: 11, bold: true }); y -= 12; });
  wrap(x.first_name, c.bold, 10, lw, 1).forEach((l) => { text(l, lx, y, { size: 10 }); y -= 14; });
  if (x.birth_date) wrap(`Naissance : ${fmtDate(x.birth_date)}${x.birth_place ? `, ${x.birth_place}` : ""}`, c.font, 7.5, lw, 1).forEach((l) => { text(l, lx, y, { size: 7.5, color: GREY }); y -= 11; });
  wrap(`Classe : ${x.class}`, c.bold, 8.5, lw, 1).forEach((l) => { text(l, lx, y, { size: 8.5, bold: true }); y -= 11; });
  text(`N° ${x.matricule}`, lx, y, { size: 8.5, bold: true });
  text(`Valable jusqu'au ${fmtDate(x.year_end)}`, X + 10, Y + 10, { size: 7, color: GREY });
  text(d.number, X + 10, Y + 10, { size: 7, color: GREY, align: "right", width: CW - 20 });
}

// ------------------------------------------------------------------ État mensuel d'un vacataire
export type StatementPdf = { teacher: { first_name: string; last_name: string; matricule: string | null; specialty: string | null }; month: string; st: Statement };
export async function statementsPdf(school: PdfSchool, list: StatementPdf[]): Promise<Uint8Array> {
  const c = await open(school);
  c.doc.setTitle(clean(`Heures de vacation ${monthLabel(list[0].month)} - ${school.name}`));
  for (const s of list) statement(c, s);
  return c.doc.save();
}
function statement(c: Ctx, { teacher: t, month, st }: StatementPdf) {
  const inner = W - 2 * M, ok = !!st.validated_at, title = ok ? "État des heures" : "État PROVISOIRE", tot = st.totals;
  let page = c.doc.addPage([W, H]), text = pen(c, page), y = header(c, page, title, monthLabel(month)) - 14;
  page.drawRectangle({ x: M, y: y - 44, width: inner, height: 48, color: SOFT });
  text(`${t.last_name.toUpperCase()} ${t.first_name}`, M + 10, y - 13, { size: 13, bold: true });
  text(["Vacataire", t.specialty, t.matricule && `Matricule ${t.matricule}`].filter(Boolean).join("   ·   "), M + 10, y - 31, { size: 8.5, color: GREY });
  y -= 58;
  const cols = [66, 78, 95, 116, 50, inner - 405], names = ["Date", "Horaire", "Classe", "Matière", "Durée", "Constat"];
  const head = () => {
    page.drawRectangle({ x: M, y: y - 16, width: inner, height: 18, color: c.brand });
    let x = M; names.forEach((n, i) => { text(n, x + 5, y - 10, { size: 8, bold: true, color: WHITE }); x += cols[i]; });
    y -= 16;
  };
  head();
  for (const l of st.lines.filter((l) => l.status === "fait" || l.status === "non_fait" || (!ok && l.status === "a_verifier"))) {
    const note = wrap([LINE_STATUS[l.status].label, l.planned ? "" : "hors emploi du temps", l.note].filter(Boolean).join(" · "), c.font, 8, cols[5] - 10, 3);
    const h = Math.max(18, note.length * 10 + 7);
    if (y - h < 60) { page = c.doc.addPage([W, H]); text = pen(c, page); y = header(c, page, title, monthLabel(month)) - 14; head(); }
    const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)), done = l.status === "fait";
    let x = M;
    [fmtDate(l.day), `${hhmm(l.starts)} – ${hhmm(l.ends)}`, l.class_name, l.subject ?? "–", done ? hours((mins(l.ends) - mins(l.starts)) / 60) : "0 h"]
      .forEach((v, i) => { text(wrap(v, c.font, 8.5, cols[i] - 8, 1)[0] ?? "", x + 5, y - 12, { size: 8.5, color: done ? INK : GREY }); x += cols[i]; });
    note.forEach((n, i) => text(n, x + 5, y - 12 - i * 10, { size: 8, color: done ? INK : GREY }));
    y -= h;
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: LINE });
  }
  if (y < 200) { page = c.doc.addPage([W, H]); text = pen(c, page); y = header(c, page, title, monthLabel(month)); }
  y -= 16;
  const bw = (inner - 24) / 4;
  ([["Heures prévues", hours(tot.planned)], ["Heures faites", hours(tot.done)], ["Taux horaire", tot.rate ? xof(tot.rate) : "Non renseigné"], ["Montant brut", tot.amount !== null ? xof(Number(tot.amount)) : "–"]] as const).forEach(([k, v], i) => {
    const x = M + i * (bw + 8);
    page.drawRectangle({ x, y: y - 44, width: bw, height: 44, borderColor: LINE, borderWidth: 0.8, color: i === 3 ? SOFT : WHITE });
    text(k, x + 8, y - 14, { size: 7.5, color: GREY });
    text(v, x + 8, y - 33, { size: i > 1 ? 11 : 14, bold: true });
  });
  y -= 60;
  if (tot.overlap) { text("Des cours donnés au même moment à plusieurs classes sont comptés une seule fois.", M, y, { size: 8, color: GREY }); y -= 12; }
  text("Montant brut, avant les retenues prévues par la loi.", M, y, { size: 8, color: GREY });
  y -= 34;
  text(adapt("L'enseignant", c.school.school_type), M, y, { size: 9, color: GREY });
  text("Pour l'administration, signature et cachet", W - M - 220, y, { size: 9, color: GREY, align: "right", width: 220 });
  footer(c, page, ok ? `Validé le ${fmtDate(st.validated_at)}${st.validated_name ? ` par ${st.validated_name}` : ""}.` : "Document provisoire : l'état du mois n'est pas encore validé par l'administration.");
}
