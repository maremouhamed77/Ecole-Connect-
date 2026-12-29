import { cookies } from "next/headers";
import { ThemeChoice } from "@/components/theme";
import { THEME_COOKIE, themeOf } from "@/lib/theme";
import { InstallButton } from "@/components/install-app";
import { CivilityField } from "@/components/civility-field";
import { redirect } from "next/navigation";
import { updatePassword } from "@/app/actions/auth";
import { updateProfile } from "@/app/actions/profile";
import { Field, Form, Submit } from "@/components/form";
import { Shell } from "@/components/shell";
import { PageHeader } from "@/components/ui";
import { getSession, ROLE_LABEL } from "@/lib/auth";

export const metadata = { title: "Mon profil" };

export default async function Profil() {
  const s = await getSession();
  if (!s) redirect("/");
  const space = s.active?.role ?? (s.profile?.is_super_admin ? "super" : null);
  if (!space) redirect("/espace");
  const { data } = await s.supabase.rpc("my_login_ids");
  const ids = (data ?? []) as { login_no: string; label: string; role: string }[];
  return (
    <Shell space={space}>
      <PageHeader title="Mon profil" subtitle={s.memberships.map((m) => `${m.staff_title ?? ROLE_LABEL[m.role]} · ${m.school_name}`).join(" — ")} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold text-navy">Informations</h2>
          <dl className="mb-4 space-y-1 text-sm">
            <div><dt className="inline text-slate-500">E-mail de contact : </dt><dd className="inline">{s.user.email?.endsWith(".invalid") ? "—" : s.user.email}</dd></div>
            {ids.map((i) => <div key={i.login_no}><dt className="inline text-slate-500">Identifiant{ids.length > 1 && ` (${i.label})`} : </dt><dd className="inline font-semibold tabular-nums">{i.login_no}</dd></div>)}
          </dl>
          <Form action={updateProfile} className="space-y-3">
            {s.active?.role !== "student" && <CivilityField defaultValue={s.profile?.civility} />}<Field name="full_name" label="Prénom et nom" required defaultValue={s.profile?.full_name} />
            <Field name="phone" label="Téléphone" defaultValue={s.profile?.phone} />
            <Submit>Enregistrer</Submit>
          </Form>
        </section>
        <section className="card" id="affichage"><ThemeChoice initial={themeOf((await cookies()).get(THEME_COOKIE)?.value)} /></section>
        <section className="card">
          <h2 className="mb-1 font-semibold text-navy">Application sur le téléphone</h2>
          <p className="mb-3 text-sm text-slate-600">Ajoutez ÉcoleConnect à l&apos;écran d&apos;accueil pour l&apos;ouvrir comme une application.</p>
          <InstallButton />
          <p className="mt-2 text-xs text-slate-500">Bouton absent ? Menu du navigateur, puis « Ajouter à l&apos;écran d&apos;accueil ».</p>
        </section>
        <section className="card">
          <h2 className="mb-3 font-semibold text-navy">Changer mon mot de passe</h2>
          <Form action={updatePassword} className="space-y-3" resetOnSuccess>
            <Field name="password" label="Nouveau mot de passe" type="password" autoComplete="new-password" hint="8 caractères minimum, lettres et chiffres." />
            <Field name="confirm" label="Confirmer" type="password" autoComplete="new-password" />
            <Submit>Modifier</Submit>
          </Form>
        </section>
      </div>
    </Shell>
  );
}
