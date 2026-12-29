/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { ArrowRight, Building2, Check, FileCheck2, Fingerprint, KeyRound, Lock, ScrollText, ShieldCheck, X } from "lucide-react";
import { CtaBand, PageHero } from "@/components/site";
import { SectionNav } from "@/components/quick-nav";

export const metadata = { title: "Sécurité et protection des données" };

// Extraits réels du code de la base (dossier supabase/migrations du projet).
const SQL_ELEVES = `-- Qui peut lire une fiche élève ? (règle appliquée par PostgreSQL)
create policy students_read on public.students for select using (
  public.is_school_admin(school_id)          -- l'administration de SON établissement
  or id in (select public.my_taught_student_ids())  -- l'enseignant : ses élèves
  or id in (select public.my_family_student_ids())  -- le parent/tuteur : ses enfants
);`;
const SQL_JOURNAL = `-- Journal : lecture seule pour l'administration de l'établissement.
-- Aucune règle n'autorise la modification ni la suppression.
create policy audit_read on public.audit_logs for select
  using (public.is_school_admin(school_id));

-- Chaque ajout, modification ou suppression déclenche une écriture au journal
create trigger audit after insert or update or delete on public.students
  for each row execute function public.audit_trigger();`;

const ROLES: [string, string[], string[]][] = [
  ["Administration", ["Toutes les données de son établissement", "Le journal d'activité"], ["Les données d'un autre établissement", "La modification de son abonnement"]],
  ["Enseignant", ["Les élèves de ses classes", "Les notes et l'appel de ses cours"], ["Les élèves des autres classes", "Les fiches des parents/tuteurs", "La modification des fiches élèves"]],
  ["Parent/Tuteur", ["Ses enfants uniquement", "Leurs notes, absences et emplois du temps"], ["Les autres élèves, même de la même classe", "Les notes individuelles des camarades", "Le journal d'activité"]],
  ["Élève", ["Son propre dossier", "Son emploi du temps et ses notes"], ["Le dossier d'un autre élève", "La modification de ses notes ou de son inscription"]],
];

const TESTS = [
  "Un visiteur non connecté ne voit aucun élève ni aucun établissement",
  "L'administration d'un établissement ne voit aucun élève d'un autre établissement",
  "Impossible d'ajouter un élève dans un autre établissement",
  "Un enseignant voit seulement les élèves de ses classes",
  "Un parent/tuteur voit exactement ses 2 enfants, et rien d'autre",
  "Un élève ne voit que son propre dossier",
  "Personne ne peut se donner le rôle d'administrateur",
  "Le journal d'activité ne peut pas être effacé",
  "L'équipe ÉcoleConnect ne voit aucune donnée élève sans accès justifié, en lecture seule et tracé",
  "Un établissement suspendu n'accède plus aux données",
];

function Proof({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white p-5 ring-1 ring-slate-200">
      <p className="flex items-center gap-2 text-xs font-bold tracking-wider text-crimson uppercase"><FileCheck2 size={15} aria-hidden /> Preuve · {title}</p>
      <div className="mt-3 text-sm text-slate-700">{children}</div>
    </div>
  );
}
function Code({ children }: { children: string }) {
  return <pre className="mt-2 overflow-x-auto rounded-xl bg-ink p-4 text-[12.5px] leading-relaxed text-sky-100"><code>{children}</code></pre>;
}
function Block({ id, icon: Icon, eyebrow, title, intro, children, alt }: { id: string; icon: React.ElementType; eyebrow: string; title: string; intro: string; children: React.ReactNode; alt?: boolean }) {
  return (
    <section id={id} className={alt ? "bg-slate-50 py-20" : "py-20"}>
      <div className="mx-auto max-w-6xl px-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-electric/10 text-electric"><Icon size={24} aria-hidden /></span>
          <p className="text-sm font-semibold tracking-wider text-electric uppercase">{eyebrow}</p>
        </div>
        <h2 className="mt-4 text-3xl font-bold text-night sm:text-4xl">{title}</h2>
        <p className="mt-3 max-w-3xl text-lg text-slate-600">{intro}</p>
        <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-2">{children}</div>
      </div>
    </section>
  );
}

export default function Security() {
  return (
    <>
      <PageHero eyebrow="Confiance" title={<>Les données de vos élèves <span className="text-gradient">restent les vôtres</span></>}
        subtitle="Comment ÉcoleConnect protège les données des élèves, et comment le vérifier vous-même. Pas de promesse en l'air : le fonctionnement réel, des extraits du code et des tests." />
      <SectionNav links={[{ id: "isolement", label: "Isolement strict" }, { id: "roles", label: "Rôles et permissions" }, { id: "tracabilite", label: "Traçabilité" }, { id: "cadre-legal", label: "Cadre légal" }, { id: "verifier", label: "Vérifier soi-même" }]} />

      <Block id="isolement" icon={Building2} eyebrow="Isolement strict" title="Un établissement ne voit jamais les données d'un autre"
        intro="Toutes les écoles partagent la même plateforme, mais chaque ligne de la base (élève, note, absence…) porte l'identifiant de son établissement. La base de données elle-même refuse de montrer une ligne à quelqu'un qui n'appartient pas à cet établissement, même si l'application avait un bogue.">
        <Proof title="la règle dans la base de données">
          <p>Extrait réel du code de ÉcoleConnect. Ces règles (« Row Level Security » de PostgreSQL) sont vérifiées à chaque lecture, directement par la base.</p>
          <Code>{SQL_ELEVES}</Code>
        </Proof>
        <Proof title="tests automatiques">
          <p>Avant chaque mise en ligne, plus de 80 vérifications se connectent avec de vrais comptes de test (deux établissements, un parent/tuteur, un enseignant, un élève…) et contrôlent ce que chacun peut voir. Extraits :</p>
          <ul className="mt-3 space-y-1.5">{TESTS.slice(0, 3).map((t) => <li key={t} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-turquoise" aria-hidden />{t}</li>)}</ul>
        </Proof>
      </Block>

      <Block alt id="roles" icon={KeyRound} eyebrow="Rôles et permissions" title="Chacun voit ce qui le concerne, rien de plus"
        intro="Les droits sont attribués par rôle et par lien réel : un parent/tuteur est rattaché à ses enfants, un enseignant à ses classes. Personne ne peut changer son propre rôle.">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-4">
          {ROLES.map(([r, yes, no]) => (
            <div key={r} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
              <p className="font-semibold text-night">{r}</p>
              <p className="mt-3 text-xs font-semibold text-emerald-700 uppercase">Voit</p>
              <ul className="mt-1 space-y-1 text-sm">{yes.map((y) => <li key={y} className="flex gap-1.5"><Check size={15} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />{y}</li>)}</ul>
              <p className="mt-3 text-xs font-semibold text-crimson uppercase">Ne voit pas</p>
              <ul className="mt-1 space-y-1 text-sm text-slate-600">{no.map((y) => <li key={y} className="flex gap-1.5"><X size={15} className="mt-0.5 shrink-0 text-crimson" aria-hidden />{y}</li>)}</ul>
            </div>
          ))}
        </div>
        <Proof title="les moyennes de classe sans fuite">
          <p>Un parent/tuteur voit la moyenne, la note la plus basse et la plus haute de la classe pour chaque devoir, calculées par la base. Les notes individuelles des camarades ne quittent jamais le serveur.</p>
        </Proof>
        <Proof title="tests automatiques">
          <ul className="space-y-1.5">{TESTS.slice(3, 7).map((t) => <li key={t} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-turquoise" aria-hidden />{t}</li>)}</ul>
        </Proof>
      </Block>

      <Block id="tracabilite" icon={ScrollText} eyebrow="Traçabilité" title="Chaque action sensible laisse une trace"
        intro="Ajout d'un élève, modification d'une note, suppression d'une absence, ouverture d'un accès support : la base écrit automatiquement qui a fait quoi, et quand. L'administration de l'établissement consulte ce journal dans son espace ; personne ne peut le modifier ni l'effacer.">
        <Proof title="le journal dans la base">
          <Code>{SQL_JOURNAL}</Code>
        </Proof>
        <Proof title="l'écran réel de l'administration">
          <img src="/site/journal.jpg" alt="Journal d'activité de l'espace administration (établissement de démonstration)" className="mt-1 w-full rounded-xl ring-1 ring-slate-200" loading="lazy" />
          <p className="mt-2 text-xs text-slate-500">Capture de la plateforme, établissement de démonstration (données fictives).</p>
          <ul className="mt-3 space-y-1.5">{TESTS.slice(7, 9).map((t) => <li key={t} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-turquoise" aria-hidden />{t}</li>)}</ul>
        </Proof>
      </Block>

      <Block alt id="cadre-legal" icon={ShieldCheck} eyebrow="Cadre légal" title="Conçu pour la loi sénégalaise sur les données personnelles"
        intro="Au Sénégal, la loi n° 2008-12 du 25 janvier 2008 encadre les données à caractère personnel, sous le contrôle de la Commission de Protection des Données Personnelles (CDP). Voici comment ÉcoleConnect en applique les grands principes.">
        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-2">
          {[
            ["Finalité", "Les données servent uniquement à la scolarité : inscription, notes, absences, communication avec les familles. Aucune publicité, aucune revente."],
            ["Minimisation", "Seules les informations utiles à l'école sont demandées. Les champs facultatifs le restent."],
            ["Confidentialité", "Accès limité par rôle (voir plus haut), connexion chiffrée (HTTPS), mots de passe jamais stockés en clair."],
            ["Droits des personnes", "Les familles peuvent demander l'accès, la correction ou la suppression de leurs données auprès de l'établissement, qui dispose des outils pour le faire."],
            ["Hébergement", "Base de données hébergée dans l'Union européenne (Paris), chiffrée au repos par l'hébergeur."],
            ["Formalités", "Chaque établissement reste responsable de son traitement. Nous l'accompagnons pour sa déclaration auprès de la CDP."],
          ].map(([t, d]) => (
            <div key={t} className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
              <p className="flex items-center gap-2 font-semibold text-night"><Lock size={16} className="text-electric" aria-hidden />{t}</p>
              <p className="mt-1.5 text-sm text-slate-600">{d}</p>
            </div>
          ))}
        </div>
        <Proof title="sources officielles">
          <p>Le texte de la loi et les démarches sont disponibles sur le site de la CDP :</p>
          <a href="https://www.cdp.sn" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 font-semibold text-electric hover:underline">cdp.sn <ArrowRight size={15} aria-hidden /></a>
        </Proof>
        <Proof title="ce que nous ne prétendons pas">
          <p>ÉcoleConnect n&apos;affiche aucune certification ni aucun label qu&apos;il n&apos;a pas obtenu. Nous décrivons ici le fonctionnement réel de la plateforme, que vous pouvez vérifier.</p>
        </Proof>
      </Block>

      <section id="verifier" className="py-20">
        <div className="mx-auto max-w-6xl px-5">
          <div className="grid items-center gap-10 rounded-3xl bg-ink p-8 text-white sm:p-12 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold tracking-wider text-crimson uppercase"><Fingerprint size={18} aria-hidden /> Vérifiez par vous-même</p>
              <h2 className="mt-3 text-3xl font-bold">Essayez de voir ce que vous ne devriez pas voir</h2>
              <p className="mt-3 text-white/70">Connectez-vous à la démonstration en tant que parent/tuteur : vous ne verrez que les deux enfants de ce parent/tuteur, jamais les autres élèves de la classe. Faites de même avec le compte enseignant ou élève.</p>
            </div>
            <div className="flex flex-col gap-3">
              <Link href="/demo" className="inline-flex items-center justify-center gap-2 rounded-full bg-crimson px-6 py-3.5 font-semibold transition hover:brightness-110">Ouvrir la démonstration <ArrowRight size={18} aria-hidden /></Link>
              <Link href="/contact?type=securite" className="inline-flex items-center justify-center rounded-full px-6 py-3.5 font-semibold ring-1 ring-white/25 transition hover:bg-white/10">Poser une question sur la sécurité</Link>
            </div>
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
