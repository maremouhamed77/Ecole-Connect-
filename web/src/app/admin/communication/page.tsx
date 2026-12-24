import { addAnnouncement, addEvent, deleteAnnouncement, deleteEvent } from "@/app/actions/scolarite";
import { ConfirmAction, Field, Form, Submit } from "@/components/form";
import { EventItem } from "@/components/scolarite";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { todayDakar } from "@/lib/distance";
import { fmtDateTime } from "@/lib/format";
import { currentClasses } from "@/lib/school";
import type { SchoolEvent } from "@/lib/family-data";
import { adapt } from "@/lib/terms";

export const metadata = { title: "Informations et agenda" };
const AUDIENCE: Record<string, string> = { tous: "Tout le monde", familles: "Parents/Tuteurs et élèves", enseignants: "Enseignants" };

export default async function AdminCommunication() {
  const { supabase, schoolId, active } = await requireRole("admin");
  const tr = (x: string) => adapt(x, active.school_type);
  const [classes, { data: infos }, { data: events }] = await Promise.all([
    currentClasses(supabase, schoolId),
    supabase.from("announcements").select("id, title, body, audience, published_at, classes(name)").eq("school_id", schoolId).order("published_at", { ascending: false }).limit(50),
    supabase.from("school_events").select("id, title, description, starts_at, ends_at, location, classes(name)").eq("school_id", schoolId)
      .gte("starts_at", `${todayDakar()}T00:00:00Z`).order("starts_at").limit(50),
  ]);
  const classSelect = (
    <select id="f-class_id" name="class_id" className="input" defaultValue="">
      <option value="">Tout l&apos;établissement</option>
      {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );

  return (
    <>
      <PageHeader title="Informations et agenda" subtitle={tr("Publiez des annonces et les dates importantes : elles s'affichent sur la page d'accueil des familles et des enseignants.")} />
      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <div className="card mb-4">
            <h2 className="mb-4 font-semibold text-navy">Publier une information</h2>
            <Form action={addAnnouncement} className="grid gap-4 sm:grid-cols-2" resetOnSuccess>
              <Field name="title" label="Titre" required className="sm:col-span-2" placeholder={tr("ex. Réunion parents-professeurs")} />
              <Field name="audience" label="Destinataires">
                <select id="f-audience" name="audience" className="input" defaultValue="tous">
                  {Object.entries(AUDIENCE).map(([k, v]) => <option key={k} value={k}>{tr(v)}</option>)}
                </select>
              </Field>
              <Field name="class_id" label="Classe">{classSelect}</Field>
              <div className="sm:col-span-2">
                <label htmlFor="f-body" className="label">Message <span className="text-red-600">*</span></label>
                <textarea id="f-body" name="body" rows={5} className="input" />
              </div>
              <div><Submit>Publier</Submit></div>
            </Form>
          </div>
          <h2 className="mb-3 font-semibold text-navy">Informations publiées</h2>
          {!infos?.length ? <Empty>Aucune information publiée.</Empty> : (
            <ul className="space-y-3">
              {(infos as unknown as { id: string; title: string; body: string; audience: string; published_at: string; classes: { name: string } | null }[]).map((i) => (
                <li key={i.id} className="card">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-navy">{i.title}</p>
                      <p className="text-xs text-slate-500">{fmtDateTime(i.published_at)}</p>
                    </div>
                    <div className="flex gap-1"><Badge tone="sky">{tr(AUDIENCE[i.audience])}</Badge>{i.classes && <Badge>{i.classes.name}</Badge>}</div>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-sm text-slate-700">{i.body}</p>
                  <div className="mt-3"><ConfirmAction action={deleteAnnouncement} hidden={{ id: i.id }} label="Supprimer" /></div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <div className="card mb-4">
            <h2 className="mb-4 font-semibold text-navy">Ajouter à l&apos;agenda</h2>
            <Form action={addEvent} className="grid gap-4 sm:grid-cols-3" resetOnSuccess>
              <Field name="title" label="Événement" required className="sm:col-span-3" placeholder="ex. Conseil de classe" />
              <Field name="date" label="Date" type="date" required defaultValue={todayDakar()} />
              <Field name="starts" label="Début" type="time" defaultValue="08:00" />
              <Field name="ends" label="Fin" type="time" />
              <Field name="location" label="Lieu" className="sm:col-span-2" />
              <Field name="class_id" label="Classe">{classSelect}</Field>
              <div className="sm:col-span-3">
                <label htmlFor="f-description" className="label">Détails</label>
                <textarea id="f-description" name="description" rows={3} className="input" />
              </div>
              <div><Submit>Ajouter</Submit></div>
            </Form>
          </div>
          <h2 className="mb-3 font-semibold text-navy">À venir</h2>
          <div className="card">
            {!events?.length ? <p className="text-sm text-slate-500">Aucun événement à venir.</p> : (
              <ul className="divide-y divide-slate-100">
                {(events as unknown as SchoolEvent[]).map((e) => (
                  <EventItem key={e.id} e={e} action={<ConfirmAction action={deleteEvent} hidden={{ id: e.id }} label="Retirer" />} />
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
