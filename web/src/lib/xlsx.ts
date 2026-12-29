import "server-only";
import ExcelJS from "exceljs";

export async function xlsxResponse(filename: string, sheet: string, headers: string[], rows: (string | number | null)[][], textColumn?: number) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ÉcoleConnect";
  const ws = wb.addWorksheet(sheet);
  ws.addRow(headers);
  ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2545" } };
  rows.forEach((r) => ws.addRow(r));
  ws.columns.forEach((c) => (c.width = 20));
  if (textColumn) ws.getColumn(textColumn).numFmt = "@"; // Excel garde les zéros du début (0457)
  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}

export const IMPORT_HEADERS = ["Matricule (facultatif)", "Prénom", "Nom", "Sexe (M/F)", "Date de naissance (JJ/MM/AAAA)", "Lieu de naissance", "Adresse", "Téléphone", "Classe"];
