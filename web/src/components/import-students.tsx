"use client";
import { useActionState } from "react";
import { importStudents, type ImportState } from "@/app/admin/import-action";
import { Submit } from "./form";

export function ImportStudents() {
  const [state, action] = useActionState<ImportState, FormData>(importStudents, {});
  return (
    <div className="mt-4 space-y-3 text-sm">
      <p className="text-slate-600">
        1. Téléchargez le{" "}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- téléchargement de fichier */}
        <a href="/admin/eleves/modele" className="link">modèle Excel</a>. 2. Remplissez une ligne par élève
        (la colonne « Classe » doit reprendre exactement le nom d&apos;une classe). 3. Importez le fichier. Laissez la colonne
        « Matricule » vide : le numéro et les identifiants sont attribués automatiquement, dans l&apos;ordre du fichier. Si vous avez déjà vos
        numéros, indiquez-les. Un élève déjà enregistré est ignoré pour éviter les doublons.
      </p>
      <form action={action} className="flex flex-wrap items-center gap-3">
        <input type="file" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="text-sm" />
        <Submit>Importer</Submit>
      </form>
      {state.error && <p className="rounded-lg bg-red-50 px-4 py-2 text-red-800">{state.error}</p>}
      {state.message && <p className="rounded-lg bg-sky-100 px-4 py-2 text-navy">{state.message}</p>}
      {!!state.report?.length && (
        <div className="max-h-64 overflow-y-auto rounded-lg ring-1 ring-slate-200">
          <table className="table">
            <thead><tr><th>Ligne</th><th>Résultat</th><th>Détail</th></tr></thead>
            <tbody>
              {state.report.map((r) => (
                <tr key={r.line}>
                  <td>{r.line}</td>
                  <td className="whitespace-nowrap">{r.status === "ok" ? "✓ importé" : r.status === "ignore" ? "ignoré" : "✗ erreur"}</td>
                  <td className={r.status === "erreur" ? "text-red-700" : ""}>{r.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
