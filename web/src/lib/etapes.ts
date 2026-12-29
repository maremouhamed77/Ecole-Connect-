import { adapt } from "./terms";

/** Étape préalable qui manque : pourquoi une liste de choix est vide, où aller et quoi faire. */
export type Etape = { title: string; why: string; steps: string[]; href?: string; cta?: string; note?: string };

const ETAPES = {
  classes: {
    title: "Créez d'abord une classe",
    why: "Cette liste affiche les classes de l'année en cours. Il n'y en a pas encore.",
    steps: [
      "Dans le menu, ouvrez la section « Établissement », puis « Classes ».",
      "Remplissez « Créer une classe ». S'il manque l'année scolaire ou les niveaux, la page les crée avant, en un clic.",
      "Revenez ici : la classe est dans la liste.",
    ],
    href: "/admin/classes", cta: "Créer une classe",
  },
  matieres: {
    title: "Créez d'abord vos matières",
    why: "Cette liste affiche les matières de l'établissement. Il n'y en a pas encore.",
    steps: ["Dans le menu, ouvrez la section « Établissement », puis « Matières ».", "Remplissez « Ajouter une matière ».", "Revenez ici : la matière est dans la liste."],
    href: "/admin/matieres", cta: "Ajouter une matière",
  },
  enseignants: {
    title: "Ajoutez d'abord vos enseignants",
    why: "Cette liste affiche les enseignants actifs. Il n'y en a pas encore.",
    steps: ["Dans le menu, ouvrez la section « Établissement », puis « Enseignants ».", "Cliquez sur « + Ajouter un enseignant ».", "Revenez ici : son nom est dans la liste."],
    href: "/admin/enseignants/nouveau", cta: "Ajouter un enseignant",
    note: "Ce choix est facultatif : vous pouvez aussi le faire plus tard.",
  },
  eleves: {
    title: "Ajoutez d'abord des élèves",
    why: "Cette liste affiche les élèves actifs. Il n'y en a pas encore.",
    steps: ["Dans le menu, ouvrez la section « Établissement », puis « Élèves ».", "Cliquez sur « + Ajouter un élève », ou importez votre liste Excel.", "Revenez ici : les noms sont dans la liste."],
    href: "/admin/eleves/nouveau", cta: "Ajouter un élève",
  },
  parents: {
    title: "Aucun autre parent/tuteur à rattacher",
    why: "Cette liste affiche les parents/tuteurs déjà enregistrés dans l'établissement.",
    steps: ["Remplissez « Ajouter un nouveau parent/tuteur », juste à côté : il est rattaché aussitôt."],
  },
  niveaux: {
    title: "Créez d'abord vos niveaux",
    why: "Une classe appartient à un niveau (6e, Seconde, Licence 1…). Il n'y en a pas encore.",
    steps: ["Ouvrez l'étape 4 de cet assistant et ajoutez vos niveaux.", "Revenez à l'étape 5 : ils sont dans la liste."],
    href: "/admin/configuration?etape=4", cta: "Ouvrir l'étape 4",
  },
} satisfies Record<string, Etape>;

/** À passer à <Field missing> quand la liste est vide ; rien sinon. */
export function etape(kind: keyof typeof ETAPES, list: unknown[] | null | undefined, opts: { schoolType?: string | null; note?: string } = {}): Etape | undefined {
  if (list?.length) return undefined;
  const e: Etape = ETAPES[kind], tr = (x: string) => adapt(x, opts.schoolType);
  return { ...e, title: tr(e.title), why: tr(e.why), steps: e.steps.map(tr), cta: e.cta && tr(e.cta), note: opts.note ?? e.note };
}
