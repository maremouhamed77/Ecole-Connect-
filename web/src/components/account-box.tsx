import { createAccount, resetAccountPassword } from "@/app/admin/actions";
import { Form, Submit } from "./form";
import { Badge } from "./ui";

export function AccountBox({ kind, id, userId, email }: { kind: "student" | "teacher" | "parent"; id: string; userId: string | null; email?: string | null }) {
  return (
    <section className="card">
      <h2 className="font-semibold text-navy">Compte de connexion</h2>
      {userId ? (
        <>
          <p className="mt-2 text-sm"><Badge tone="green">Compte actif</Badge></p>
          <Form action={resetAccountPassword} className="mt-3">
            <input type="hidden" name="user_id" value={userId} />
            <Submit className="btn-secondary btn-sm">Générer un nouveau mot de passe provisoire</Submit>
          </Form>
        </>
      ) : (
        <Form action={createAccount} className="mt-2 space-y-2">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <p className="text-sm text-slate-600">
            Aucun compte. {email ? `Le compte utilisera l'adresse ${email}.` : "Un identifiant sera créé automatiquement."} Un mot de passe
            provisoire s&apos;affichera une seule fois : remettez-le à la personne (aucun SMS n&apos;est envoyé à ce stade).
          </p>
          <Submit className="btn-accent btn-sm">Créer le compte</Submit>
        </Form>
      )}
    </section>
  );
}
