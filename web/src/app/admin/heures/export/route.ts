import { requireRole } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { fmtDate } from "@/lib/format";
import { monthOf } from "@/lib/heures";
import { xlsxResponse } from "@/lib/xlsx";
import { loadVacataires } from "../data";

export async function GET(request: Request) {
  const { supabase, schoolId, active } = await requireRole("admin");
  const month = monthOf(new URL(request.url).searchParams.get("mois") ?? undefined, todayDakar());
  const rows = await loadVacataires(supabase, schoolId, month);
  return xlsxResponse(`heures-${active.school_code}-${month}.xlsx`, "Heures",
    ["Matricule", "Nom", "Prénom", "Téléphone", "Heures prévues", "Heures faites", "Heures non faites", "Cours à vérifier", "Taux horaire (FCFA)", "Montant brut (FCFA)", "État"],
    rows.map((r) => [r.matricule, r.last_name, r.first_name, r.phone, Number(r.totals.planned), Number(r.totals.done), Number(r.totals.missed), Number(r.totals.to_check),
      r.totals.rate, r.totals.amount === null ? null : Number(r.totals.amount), r.validated_at ? `Validé le ${fmtDate(r.validated_at)}` : "Provisoire"]));
}
