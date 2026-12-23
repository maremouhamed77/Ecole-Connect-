import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/ui";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Votre nouvel identifiant" };

/** Affichée après une connexion par adresse e-mail (comptes ouverts avant les identifiants). */
export default async function MonIdentifiant() {
  const s = await getSession();
  if (!s) redirect("/");
  const { data } = await s.supabase.rpc("my_login_ids");
  const ids = (data ?? []) as { login_no: string; label: string; role: string }[];
  if (!ids.length) redirect("/espace");
  return (
    <div className="app-dark grid min-h-dvh place-items-center p-6">
      <div className="card w-full max-w-md p-8">
        <Logo light />
        <h1 className="mt-8 text-2xl font-bold text-white">{ids.length > 1 ? "Vos nouveaux identifiants" : "Votre nouvel identifiant"}</h1>
        <ul className="my-6 space-y-3">
          {ids.map((i) => (
            <li key={i.login_no} className="rounded-2xl bg-slate-100 px-4 py-4 text-center">
              <span className="block text-sm text-slate-600">{i.label}</span>
              <strong className="mt-1 block text-xl font-bold whitespace-nowrap text-white tabular-nums">{i.login_no}</strong>
            </li>
          ))}
        </ul>
        <p className="text-sm text-slate-600">
          {ids.length > 1 ? "Notez-les : chacun ouvre directement son espace, avec votre mot de passe habituel." : "Notez-le et utilisez-le la prochaine fois, avec votre mot de passe habituel."} Dès
          la première connexion avec un identifiant, votre adresse e-mail ne servira plus à vous connecter.
        </p>
        <Link href="/espace" className="btn-primary mt-8 w-full py-3 text-base">C&apos;est noté, continuer</Link>
      </div>
    </div>
  );
}
