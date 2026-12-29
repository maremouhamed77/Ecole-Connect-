import { cookies } from "next/headers";
import { AutoCloseDetails } from "./auto-close-details";
import { SPACE_THEME, spaceBadges } from "@/lib/badges";
import {
  BarChart3, BookOpen, CalendarDays, ClipboardCheck, FileText, GraduationCap, HeartHandshake, Home, Inbox, KeyRound,
  LayoutDashboard, LifeBuoy, ListChecks, Megaphone, NotebookPen, Presentation, Receipt, ScrollText, Settings, ShieldCheck, Tags, UserCog,
  Users, Wand2, School, Video, ClipboardList, MessageSquare, Wallet, PartyPopper, HeartPulse, FileBadge, Clock, FolderOpen, Star, BellRing, FlaskConical, type LucideIcon,
} from "lucide-react";
import { getSession, ROLE_LABEL, type Role } from "@/lib/auth";
import { BetaBar } from "./beta-bar";
import { DemoBanner, Logo } from "./ui";
import { MotionProvider } from "./motion";
import { BackButton } from "./back-button";
import { ProfileMenu } from "./profile-menu";
import { NavDropdown } from "./nav-dropdown";
import { NavLink, NavSections, type NavSection } from "./nav-menu";
import { LifeIcon } from "./life-icon";
import { loadSections } from "@/lib/vie-ecole";
import { HomeShortcuts, MobileTabBar, ScrollTop } from "./quick-nav";
import { brandStyle } from "@/lib/brand";
import { adapt, isAdultSchool } from "@/lib/terms";
import { canOpen, STAFF_LABEL, type StaffRole } from "@/lib/staff";
import { THEME_COOKIE, themeOf } from "@/lib/theme";

type Item = { href: string; label: string; group?: string };

// Icônes vectorielles (Lucide) associées aux entrées de menu
const ICON: Record<string, LucideIcon> = {
  "/admin/evaluations": Star, "/eleve/evaluations": Star,
  "/admin/suivi": HeartPulse, "/admin/documents": FileBadge, "/admin/heures": Clock,
  "/admin/dossiers": FolderOpen, "/parent/documents": FolderOpen, "/eleve/documents": FolderOpen,
  "/admin/vie-ecole": PartyPopper, "/enseignant/vie-ecole": PartyPopper, "/parent/vie-ecole": PartyPopper, "/eleve/vie-ecole": PartyPopper,
  "/admin/bulletins": FileText, "/enseignant/bulletins": FileText, "/parent/bulletins": FileText, "/eleve/bulletins": FileText,
  "/admin/messages": MessageSquare, "/enseignant/messages": MessageSquare, "/parent/messages": MessageSquare, "/eleve/messages": MessageSquare,
  "/admin/impayes": BellRing, "/admin/finances": Wallet, "/parent/finances": Wallet, "/eleve/finances": Wallet,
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
  "/super-admin/beta": FlaskConical, "/super-admin/factures": Receipt, "/super-admin/abonnements": Tags, "/super-admin/assistance": LifeBuoy,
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
const STAFF_TABS: Partial<Record<StaffRole, [string, string][]>> = {
  surveillant: [["/admin", "Accueil"], ["/admin/absences", "Absences"], ["/admin/eleves", "Élèves"], ["/admin/emplois-du-temps", "Emploi du t."]],
  comptable: [["/admin", "Accueil"], ["/admin/finances", "Finances"], ["/admin/eleves", "Élèves"], ["/admin/abonnement", "Factures"]],
};
// Une couleur par section du menu, la même dans tous les espaces pour un même sujet
const SECTION_COLOR: Record<string, string> = {
  atraiter: "#FB7B2C", etablissement: "#4C8DFF", viescolaire: "#22C55E", familles: "#F062A6", adistance: "#22D3EE", administration: "#A78BFA",
  mescours: "#4C8DFF", scolarite: "#4C8DFF", ecole: "#F062A6", deleguedeclasse: "#FB7B2C",
};
const NAV: Record<Role | "super", Item[]> = {
  admin: [
    { href: "/admin", label: "Tableau de bord" },
    { group: "À traiter", href: "/admin/suivi", label: "Élèves à suivre" },
    { href: "/admin/impayes", label: "Impayés à relancer" },
    { href: "/admin/dossiers", label: "Dossiers incomplets" },
    { href: "/admin/documents", label: "Documents en un clic" },
    { href: "/admin/heures", label: "Heures des vacataires" },
    { group: "Établissement", href: "/admin/eleves", label: "Élèves" },
    { href: "/admin/enseignants", label: "Enseignants" },
    { href: "/admin/parents", label: "Parents/Tuteurs" },
    { href: "/admin/classes", label: "Classes" },
    { href: "/admin/matieres", label: "Matières" },
    { group: "Vie scolaire", href: "/admin/emplois-du-temps", label: "Emplois du temps" },
    { href: "/admin/notes", label: "Notes" },
    { href: "/admin/bulletins", label: "Bulletins" },
    { href: "/admin/absences", label: "Absences et retards" },
    { href: "/admin/evaluations", label: "Évaluation des professeurs" },
    { href: "/admin/vie-ecole", label: "Vie de l'école" },
    { group: "Familles", href: "/admin/messages", label: "Messages" },
    { href: "/admin/communication", label: "Informations et agenda" },
    { href: "/admin/finances", label: "Finances" },
    { group: "À distance", href: "/admin/cours-en-ligne", label: "Cours en ligne" },
    { href: "/admin/travail-a-distance", label: "Travail à distance" },
    { group: "Administration", href: "/admin/configuration", label: "Assistant de configuration" },
    { href: "/admin/acces", label: "Accès élèves et parents/tuteurs" },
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
    { group: "École", href: "/eleve/messages", label: "Messages" },
    { href: "/eleve/informations", label: "Informations et agenda" },
  ],
  super: [
    { href: "/super-admin", label: "Tableau de bord" },
    { href: "/super-admin/demandes", label: "Demandes commerciales" },
    { href: "/super-admin/etablissements", label: "Établissements et essais" },
    { href: "/super-admin/beta", label: "Version bêta" },
    { href: "/super-admin/factures", label: "Factures" },
    { href: "/super-admin/abonnements", label: "Tarifs et formules" },
    { href: "/super-admin/assistance", label: "Assistance" },
    { href: "/super-admin/acces-support", label: "Accès support" },
    { href: "/super-admin/journal", label: "Journal technique" },
    { href: "/presentation", label: "Présentation commerciale" },
  ],
};

/** Menu réduit à ce que ce membre de l'équipe peut ouvrir. Une entrée masquée transmet son titre de groupe à la suivante. */
function itemsFor(all: Item[], staff: StaffRole): Item[] {
  const kept: Item[] = [];
  let group: string | undefined;
  for (const i of all) {
    group = i.group ?? group;
    if (!canOpen(i.href, staff)) continue;
    kept.push({ ...i, group });
    group = undefined;
  }
  return kept;
}

export async function Shell({ space, children }: { space: Role | "super"; children: React.ReactNode }) {
  const s = (await getSession())!;
  let items0 = NAV[space];
  const staff = space === "admin" ? (s.active ?? s.memberships.find((m) => m.role === "admin"))?.staff_role ?? null : null;
  if (staff) items0 = itemsFor(items0, staff);
  if (space === "student") {
    // Les délégués de classe ont en plus le cahier de la classe
    const { data: dl } = await s.supabase.rpc("my_delegate_class_ids");
    if ((dl as unknown[] | null)?.length) items0 = [items0[0], { group: "Délégué de classe", href: "/eleve/delegue", label: "Cahier de la classe" }, ...items0.slice(1)];
  }
  // Dans le supérieur, l'étudiant gère lui-même son dossier et ses frais
  if (space === "student" && isAdultSchool(s.active?.school_type)) items0 = [...items0, { href: "/eleve/documents", label: "Documents à fournir" }, { href: "/eleve/finances", label: "Frais de scolarité" }];
  const schoolName = space === "super" ? "Plateforme ÉcoleConnect" : s.active?.school_name ?? s.memberships.find((m) => m.role === space)?.school_name;
  const isDemo = space === "super" ? s.user.email?.endsWith("@demo.ecoleconnect.test") : (s.active?.school_code ?? s.memberships[0]?.school_code ?? "").startsWith("DEMO");
  const ms = space === "super" ? null : (s.active ?? s.memberships.find((m) => m.role === space) ?? null);
  if (space === "admin" && isAdultSchool(ms?.school_type)) items0 = items0.filter((i) => i.href !== "/admin/parents"); // pas de parents/tuteurs après le bac
  const beta = ms ? !!(await s.supabase.from("schools").select("beta").eq("id", ms.school_id).maybeSingle()).data?.beta : false;
  // « Vie de l'école » : la liste déroulante contient les rubriques de cet établissement, et d'aucun autre
  const life = ms ? await loadSections(s.supabase, ms.school_id) : [];
  if (space !== "admin" && !life.length) items0 = items0.filter((i) => !i.href.endsWith("/vie-ecole"));
  // Pièces du dossier : l'entrée n'apparaît que si l'école en demande (la base ne répond qu'au responsable)
  const docs = ms && (space === "parent" || space === "student") ? (((await s.supabase.rpc("my_documents").eq("school_id", ms.school_id)).data ?? []) as { status: string }[]) : [];
  if (!docs.length) items0 = items0.filter((i) => !i.href.endsWith("/documents") || space === "admin");
  // Évaluation des professeurs : l'entrée n'existe chez l'élève que pendant la période activée, en première place
  const toRate = ms && space === "student" ? (((await s.supabase.rpc("my_teacher_survey").eq("school_id", ms.school_id)).data ?? []) as { done: boolean }[]) : [];
  if (toRate.length) items0 = [items0[0], { href: "/eleve/evaluations", label: "Évaluer mes professeurs" }, ...items0.slice(1)];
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
  const badges: Record<string, number> = { ...await spaceBadges(s, space, ms?.school_id ?? null), "/parent/documents": missingDocs, "/eleve/documents": missingDocs, "/eleve/evaluations": toRate.filter((r) => !r.done).length };
  const shortcuts = items.slice(1).map((i) => {
    const I = ICON[i.href] ?? LayoutDashboard;
    return { href: i.href, label: i.label, icon: <I size={24} strokeWidth={1.9} aria-hidden />, badge: badges[i.href] };
  });
  const mainTabs = (staff && STAFF_TABS[staff]) ?? TABS[space];
  const tabs = mainTabs.map(([href, label]) => {
    const I = ICON[href] ?? LayoutDashboard;
    return { href, label: adapt(label, ms?.school_type), icon: <I size={18} strokeWidth={1.9} aria-hidden />, badge: badges[href] };
  });
  // Administration : l'accueil ne montre que les 5 dernières fonctionnalités utilisées (d'abord les plus courantes, celles des onglets)
  const recentCookie = `ec_recents_${space}_${s.user.id}`;
  const recent = space === "admin" ? { cookie: recentCookie, hrefs: ((await cookies()).get(recentCookie)?.value ?? "").split(",").filter(Boolean) } : undefined;
  const rank = (href: string) => { const n = mainTabs.findIndex(([h]) => h === href); return n < 0 ? mainTabs.length : n; };
  const homeItems = recent ? [...shortcuts].sort((a, b) => rank(a.href) - rank(b.href)) : shortcuts;
  const contexts = s.memberships.length + (s.profile?.is_super_admin ? 1 : 0);

  const entry = (i: Item) => {
    const Icon = ICON[i.href] ?? LayoutDashboard;
    const icon = <Icon size={16} strokeWidth={1.8} aria-hidden />;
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
  const slug = (t: string) => t.normalize("NFD").replace(/[^A-Za-z]/g, "").toLowerCase();
  const sections: NavSection[] = groups.map((g) => ({
    key: slug(g.title), title: g.title, color: SECTION_COLOR[slug(g.title)] ?? theme.from,
    badge: g.items.reduce((n, i) => n + (badges[i.href] ?? 0), 0),
    links: g.items.map((i) => ({ href: i.href, label: i.label })), content: g.items.map(entry),
  }));
  const menuCookie = `ec_menu_${space}_${s.user.id}`;
  const menuChoice = (await cookies()).get(menuCookie)?.value;
  // Première visite : tout est réduit pour l'administration (menu long), tout est ouvert dans les autres espaces
  const initialOpen = menuChoice !== undefined ? menuChoice.split(",") : space === "admin" ? [] : sections.map((x) => x.key);
  const nav = <NavSections top={top.length ? <div className="space-y-0.5">{top.map(entry)}</div> : null} sections={sections} initialOpen={initialOpen} cookie={menuCookie} />;
  // Qui est connecté : dans le bouton de profil en haut à droite, jamais dans le menu
  const myIds = ((ids ?? []) as { login_no: string; label: string; role: string; school_id: string | null }[]).filter((i) => i.role === space && i.school_id === (ms?.school_id ?? null));
  const profile = {
    name: s.profile?.full_name || s.user.email || "Mon compte",
    role: space === "super" ? "Super Administrateur" : (s.active?.staff_title ?? (staff ? STAFF_LABEL[staff] : adapt(ROLE_LABEL[space], ms?.school_type))),
    email: s.user.email?.endsWith(".invalid") ? undefined : s.user.email,
    ids: myIds.map((i) => ({ no: i.login_no, label: i.label })),
    switchable: contexts > 1,
    theme: themeOf((await cookies()).get(THEME_COOKIE)?.value),
  };

  return (
    <div className="min-h-dvh bg-page" style={{ ...brand, ["--space-from" as string]: theme.from, ["--space-to" as string]: theme.to }}>
      <div aria-hidden className="h-1 w-full" style={{ background: `linear-gradient(90deg, ${theme.from}, ${theme.to})` }} />
      {isDemo && <DemoBanner />}
      {beta && ms && <BetaBar school={ms.school_id} />}
      {/* Mobile */}
      <header className="sticky top-0 z-20 border-b border-line bg-panel text-navy lg:hidden dark:text-white dark:bg-[#05070F]">
        <AutoCloseDetails className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-3 pr-[4.25rem] pl-4">
            {ms ? (
              <span className="flex min-w-0 items-center gap-2">{schoolMark(32)}<span className="truncate text-sm font-semibold">{schoolName}</span></span>
            ) : <Logo size={30} light />}
            <span className="flex shrink-0 items-center gap-2">
              <span className="hidden rounded-full px-2.5 py-1 text-[11px] font-bold sm:inline bg-[color-mix(in_oklab,var(--space-from),white_88%)] text-[color-mix(in_oklab,var(--space-from),black_35%)] dark:bg-linear-90 dark:from-(--space-from) dark:to-(--space-to) dark:text-white">{adapt(theme.label, ms?.school_type).replace("Espace ", "")}</span>
              <span className="rounded-md bg-sky-100 px-3 py-1.5 text-sm font-medium text-navy-600 dark:bg-white/10 dark:text-white">Menu</span>
            </span>
          </summary>
          <div className="space-y-4 px-4 pb-4">
            <p className="text-xs text-fg-soft">{schoolName}</p>
            {nav}
          </div>
        </AutoCloseDetails>
        <div className="absolute top-2.5 right-4"><ProfileMenu {...profile} compact /></div>
        {studentNo && <p className="border-t border-line bg-page px-4 py-1 text-xs text-fg-soft">Identifiant <strong className="text-fg tabular-nums">{studentNo}</strong></p>}
      </header>
      <div className="lg:flex">
        <aside className="hidden w-64 shrink-0 border-r border-line bg-panel flex-col dark:bg-gradient-to-b dark:from-[#05070F] dark:via-night dark:to-navy gap-4 p-4 text-navy dark:text-white lg:sticky lg:top-0 lg:flex lg:h-dvh">
          {ms ? (
            <div className="flex items-center gap-3">
              {schoolMark(44)}
              <p className="text-sm leading-tight font-semibold">{schoolName}</p>
            </div>
          ) : (
            <>
              <Logo light />
              <p className="-mt-3 text-xs text-fg-soft">{schoolName}</p>
            </>
          )}
          <span className="inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-xs font-bold bg-[color-mix(in_oklab,var(--space-from),white_88%)] text-[color-mix(in_oklab,var(--space-from),black_35%)] dark:bg-linear-90 dark:from-(--space-from) dark:to-(--space-to) dark:text-white">{adapt(theme.label, ms?.school_type)}</span>
          <div data-menu className="-mr-3 min-h-0 flex-1 overflow-y-auto pr-3 [scrollbar-color:rgba(100,130,170,.4)_transparent] [scrollbar-width:thin]">{nav}</div>
          {ms && <p className="flex items-center gap-1.5 text-[11px] text-fg-soft">Propulsé par <span className="font-semibold">ÉcoleConnect</span></p>}
        </aside>
        <main className="app min-h-dvh min-w-0 flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8">
          {/* Ordinateur : barre collante, retour à gauche et profil à droite. Téléphone : seul le retour flotte, le profil est dans l'en-tête. */}
          <div className={"pointer-events-none sticky z-20 mb-4 w-fit empty:hidden lg:pointer-events-auto lg:top-0 lg:-mx-8 lg:-mt-8 lg:mb-5 lg:flex lg:w-auto lg:items-center lg:border-b lg:border-line lg:bg-page/90 lg:px-8 lg:py-2.5 lg:backdrop-blur " + (studentNo ? "top-[94px]" : "top-[68px]")}>
            <BackButton home={items0[0].href} className="pointer-events-auto bg-white px-4 py-2 text-navy shadow-lg shadow-navy/10 ring-1 ring-slate-200 hover:bg-sky-50 dark:shadow-black/30 dark:hover:brightness-125" />
            <div className="ml-auto hidden lg:block"><ProfileMenu {...profile} /></div>
          </div>
          <HomeShortcuts home={items0[0].href} items={homeItems} theme={theme} recent={recent} />
          <MotionProvider>{children}</MotionProvider></main>
      </div>
      <MobileTabBar items={tabs} accent={theme.from} />
      <ScrollTop className="bottom-20 lg:bottom-6" />
    </div>
  );
}

