import { requireRole } from "@/lib/auth";
import { IMPORT_HEADERS, xlsxResponse } from "@/lib/xlsx";

export async function GET() {
  await requireRole("admin");
  return xlsxResponse("modele-import-eleves.xlsx", "Élèves", IMPORT_HEADERS, [
    ["2026-0001", "Exemple", "ÉLÈVE", "F", "15/03/2010", "Dakar", "Médina, Dakar", "+221 77 000 00 00", "2nde S"],
  ]);
}
