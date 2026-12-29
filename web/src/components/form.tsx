"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import type { ActionState } from "@/lib/auth";
import type { Etape } from "@/lib/etapes";

type Action = (prev: ActionState, data: FormData) => Promise<ActionState>;
const Ctx = createContext<ActionState>({});
const PendingCtx = createContext(false);

/** Formulaire relié à une action serveur, avec messages d'erreur compréhensibles. */
export function Form({
  action, children, className, resetOnSuccess = false,
}: { action: Action; children: React.ReactNode; className?: string; resetOnSuccess?: boolean }) {
  const [state, formAction, pending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
    // En cas d'erreur, on montre tout de suite le champ à corriger (utile sur téléphone)
    if (state.error && ref.current) {
      const el = ref.current.querySelector<HTMLElement>("[aria-invalid=true]") ?? ref.current.querySelector<HTMLElement>("[id$=-err]") ?? ref.current.querySelector<HTMLElement>("[role=alert]");
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (el && "focus" in el && el.tagName !== "DIV") el.focus({ preventScroll: true });
    }
  }, [state, resetOnSuccess]);
  // Envoi manuel : React ne vide pas le formulaire, les valeurs saisies restent en cas d'erreur.
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  };
  return (
    <Ctx.Provider value={state}><PendingCtx.Provider value={pending}>
      <form ref={ref} action={formAction} onSubmit={onSubmit} className={className} noValidate>
        {state.error && (
          <div role="alert" className="col-span-full mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
            {state.error}
          </div>
        )}
        {state.ok && state.message && (
          <div role="status" className="col-span-full mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800 ring-1 ring-emerald-200">
            {state.message}
            {state.secret && (
              <div className="mt-2">
                Mot de passe provisoire (à communiquer à la personne, affiché une seule fois) :{" "}
                <code className="rounded bg-white px-2 py-1 font-mono text-base font-bold text-navy ring-1 ring-emerald-300">
                  {state.secret}
                </code>
              </div>
            )}
          </div>
        )}
        {children}
      </form>
    </PendingCtx.Provider></Ctx.Provider>
  );
}

/** Champ mot de passe, masqué au départ, avec un bouton œil pour vérifier ce qu'on a tapé. */
function PasswordInput({ label, className, ...input }: React.ComponentProps<"input"> & { label: string }) {
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  const action = `${shown ? "Masquer" : "Afficher"} : ${label.toLowerCase()}`;
  return (
    <div className="relative">
      <input {...input} type={shown ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false}
        className={className + " pr-12 [&::-ms-reveal]:hidden"} />
      {/* onMouseDown : le champ garde le curseur, le clavier du téléphone reste ouvert */}
      <button type="button" aria-label={action} title={action} aria-controls={input.id}
        onMouseDown={(e) => e.preventDefault()} onClick={() => setShown(!shown)}
        className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg text-slate-600 hover:text-electric focus-visible:outline-2 focus-visible:outline-electric">
        <Icon className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}

/** Ce qui manque pour remplir une liste vide, où aller et quoi faire. */
function MissingStep({ id, step }: { id: string; step: Etape }) {
  return (
    // Téléphone : juste sous le champ. Ordinateur : sous la ligne de champs, sans la couper.
    <div id={id} className="col-span-full basis-full rounded-xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200 sm:order-last">
      <p className="font-semibold">{step.title}</p>
      <p className="mt-1">{step.why}</p>
      <ol className={"mt-2 space-y-1 pl-5 " + (step.steps.length > 1 ? "list-decimal" : "list-disc")}>{step.steps.map((s) => <li key={s}>{s}</li>)}</ol>
      {step.note && <p className="mt-2">{step.note}</p>}
      {step.href && <Link href={step.href} className="btn-primary btn-sm mt-3">{step.cta}</Link>}
    </div>
  );
}

export function Field({
  name, label, id: fieldId, type = "text", required, defaultValue, placeholder, hint, autoComplete, autoCapitalize, children, className, missing,
}: {
  /** À donner quand deux formulaires de la page ont le même champ. */
  id?: string;
  name: string; label: string; type?: string; required?: boolean; defaultValue?: string | number | null;
  placeholder?: string; hint?: string; autoComplete?: string; autoCapitalize?: string; children?: React.ReactNode; className?: string;
  /** Liste vide parce qu'une étape préalable manque : un bouton « i » à côté du nom l'explique (voir lib/etapes.ts). */
  missing?: Etape;
}) {
  const state = useContext(Ctx);
  const [help, setHelp] = useState(false);
  const err = state.fields?.[name];
  const id = fieldId ?? `f-${name}`;
  const input = {
    id, name, required, placeholder, autoComplete, autoCapitalize,
    defaultValue: defaultValue ?? undefined,
    className: "input " + (err ? "border-red-400 ring-2 ring-red-100" : ""),
    "aria-invalid": !!err, "aria-describedby": err ? id + "-err" : undefined,
  };
  // Un envoi refusé sur une liste vide ouvre aussi l'explication
  const shown = !!missing && (help || !!err);
  const title = <label htmlFor={id} className="label">{label} {required && <span className="text-red-600">*</span>}</label>;
  const field = (
    <div className={className}>
      {!missing ? title : (
        <div className="flex items-center gap-2">
          {title}
          <button type="button" aria-expanded={shown} aria-controls={id + "-aide"} aria-label={`${label} : pourquoi la liste est vide`} title="Pourquoi la liste est vide"
            onClick={() => setHelp(!help)}
            className="relative -mt-0.5 mb-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent text-sm font-extrabold text-[#0B2545] ring-4 ring-accent/25 before:absolute before:-inset-2.5 hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-electric">
            i
          </button>
        </div>
      )}
      {children ?? (
        type === "password" ? <PasswordInput {...input} label={label} /> : <input {...input} type={type} />
      )}
      {err ? (
        <p id={id + "-err"} className="mt-1 text-xs text-red-700">{err}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
  return missing ? <>{field}{shown && <MissingStep id={id + "-aide"} step={missing} />}</> : field;
}

export function Submit({ children, className = "btn-primary" }: { children: React.ReactNode; className?: string }) {
  const { pending: native } = useFormStatus();
  const pending = useContext(PendingCtx) || native;
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? "Envoi en cours…" : children}
    </button>
  );
}

/** Bouton d'action sensible avec confirmation en deux temps (sans boîte de dialogue). */
export function ConfirmAction({
  action, label, confirmLabel = "Confirmer", hidden, className = "btn-danger btn-sm",
}: {
  action: Action; label: string; confirmLabel?: string; hidden: Record<string, string>; className?: string;
}) {
  const [armed, setArmed] = useState(false);
  // Une fois l'action faite, le bouton revient à son libellé : sans cela, « Confirmer » reste affiché pour l'action inverse (suspendre, puis réactiver).
  const [state, formAction] = useActionState<ActionState, FormData>(async (prev, f) => {
    const next = await action(prev, f);
    setArmed(false);
    return next;
  }, {});
  return (
    <form action={formAction} className="inline-flex items-center gap-2">
      {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {!armed ? (
        <button type="button" className={className} onClick={() => setArmed(true)}>{label}</button>
      ) : (
        <>
          <Submit className={className}>{confirmLabel}</Submit>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setArmed(false)}>Annuler</button>
        </>
      )}
      {state.error && <span className="text-xs text-red-700">{state.error}</span>}
      {state.ok && state.message && <span className="text-xs text-emerald-700">{state.message}</span>}
    </form>
  );
}
