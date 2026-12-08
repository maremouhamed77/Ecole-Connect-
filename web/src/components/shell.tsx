import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { getSession, ROLE_LABEL, type Role } from "@/lib/auth";
import { DemoBanner, Logo } from "./ui";

type Item = { href: string; label: string; soon?: boolean };
const NAV: Record<Role | "super", Item[]> = {
  admin: [
    { href: "/admin", label: "Tableau de bord" },
    { href: "/admin/eleves", label: "Élèves" },
    { href: "/admin/enseignants", label: "Enseignants" },
    { href: "/admin/parents", label: "Parents" },
    { href: "/admin/classes", label: "Classes" },
    { href: "/admin/matieres", label: "Matières" },
    { href: "/admin/bientot/notes", label: "Notes et bulletins", soon: true },
    { href: "/admin/bientot/absences", label: "Absences et retards", soon: true },
    { href: "/admin/bientot/emplois-du-temps", label: "Emplois du temps", soon: true },
    { href: "/admin/bientot/finances", label: "Finances", soon: true },
    { href: "/admin/bientot/notifications", label: "Communication", soon: true },
    { href: "/admin/utilisateurs", label: "Équipe administrative" },
    { href: "/admin/parametres", label: "Paramètres" },
    { href: "/admin/journal", label: "Journal d'activité" },
  ],
  teacher: [
    { href: "/enseignant", label: "Tableau de bord" },
    { href: "/enseignant/bientot/absences", label: "Faire l'appel", soon: true },
    { href: "/enseignant/bientot/notes", label: "Saisie des notes", soon: true },
    { href: "/enseignant/bientot/devoirs", label: "Devoirs", soon: true },
    { href: "/enseignant/bientot/emplois-du-temps", label: "Emploi du temps", soon: true },
  ],
  parent: [
    { href: "/parent", label: "Mes enfants" },
    { href: "/parent/bientot/notes", label: "Notes et bulletins", soon: true },
    { href: "/parent/bientot/absences", label: "Absences", soon: true },
    { href: "/parent/bientot/finances", label: "Frais de scolarité", soon: true },
    { href: "/parent/bientot/notifications", label: "Annonces", soon: true },
  ],
  student: [
    { href: "/eleve", label: "Mon espace" },
    { href: "/eleve/bientot/notes", label: "Mes notes", soon: true },
    { href: "/eleve/bientot/emplois-du-temps", label: "Emploi du temps", soon: true },
    { href: "/eleve/bientot/devoirs", label: "Devoirs", soon: true },
  ],
  super: [
    { href: "/super-admin", label: "Tableau de bord" },
    { href: "/super-admin/etablissements", label: "Établissements" },
    { href: "/super-admin/abonnements", label: "Formules et abonnements" },
    { href: "/super-admin/acces-support", label: "Accès support" },
  ],
};

export async function Shell({ space, children }: { space: Role | "super"; children: React.ReactNode }) {
  const s = (await getSession())!;
  const items = NAV[space];
  const schoolName = space === "super" ? "Plateforme ÉcoleConnect" : s.active?.school_name ?? s.memberships.find((m) => m.role === space)?.school_name;
  const isDemo = space === "super" ? s.user.email?.endsWith("@demo.ecoleconnect.test") : (s.active?.school_code ?? s.memberships[0]?.school_code ?? "").startsWith("DEMO");
  const contexts = s.memberships.length + (s.profile?.is_super_admin ? 1 : 0);

  const nav = (
    <nav className="space-y-0.5">
      {items.map((i) => (
        <Link key={i.href} href={i.href}
          className={"flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-white/10 " + (i.soon ? "text-white/50" : "text-white/90")}>
          {i.label}
          {i.soon && <span className="rounded bg-white/10 px-1.5 text-[10px] uppercase tracking-wide">bientôt</span>}
        </Link>
      ))}
    </nav>
  );
  const footer = (
    <div className="space-y-2 border-t border-white/10 pt-4 text-sm">
      <Link href="/profil" className="block truncate font-medium text-white hover:underline">{s.profile?.full_name || s.user.email}</Link>
      <p className="text-xs text-white/60">{space === "super" ? "Super Administrateur" : (s.active?.staff_title ?? ROLE_LABEL[space])}</p>
      {contexts > 1 && <Link href="/choisir-espace" className="block text-xs text-sky hover:underline">Changer d&apos;espace</Link>}
      <form action={logout}><button className="text-xs text-white/70 hover:text-white">Se déconnecter</button></form>
    </div>
  );

  return (
    <div className="min-h-dvh">
      {isDemo && <DemoBanner />}
      {/* Mobile */}
      <header className="sticky top-0 z-20 bg-navy text-white lg:hidden">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3">
            <Logo size={30} light />
            <span className="rounded-md bg-white/10 px-3 py-1.5 text-sm">Menu</span>
          </summary>
          <div className="space-y-4 px-4 pb-4">
            <p className="text-xs text-white/60">{schoolName}</p>
            {nav}
            {footer}
          </div>
        </details>
      </header>
      <div className="lg:flex">
        <aside className="hidden w-64 shrink-0 flex-col gap-6 bg-navy p-5 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto">
          <Logo light />
          <p className="-mt-3 text-xs text-white/60">{schoolName}</p>
          <div className="flex-1">{nav}</div>
          {footer}
        </aside>
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

