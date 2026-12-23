import { cookies } from "next/headers";
import Link from "next/link";
import { AutoCloseDetails } from "./auto-close-details";
import { SPACE_THEME, spaceBadges } from "@/lib/badges";
import {
  BarChart3, BookOpen, CalendarDays, ClipboardCheck, FileText, GraduationCap, HeartHandshake, Home, Inbox, KeyRound,
  LayoutDashboard, LifeBuoy, ListChecks, Megaphone, NotebookPen, Presentation, Receipt, ScrollText, Settings, ShieldCheck, Tags, UserCog,
  Users, Wand2, School, Video, ClipboardList, MessageSquare, Wallet, PartyPopper, HeartPulse, FileBadge, Clock, FolderOpen, type LucideIcon,
} from "lucide-react";
import { getSession, ROLE_LABEL, type Role } from "@/lib/auth";
import { DemoBanner, Logo } from "./ui";
import { MotionProvider } from "./motion";
import { BackButton } from "./back-button";
import { LogoutButton } from "./logout-button";
import { NavDropdown } from "./nav-dropdown";
import { NavLink, NavSections, type NavSection } from "./nav-menu";
import { LifeIcon } from "./life-icon";
import { loadSections } from "@/lib/vie-ecole";
import { HomeShortcuts, MobileTabBar, ScrollTop } from "./quick-nav";
import { brandStyle } from "@/lib/brand";
import { adapt, isAdultSchool } from "@/lib/terms";

type Item = { href: string; label: string; group?: string };

// Icônes vectorielles (Lucide) associées aux entrées de menu
const ICON: Record<string, LucideIcon> = {
  "/admin/suivi": HeartPulse, "/admin/documents": FileBadge, "/admin/heures": Clock,
  "/admin/dossiers": FolderOpen, "/parent/documents": FolderOpen, "/eleve/documents": FolderOpen,
  "/admin/vie-ecole": PartyPopper, "/enseignant/vie-ecole": PartyPopper, "/parent/vie-ecole": PartyPopper, "/eleve/vie-ecole": PartyPopper,
  "/admin/bulletins": FileText, "/enseignant/bulletins": FileText, "/parent/bulletins": FileText, "/eleve/bulletins": FileText,
  "/admin/messages": MessageSquare, "/enseignant/messages": MessageSquare, "/parent/messages": MessageSquare, "/eleve/messages": MessageSquare,
  "/admin/finances": Wallet, "/parent/finances": Wallet, "/eleve/finances": Wallet,
  "/admin": LayoutDashboard, "/admin/eleves": GraduationCap, "/admin/enseignants": Users, "/admin/parents": HeartHandshake,
  "/admin/classes": School, "/admin/matieres": BookOpen,
  "/admin/configuration": Wand2, "/admin/acces": KeyRound, "/admin/utilisateurs": UserCog, "/admin/parametres": Settings,
  "/admin/journal": ScrollText, "/admin/emplois-du-temps": CalendarDays, "/admin/notes": NotebookPen, "/admin/absences": ClipboardCheck, "/admin/communication": Megaphone,
  "/enseignant/emploi-du-temps": CalendarDays, "/enseignant/appel": ClipboardCheck, "/enseignant/notes": NotebookPen,
  "/parent/notes": NotebookPen, "/parent/emploi-du-temps": CalendarDays, "/parent/vie-scolaire": ClipboardCheck, "/parent/informations": Megaphone,
  "/eleve/notes": NotebookPen, "/eleve/delegue": ListChecks, "/eleve/emploi-du-temps": CalendarDays, "/eleve/vie-scolaire": ClipboardCheck, "/eleve/informations": Megaphone, "/admin/cours-en-ligne": Video, "/admin/travail-a-distance": ClipboardList,
  "/enseignant/cours-en-ligne": Video, "/enseignant/travail-a-distance": ClipboardList, "/eleve/cours-en-ligne": Video,
  "/eleve/travail-a-distance": ClipboardList, "/parent/cours-en-ligne": Video, "/parent/travail-a-distance": ClipboardList, "/admin/abonnement": Receipt, "/admin/assistance": LifeBuoy,
  "/enseignant": LayoutDashboard,
  "/parent": Home,
  "/eleve": Home,
  "/super-admin": BarChart3, "/super-admin/demandes": Inbox, "/super-admin/etablissements": School,
  "/super-admin/factures": Receipt, "/super-admin/abonnements": Tags, "/super-admin/assistance": LifeBuoy,
  "/super-admin/acces-support": ShieldCheck, "/super-admin/journal": ListChecks, "/presentation": Presentation,
};
// Barre d'onglets mobile : les 5 pages les plus utilisées par profil (libellés courts).
const TABS: Record<Role | "super", [string, string][]> = {
  admin: [["/admin", "Accueil"], ["/admin/eleves", "Élèves"], ["/admin/absences", "Absences"], ["/admin/notes", "Notes"], ["/admin/communication", "Infos"]],
  teacher: [["/enseignant", "Accueil"], ["/enseignant/emploi-du-temps", "Emploi du t."], ["/enseignant/appel", "Appel"], ["/enseignant/notes", "Notes"], ["/enseignant/cours-en-ligne", "En ligne"]],
  parent: [["/parent", "Accueil"], ["/parent/notes", "Notes"], ["/parent/emploi-du-temps", "Emploi du t."], ["/parent/vie-scolaire", "Absences"], ["/parent/informations", "Infos"]],
  student: [["/eleve", "Accueil"], ["/eleve/notes", "Notes"], ["/eleve/emploi-du-temps", "Emploi du t."], ["/eleve/travail-a-distance", "Devoirs"], ["/eleve/informations", "Infos"]],
  super: [["/super-admin", "Accueil"], ["/super-admin/demandes", "Demandes"], ["/super-admin/etablissements", "Écoles"], ["/super-admin/factures", "Factures"], ["/super-admin/assistance", "Assistance"]],
};
const NAV: Record<Role | "super", Item[]> = {
  admin: [
    { href: "/admin", label: "Tableau de bord" },
    { group: "À traiter", href: "/admin/suivi", label: "Élèves à suivre" },
    { href: "/admin/dossiers", label: "Dossiers incomplets" },
    { href: "/admin/documents", label: "Documents en un clic" },
    { href: "/admin/heures", label: "Heures des vacataires" },
    { group: "Établissement", href: "/admin/eleves", label: "Élèves" },
    { href: "/admin/enseignants", label: "Enseignants" },
    { href: "/admin/parents", label: "Parents" },
    { href: "/admin/classes", label: "Classes" },
    { href: "/admin/matieres", label: "Matières" },
    { group: "Vie scolaire", href: "/admin/emplois-du-temps", label: "Emplois du temps" },
    { href: "/admin/notes", label: "Notes" },
    { href: "/admin/bulletins", label: "Bulletins" },
    { href: "/admin/absences", label: "Absences et retards" },
    { href: "/admin/vie-ecole", label: "Vie de l'école" },
    { group: "Familles", href: "/admin/messages", label: "Messages" },
    { href: "/admin/communication", label: "Informations et agenda" },
    { href: "/admin/finances", label: "Finances" },
    { group: "À distance", href: "/admin/cours-en-ligne", label: "Cours en ligne" },
    { href: "/admin/travail-a-distance", label: "Travail à distance" },
    { group: "Administration", href: "/admin/configuration", label: "Assistant de configuration" },
    { href: "/admin/acces", label: "Accès élèves et parents" },
    { href: "/admin/utilisateurs", label: "Équipe administrative" },
    { href: "/admin/parametres", label: "Paramètres" },
    { href: "/admin/journal", label: "Journal d'activité" },
    { href: "/admin/abonnement", label: "Abonnement et factures" },
    { href: "/admin/assistance", label: "Assistance ÉcoleConnect" },
  ],
  teacher: [
    { href: "/enseignant", label: "Tableau de bord" },
    { group: "Mes cours", href: "/enseignant/emploi-du-temps", label: "Emploi du temps" },
    { href: "/enseignant/appel", label: "Faire l'appel" },
    { href: "/enseignant/notes", label: "Notes" },
    { href: "/enseignant/bulletins", label: "Bulletins" },
    { href: "/enseignant/messages", label: "Messages" },
    { href: "/enseignant/vie-ecole", label: "Vie de l'école" },
    { group: "À distance", href: "/enseignant/cours-en-ligne", label: "Cours en ligne" },
    { href: "/enseignant/travail-a-distance", label: "Travail à distance" },
  ],
  parent: [
    { href: "/parent", label: "Accueil" },
    { href: "/parent/vie-ecole", label: "Vie de l'école" },
    { group: "Scolarité", href: "/parent/notes", label: "Notes" },
    { href: "/parent/bulletins", label: "Bulletins" },
    { href: "/parent/emploi-du-temps", label: "Emploi du temps" },
    { href: "/parent/travail-a-distance", label: "Travail à faire" },
    { href: "/parent/cours-en-ligne", label: "Cours en ligne" },
    { group: "Vie scolaire", href: "/parent/vie-scolaire", label: "Absences et retards" },
    { group: "École", href: "/parent/messages", label: "Messages" },
    { href: "/parent/informations", label: "Informations et agenda" },
    { href: "/parent/documents", label: "Documents à fournir" },
    { href: "/parent/finances", label: "Frais de scolarité" },
  ],
  student: [
    { href: "/eleve", label: "Accueil" },
    { href: "/eleve/vie-ecole", label: "Vie de l'école" },
    { group: "Scolarité", href: "/eleve/notes", label: "Mes notes" },
    { href: "/eleve/bulletins", label: "Mes bulletins" },
    { href: "/eleve/emploi-du-temps", label: "Emploi du temps" },
    { href: "/eleve/travail-a-distance", label: "Travail à faire" },
    { href: "/eleve/cours-en-ligne", label: "Cours en ligne" },
    { group: "Vie scolaire", href: "/eleve/vie-scolaire", label: "Absences et retards" },
    { href: "/eleve/informations", label: "Informations et agenda" },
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
    { href: "/presentation", label: "Présentation commerciale" },
  ],
};

export async function Shell({ space, children }: { space: Role | "super"; children: React.ReactNode }) {
  const s = (await getSession())!;
  let items0 = NAV[space];
  if (space === "student") {
    // Les délégués de classe ont en plus le cahier de la classe
    const { data: dl } = await s.supabase.rpc("my_delegate_class_ids");
    if ((dl as unknown[] | null)?.length) items0 = [items0[0], { group: "Délégué de classe", href: "/eleve/delegue", label: "Cahier de la classe" }, ...items0.slice(1)];
  }
  // Dans le supérieur, l'étudiant gère lui-même ses échanges et ses frais
  if (space === "student" && isAdultSchool(s.active?.school_type)) items0 = [...items0, { group: "École", href: "/eleve/messages", label: "Messages" }, { href: "/eleve/documents", label: "Documents à fournir" }, { href: "/eleve/finances", label: "Frais de scolarité" }];
  const schoolName = space === "super" ? "Plateforme ÉcoleConnect" : s.active?.school_name ?? s.memberships.find((m) => m.role === space)?.school_name;
  const isDemo = space === "super" ? s.user.email?.endsWith("@demo.ecoleconnect.test") : (s.active?.school_code ?? s.memberships[0]?.school_code ?? "").startsWith("DEMO");
  const ms = space === "super" ? null : (s.active ?? s.memberships.find((m) => m.role === space) ?? null);
  if (space === "admin" && isAdultSchool(ms?.school_type)) items0 = items0.filter((i) => i.href !== "/admin/parents"); // pas de parents après le bac
  // « Vie de l'école » : la liste déroulante contient les rubriques de cet établissement, et d'aucun autre
  const life = ms ? await loadSections(s.supabase, ms.school_id) : [];
  if (space !== "admin" && !life.length) items0 = items0.filter((i) => !i.href.endsWith("/vie-ecole"));
  // Pièces du dossier : l'entrée n'apparaît que si l'école en demande (la base ne répond qu'au responsable)
  const docs = ms && (space === "parent" || space === "student") ? (((await s.supabase.rpc("my_documents").eq("school_id", ms.school_id)).data ?? []) as { status: string }[]) : [];
  if (!docs.length) items0 = items0.filter((i) => !i.href.endsWith("/documents") || space === "admin");
  // L'identifiant reste affiché sur toutes les pages (un parent en a un par enfant : ils sont dans son profil)
  const { data: ids } = await s.supabase.rpc("my_login_ids");
  const loginNo = space === "parent" ? undefined : ((ids ?? []) as { login_no: string; role: string; school_id: string | null }[])
    .find((i) => i.role === space && i.school_id === (ms?.school_id ?? null))?.login_no;
  const studentNo = space === "student" ? loginNo : undefined;
  const items = items0.map((i) => ({ ...i, label: adapt(i.label, ms?.school_type), group: i.group && adapt(i.group, ms?.school_type) }));
  const brand = ms ? brandStyle(ms.brand_primary, ms.brand_secondary) : undefined;
  const schoolLogo = ms?.logo_version ? `/logo/${ms.school_id}?v=${ms.logo_version}` : null;
  const initials = (schoolName ?? "").replace(/[^A-Za-zÀ-ÿ0-9 -]/g, "").split(/[\s-]+/).filter((w) => w.length > 2 || /^[A-Z0-9]+$/.test(w)).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "É";
  const schoolMark = (size: number) => schoolLogo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={schoolLogo} alt="" width={size} height={size} style={{ width: size, height: size }} className="shrink-0 rounded-xl bg-white object-contain p-1" />
    : <span aria-hidden style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-xl bg-electric text-sm font-bold text-white ring-1 ring-white/20">{initials}</span>;
  const theme = SPACE_THEME[space === "student" && isAdultSchool(ms?.school_type) ? "adult" : space];
  const missingDocs = docs.filter((d) => d.status === "manquant").length;
  const badges: Record<string, number> = { ...await spaceBadges(s, space, ms?.school_id ?? null), "/parent/documents": missingDocs, "/eleve/documents": missingDocs };
  const shortcuts = items.slice(1).map((i) => {
    const I = ICON[i.href] ?? LayoutDashboard;
    return { href: i.href, label: i.label, icon: <I size={24} strokeWidth={1.9} aria-hidden />, badge: badges[i.href] };
  });
  const tabs = TABS[space].map(([href, label]) => {
    const I = ICON[href] ?? LayoutDashboard;
    return { href, label: adapt(label, ms?.school_type), icon: <I size={18} strokeWidth={1.9} aria-hidden />, badge: badges[href] };
  });
  // Administration : l'accueil ne montre que les 5 dernières fonctionnalités utilisées (d'abord les plus courantes, celles des onglets)
  const recentCookie = `ec_recents_${space}_${s.user.id}`;
  const recent = space === "admin" ? { cookie: recentCookie, hrefs: ((await cookies()).get(recentCookie)?.value ?? "").split(",").filter(Boolean) } : undefined;
  const rank = (href: string) => { const n = TABS[space].findIndex(([h]) => h === href); return n < 0 ? TABS[space].length : n; };
  const homeItems = recent ? [...shortcuts].sort((a, b) => rank(a.href) - rank(b.href)) : shortcuts;
  const contexts = s.memberships.length + (s.profile?.is_super_admin ? 1 : 0);

  const entry = (i: Item) => {
    const Icon = ICON[i.href] ?? LayoutDashboard;
    const icon = <Icon size={17} strokeWidth={1.8} aria-hidden />;
    return i.href.endsWith("/vie-ecole") ? (
      <NavDropdown key={i.href} href={i.href} label={i.label} icon={icon} badge={badges[i.href]} all={space === "admin" ? "Tout voir et gérer" : "Tout voir"}
        links={life.map((l) => ({ href: `${i.href}/${l.slug}`, label: adapt(l.title, ms?.school_type), icon: <LifeIcon name={l.icon} size={15} /> }))} />
    ) : <NavLink key={i.href} href={i.href} label={i.label} icon={icon} badge={badges[i.href]} exact={i.href === items0[0].href} />;
  };
  // Une entrée avec `group` ouvre une section repliable ; les suivantes s'y rangent jusqu'à la prochaine
  const top: Item[] = [], groups: { title: string; items: Item[] }[] = [];
  for (const i of items) {
    if (i.group) groups.push({ title: i.group, items: [i] });
    else (groups.at(-1)?.items ?? top).push(i);
  }
  const sections: NavSection[] = groups.map((g) => ({
    key: g.title.normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase(), title: g.title,
    badge: g.items.reduce((n, i) => n + (badges[i.href] ?? 0), 0),
    links: g.items.map((i) => ({ href: i.href, label: i.label })), content: g.items.map(entry),
  }));
  const menuCookie = `ec_menu_${space}_${s.user.id}`;
  const menuChoice = (await cookies()).get(menuCookie)?.value;
  // Première visite : tout est réduit pour l'administration (menu long), tout est ouvert dans les autres espaces
  const initialOpen = menuChoice !== undefined ? menuChoice.split(",") : space === "admin" ? [] : sections.map((x) => x.key);
  const nav = <NavSections top={top.length ? <div className="space-y-0.5">{top.map(entry)}</div> : null} sections={sections} initialOpen={initialOpen} cookie={menuCookie} />;
  const footer = (
    <div className="space-y-2 border-t border-white/10 pt-4 text-sm">
      <Link href="/profil" className="block truncate font-medium text-white hover:underline">{s.profile?.full_name || s.user.email}</Link>
      <p className="text-xs text-white/60">{space === "super" ? "Super Administrateur" : (s.active?.staff_title ?? adapt(ROLE_LABEL[space], ms?.school_type))}</p>
      {!studentNo && loginNo && <p className="text-xs text-white/60">Identifiant <strong className="whitespace-nowrap text-white tabular-nums">{loginNo}</strong></p>}
      {contexts > 1 && <Link href="/choisir-espace" className="block text-xs text-sky hover:underline">Changer d&apos;espace</Link>}
      <LogoutButton className="w-full rounded-xl bg-[#E11D2E]/20 px-3 py-2.5 text-sm font-semibold text-white ring-1 ring-[#E11D2E]/60 transition hover:bg-[#E11D2E]" />
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#070E24]" style={{ ...brand, ["--space-from" as string]: theme.from, ["--space-to" as string]: theme.to }}>
      <div aria-hidden className="h-1 w-full" style={{ background: `linear-gradient(90deg, ${theme.from}, ${theme.to})` }} />
      {isDemo && <DemoBanner />}
      {/* Mobile */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-[#05070F] text-white lg:hidden">
        <AutoCloseDetails className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-3 pr-[9rem] pl-4">
            {ms ? (
              <span className="flex min-w-0 items-center gap-2">{schoolMark(32)}<span className="truncate text-sm font-semibold">{schoolName}</span></span>
            ) : <Logo size={30} light />}
            <span className="flex shrink-0 items-center gap-2">
              <span className="hidden rounded-full px-2.5 py-1 text-[11px] font-bold text-white sm:inline" style={{ background: `linear-gradient(90deg, ${theme.from}, ${theme.to})` }}>{adapt(theme.label, ms?.school_type).replace("Espace ", "")}</span>
              <span className="rounded-md bg-white/10 px-3 py-1.5 text-sm">Menu</span>
            </span>
          </summary>
          <div className="space-y-4 px-4 pb-4">
            <p className="text-xs text-white/60">{schoolName}</p>
            {nav}
            {footer}
          </div>
        </AutoCloseDetails>
        {/* Hors du menu : toujours visible, un seul geste */}
        <LogoutButton label="Déconnexion" formClassName="absolute top-3 right-4" className="h-8 w-[7.5rem] rounded-md bg-[#E11D2E] text-[13px] font-semibold text-white" />
        {studentNo && <p className="border-t border-white/10 bg-white/5 px-4 py-1 text-xs text-white/75">Identifiant <strong className="text-white tabular-nums">{studentNo}</strong></p>}
      </header>
      <div className="lg:flex">
        <aside className="hidden w-68 shrink-0 border-r border-white/10 bg-gradient-to-b from-[#05070F] via-night to-navy flex-col gap-6 p-5 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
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
          <span className="inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: `linear-gradient(90deg, ${theme.from}, ${theme.to})` }}>{adapt(theme.label, ms?.school_type)}</span>
          {studentNo && <p className="-mt-2 rounded-xl bg-white/10 px-3 py-2 text-xs text-white/70">Identifiant<strong className="block text-sm break-all text-white tabular-nums">{studentNo}</strong></p>}
          <div data-menu className="-mr-3 min-h-0 flex-1 overflow-y-auto pr-3 [scrollbar-color:rgba(255,255,255,.2)_transparent] [scrollbar-width:thin]">{nav}</div>
          {footer}
          {ms && <p className="-mt-3 flex items-center gap-1.5 text-[11px] text-white/40">Propulsé par <span className="font-semibold text-white/60">ÉcoleConnect</span></p>}
        </aside>
        <main className="app-dark min-h-dvh min-w-0 flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8">
          <div className={"pointer-events-none sticky z-10 mb-4 w-fit empty:hidden lg:top-4 " + (studentNo ? "top-[94px]" : "top-[68px]")}>
            <BackButton home={items0[0].href} className="pointer-events-auto bg-white px-4 py-2 text-navy shadow-lg shadow-black/30 ring-1 ring-slate-200 hover:brightness-125" />
          </div>
          <HomeShortcuts home={items0[0].href} items={homeItems} theme={theme} recent={recent} />
          <MotionProvider>{children}</MotionProvider></main>
      </div>
      <MobileTabBar items={tabs} accent={theme.from} />
      <ScrollTop className="bottom-20 lg:bottom-6" />
    </div>
  );
}

