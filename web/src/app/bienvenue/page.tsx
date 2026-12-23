import { redirect } from "next/navigation";
import { Building2, Rocket } from "lucide-react";
import { createMySchool } from "@/app/actions/inscription";
import { LogoutButton } from "@/components/logout-button";
import { getSession } from "@/lib/auth";
import { Logo } from "@/components/ui";

export const metadata = { title: "Bienvenue" };

type Pending = { name?: string; city?: string; plan?: string };

export default async function Bienvenue({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
  const { erreur } = await searchParams;
  const s = await getSession();
  if (!s) redirect("/connexion");
  const pending = s.user.user_metadata?.pending_school as Pending | undefined;
  if (s.memberships.length && !pending) redirect("/espace");
  if (!pending) redirect("/sans-acces");
  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink p-5 text-white">
      <div className="w-full max-w-lg rounded-[2rem] bg-[#0E1A38] p-8 ring-1 ring-white/10 sm:p-10">
        <Logo light />
        <p className="mt-8 text-xs font-bold tracking-[.25em] text-crimson uppercase">Adresse confirmée</p>
        <h1 className="mt-3 text-3xl font-extrabold">Bienvenue, {String(s.user.user_metadata?.full_name ?? "").split(" ")[0]} !</h1>
        <div className="mt-6 flex items-center gap-4 rounded-2xl bg-white/5 p-4 ring-1 ring-white/10">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-electric/20 text-[#7FA6FF]"><Building2 /></span>
          <div><p className="font-bold">{pending.name}</p><p className="text-sm text-white/60">{pending.city} · essai gratuit</p></div>
        </div>
        {erreur && <p role="alert" className="mt-5 rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-200 ring-1 ring-red-400/30">La création n&apos;a pas abouti. Réessayez dans un instant ; si cela continue, appelez votre interlocuteur ÉcoleConnect.</p>}
        <form action={createMySchool} className="mt-8">
          <button className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-crimson px-6 py-4 text-lg font-bold shadow-lg shadow-crimson/30 transition hover:brightness-110">
            <Rocket className="size-5" /> Ouvrir l&apos;espace de mon école
          </button>
        </form>
        <p className="mt-4 text-center text-sm text-white/50">Un assistant vous guide ensuite pour ajouter vos classes, vos enseignants et vos élèves.</p>
        <LogoutButton formClassName="mt-6 text-center" className="rounded-full px-5 py-2.5 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/10" />
      </div>
    </div>
  );
}
