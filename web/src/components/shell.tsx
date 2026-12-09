import Link from "next/link";
import {
  BarChart3, BookOpen, CalendarDays, ClipboardCheck, CreditCard, FileText, GraduationCap, HeartHandshake, Home, Inbox, KeyRound,
  LayoutDashboard, LifeBuoy, ListChecks, LogOut, Megaphone, NotebookPen, Receipt, ScrollText, Settings, ShieldCheck, Tags, UserCog,
  Users, Wand2, School, Video, ClipboardList, type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { getSession, ROLE_LABEL, type Role } from "@/lib/auth";
import { DemoBanner, Logo } from "./ui";
import { MotionProvider } from "./motion";
import { brandStyle } from "@/lib/brand";
import { adapt } from "@/lib/terms";

type Item = { href: string; label: string; soon?: boolean };

// Icônes vectorielles (Lucide) associées aux entrées de menu
const ICON: Record<string, LucideIcon> = {
  "/admin": LayoutDashboard, "/admin/eleves": GraduationCap, "/admin/enseignants": Users, "/admin/parents": HeartHandshake,
  "/admin/classes": School, "/admin/matieres": BookOpen, "/admin/bientot/notes": NotebookPen, "/admin/bientot/absences": ClipboardCheck,
  "/admin/bientot/emplois-du-temps": CalendarDays, "/admin/bientot/finances": CreditCard, "/admin/bientot/notifications": Megaphone,
  "/admin/configuration": Wand2, "/admin/acces": KeyRound, "/admin/utilisateurs": UserCog, "/admin/parametres": Settings,
  "/admin/journal": ScrollText, "/admin/cours-en-ligne": Video, "/admin/travail-a-distance": ClipboardList,
  "/enseignant/cours-en-ligne": Video, "/enseignant/travail-a-distance": ClipboardList, "/eleve/cours-en-ligne": Video,
  "/eleve/travail-a-distance": ClipboardList, "/parent/cours-en-ligne": Video, "/parent/travail-a-distance": ClipboardList, "/admin/abonnement": Receipt, "/admin/assistance": LifeBuoy,
  "/enseignant": LayoutDashboard, "/enseignant/bientot/absences": ClipboardCheck, "/enseignant/bientot/notes": NotebookPen,
  "/enseignant/bientot/devoirs": FileText, "/enseignant/bientot/emplois-du-temps": CalendarDays,
  "/parent": Home, "/parent/bientot/notes": NotebookPen, "/parent/bientot/absences": ClipboardCheck, "/parent/bientot/finances": CreditCard,
  "/parent/bientot/notifications": Megaphone, "/eleve": Home, "/eleve/bientot/notes": NotebookPen, "/eleve/bientot/emplois-du-temps": CalendarDays,
  "/eleve/bientot/devoirs": FileText, "/super-admin": BarChart3, "/super-admin/demandes": Inbox, "/super-admin/etablissements": School,
  "/super-admin/factures": Receipt, "/super-admin/abonnements": Tags, "/super-admin/assistance": LifeBuoy,
  "/super-admin/acces-support": ShieldCheck, "/super-admin/journal": ListChecks,
};
const NAV: Record<Role | "super", Item[]> = {
  admin: [
    { href: "/admin", label: "Tableau de bord" },
    { href: "/admin/eleves", label: "Élèves" },
    { href: "/admin/enseignants", label: "Enseignants" },
    { href: "/admin/parents", label: "Parents" },
    { href: "/admin/classes", label: "Classes" },
    { href: "/admin/matieres", label: "Matières" },
    { href: "/admin/cours-en-ligne", label: "Cours en ligne" },
    { href: "/admin/travail-a-distance", label: "Travail à distance" },
    { href: "/admin/bientot/notes", label: "Notes et bulletins", soon: true },
    { href: "/admin/bientot/absences", label: "Absences et retards", soon: true },
    { href: "/admin/bientot/emplois-du-temps", label: "Emplois du temps", soon: true },
    { href: "/admin/bientot/finances", label: "Finances", soon: true },
    { href: "/admin/bientot/notifications", label: "Communication", soon: true },
    { href: "/admin/configuration", label: "Assistant de configuration" },
    { href: "/admin/acces", label: "Accès élèves et parents" },
    { href: "/admin/utilisateurs", label: "Équipe administrative" },
    { href: "/admin/parametres", label: "Paramètres" },
    { href: "/admin/journal", label: "Journal d'activité" },
    { href: "/admin/abonnement", label: "Abonnement et factures" },
    { href: "/admin/assistance", label: "Assistance ÉcoleConnect" },
  ],
  teacher: [
    { href: "/enseignant", label: "Tableau de bord" },
    { href: "/enseignant/bientot/absences", label: "Faire l'appel", soon: true },
    { href: "/enseignant/bientot/notes", label: "Saisie des notes", soon: true },
    { href: "/enseignant/cours-en-ligne", label: "Cours en ligne" },
    { href: "/enseignant/travail-a-distance", label: "Travail à distance" },
    { href: "/enseignant/bientot/emplois-du-temps", label: "Emploi du temps", soon: true },
  ],
  parent: [
    { href: "/parent", label: "Mes enfants" },
    { href: "/parent/cours-en-ligne", label: "Cours en ligne" },
    { href: "/parent/travail-a-distance", label: "Travail à distance" },
    { href: "/parent/bientot/notes", label: "Notes et bulletins", soon: true },
    { href: "/parent/bientot/absences", label: "Absences", soon: true },
    { href: "/parent/bientot/finances", label: "Frais de scolarité", soon: true },
    { href: "/parent/bientot/notifications", label: "Annonces", soon: true },
  ],
  student: [
    { href: "/eleve", label: "Mon espace" },
    { href: "/eleve/bientot/notes", label: "Mes notes", soon: true },
    { href: "/eleve/bientot/emplois-du-temps", label: "Emploi du temps", soon: true },
    { href: "/eleve/cours-en-ligne", label: "Cours en ligne" },
    { href: "/eleve/travail-a-distance", label: "Travail à distance" },
  ],
  super: [
    { href: "/super-admin", label: "Tableau de bord" },
    { href: "/super-admin/demandes", label: "Demandes commerciales" },
    { href: "/super-admin/etablissements", label: "Établissements et essais" },
    { href: "/super-admin/factures", label: "Factures" },
    { href: "/super-admin/abonnements", label: "Tarifs et formules" },
    { href: "/super-admin/assistance", label: "Assistance" },
    { href: "/super-admin/acces-support", label: "Accès support" },
    { href: "/super-admin/journal", label: "Journal technique" },
  ],
};

export async function Shell({ space, children }: { space: Role | "super"; children: React.ReactNode }) {
  const s = (await getSession())!;
  const items0 = NAV[space];
  const schoolName = space === "super" ? "Plateforme ÉcoleConnect" : s.active?.school_name ?? s.memberships.find((m) => m.role === space)?.school_name;
  const isDemo = space === "super" ? s.user.email?.endsWith("@demo.ecoleconnect.test") : (s.active?.school_code ?? s.memberships[0]?.school_code ?? "").startsWith("DEMO");
  const ms = space === "super" ? null : (s.active ?? s.memberships.find((m) => m.role === space) ?? null);
  const items = items0.map((i) => ({ ...i, label: adapt(i.label, ms?.school_type) }));
  const brand = ms ? brandStyle(ms.brand_primary, ms.brand_secondary) : undefined;
  const schoolLogo = ms?.logo_version ? `/logo/${ms.school_id}?v=${ms.logo_version}` : null;
  const initials = (schoolName ?? "").replace(/[^A-Za-zÀ-ÿ0-9 -]/g, "").split(/[\s-]+/).filter((w) => w.length > 2 || /^[A-Z0-9]+$/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "É";
  const schoolMark = (size: number) => schoolLogo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={schoolLogo} alt="" width={size} height={size} style={{ width: size, height: size }} className="shrink-0 rounded-xl bg-white object-contain p-1" />
    : <span aria-hidden style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-xl bg-electric text-sm font-bold text-white ring-1 ring-white/20">{initials}</span>;
  const contexts = s.memberships.length + (s.profile?.is_super_admin ? 1 : 0);

  const nav = (
    <nav className="space-y-0.5">
      {items.map((i) => {
        const Icon = ICON[i.href] ?? LayoutDashboard;
        return (
        <Link key={i.href} href={i.href}
          className={"flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition duration-200 hover:bg-white/10 " + (i.soon ? "text-white/45" : "text-white/90")}>
          <span className="flex items-center gap-2.5"><Icon size={17} strokeWidth={1.8} aria-hidden />{i.label}</span>
          {i.soon && <span className="rounded bg-white/10 px-1.5 text-[10px] uppercase tracking-wide">bientôt</span>}
        </Link>
        );
      })}
    </nav>
  );
  const footer = (
    <div className="space-y-2 border-t border-white/10 pt-4 text-sm">
      <Link href="/profil" className="block truncate font-medium text-white hover:underline">{s.profile?.full_name || s.user.email}</Link>
      <p className="text-xs text-white/60">{space === "super" ? "Super Administrateur" : (s.active?.staff_title ?? adapt(ROLE_LABEL[space], ms?.school_type))}</p>
      {contexts > 1 && <Link href="/choisir-espace" className="block text-xs text-sky hover:underline">Changer d&apos;espace</Link>}
      <form action={logout}><button className="flex items-center gap-1.5 text-xs text-white/70 hover:text-white"><LogOut size={14} aria-hidden /> Se déconnecter</button></form>
    </div>
  );

  return (
    <div className="min-h-dvh" style={brand}>
      {isDemo && <DemoBanner />}
      {/* Mobile */}
      <header className="sticky top-0 z-20 bg-navy text-white lg:hidden">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3">
            {ms ? (
              <span className="flex min-w-0 items-center gap-2">{schoolMark(32)}<span className="truncate text-sm font-semibold">{schoolName}</span></span>
            ) : <Logo size={30} light />}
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
        <aside className="hidden w-68 shrink-0 bg-gradient-to-b from-night to-navy flex-col gap-6 p-5 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto">
          {ms ? (
            <div className="flex items-center gap-3">
              {schoolMark(44)}
              <p className="text-sm leading-tight font-semibold">{schoolName}</p>
            </div>
          ) : (
            <>
              <Logo light />
              <p className="-mt-3 text-xs text-white/60">{schoolName}</p>
            </>
          )}
          <div className="flex-1">{nav}</div>
          {footer}
          {ms && <p className="-mt-3 flex items-center gap-1.5 text-[11px] text-white/40">Propulsé par <span className="font-semibold text-white/60">ÉcoleConnect</span></p>}
        </aside>
        <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8"><MotionProvider>{children}</MotionProvider></main>
      </div>
    </div>
  );
}

