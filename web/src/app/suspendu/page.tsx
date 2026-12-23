import { BackButton } from "@/components/back-button";
import { LogoutButton } from "@/components/logout-button";
import { Logo } from "@/components/ui";

export default function Suspendu() {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <div className="card max-w-md">
        <div><BackButton home="/" className="mb-6 bg-white px-4 py-2 text-navy ring-1 ring-slate-200 hover:bg-sky-50" /></div>
        <Logo />
        <h1 className="mt-6 text-xl font-bold text-navy">Accès temporairement suspendu</h1>
        <p className="mt-2 text-sm text-slate-600">
          L&apos;accès de votre établissement à ÉcoleConnect est suspendu. Les données sont conservées en sécurité.
          Merci de contacter la direction de votre établissement.
        </p>
        <LogoutButton formClassName="mt-6" />
      </div>
    </div>
  );
}
