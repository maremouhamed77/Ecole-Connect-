import { redirect } from "next/navigation";
import { switchContext } from "@/app/actions/auth";
import { BackButton } from "@/components/back-button";
import { LogoutButton } from "@/components/logout-button";
import { getSession, ROLE_LABEL } from "@/lib/auth";
import { Badge, Logo } from "@/components/ui";

export const metadata = { title: "Choisir un espace" };

export default async function Choisir() {
  const s = await getSession();
  if (!s) redirect("/connexion");
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div><BackButton home="/" className="mb-6 bg-white px-4 py-2 text-navy ring-1 ring-slate-200 hover:bg-sky-50" /></div>
        <Logo />
        <h1 className="mt-6 text-xl font-bold text-navy">Choisissez votre espace</h1>
        <div className="mt-4 space-y-2">
          {s.profile?.is_super_admin && (
            <form action={switchContext}>
              <input type="hidden" name="ctx" value="super" />
              <button className="card w-full text-left hover:ring-navy-600">
                <p className="font-semibold text-navy">Super Administrateur ÉcoleConnect</p>
                <p className="text-sm text-slate-500">Gestion de la plateforme</p>
              </button>
            </form>
          )}
          {s.memberships.map((m) => (
            <form key={m.school_id + m.role} action={switchContext}>
              <input type="hidden" name="ctx" value={`${m.school_id}:${m.role}`} />
              <button className="card w-full text-left hover:ring-navy-600">
                <p className="font-semibold text-navy">{m.school_name}</p>
                <p className="mt-1 flex items-center gap-2 text-sm text-slate-500">
                  {m.staff_title ?? ROLE_LABEL[m.role]} {m.status === "suspendu" && <Badge tone="red">suspendu</Badge>}
                </p>
              </button>
            </form>
          ))}
        </div>
        <LogoutButton formClassName="mt-6" className="btn-secondary w-full" />
      </div>
    </div>
  );
}
