"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { Eye, EyeOff } from "lucide-react";
import type { ActionState } from "@/lib/auth";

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

export function Field({
  name, label, type = "text", required, defaultValue, placeholder, hint, autoComplete, autoCapitalize, children, className,
}: {
  name: string; label: string; type?: string; required?: boolean; defaultValue?: string | number | null;
  placeholder?: string; hint?: string; autoComplete?: string; autoCapitalize?: string; children?: React.ReactNode; className?: string;
}) {
  const state = useContext(Ctx);
  const err = state.fields?.[name];
  const id = `f-${name}`;
  const input = {
    id, name, required, placeholder, autoComplete, autoCapitalize,
    defaultValue: defaultValue ?? undefined,
    className: "input " + (err ? "border-red-400 ring-2 ring-red-100" : ""),
    "aria-invalid": !!err, "aria-describedby": err ? id + "-err" : undefined,
  };
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label} {required && <span className="text-red-600">*</span>}
      </label>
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
  const [state, formAction] = useActionState(action, {});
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
