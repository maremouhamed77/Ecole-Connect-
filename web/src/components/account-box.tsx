import { createAccount, resetAccountPassword } from "@/app/admin/actions";
import { Form, Submit } from "./form";
import { Badge } from "./ui";

export function AccountBox({ kind, id, userId, login }: { kind: "student" | "teacher" | "parent"; id: string; userId: string | null; login?: string | null }) {
  return (
    <section className="card">
      <h2 className="font-semibold text-navy">Compte de connexion</h2>
      {userId ? (
        <>
          <p className="mt-2 text-sm"><Badge tone="green">Compte actif</Badge></p>
          <p className="mt-2 text-sm text-slate-600">Identifiant : <strong className="tabular-nums text-navy">{login ?? "rattachez un enfant"}</strong></p>
          <Form action={resetAccountPassword} className="mt-3">
            <input type="hidden" name="user_id" value={userId} />
            <Submit className="btn-secondary btn-sm">Générer un nouveau mot de passe provisoire</Submit>
          </Form>
        </>
      ) : (
        <Form action={createAccount} className="mt-2 space-y-2">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          {login && <p className="text-sm text-slate-600">Identifiant : <strong className="tabular-nums text-navy">{login}</strong></p>}
          <p className="text-sm text-slate-600">
            Aucun compte. {login ? "L'identifiant est prêt, il fonctionnera dès que le compte sera créé." : kind === "teacher" ? "Un identifiant PROF sera créé automatiquement." : kind === "parent" ? "Son identifiant sera PAR suivi du numéro de son enfant." : "Son identifiant contiendra son numéro."} Un mot de passe
            provisoire s&apos;affichera une seule fois : remettez-le à la personne (aucun SMS n&apos;est envoyé à ce stade).
          </p>
          <Submit className="btn-accent btn-sm">Créer le compte</Submit>
        </Form>
      )}
    </section>
  );
}
