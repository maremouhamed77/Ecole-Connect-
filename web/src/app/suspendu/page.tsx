import { logout } from "@/app/actions/auth";
import { Logo } from "@/components/ui";

export default function Suspendu() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-md">
        <Logo />
        <h1 className="mt-6 text-xl font-bold text-navy">Accès temporairement suspendu</h1>
        <p className="mt-2 text-sm text-slate-600">
          L&apos;accès de votre établissement à ÉcoleConnect est suspendu. Les données sont conservées en sécurité.
          Merci de contacter la direction de votre établissement.
        </p>
        <form action={logout} className="mt-6"><button className="btn-secondary">Se déconnecter</button></form>
      </div>
    </div>
  );
}
