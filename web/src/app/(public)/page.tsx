import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

// Écran de démarrage
export default async function Splash() {
  if (await getSession()) redirect("/espace");
  return (
    <div className="text-center lg:text-left">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="ÉcoleConnect" width={88} height={88} className="mx-auto mb-6 lg:mx-0" />
      <h1 className="text-3xl font-bold text-navy">Bienvenue sur ÉcoleConnect</h1>
      <p className="mt-2 text-slate-600">La plateforme de gestion scolaire de votre établissement.</p>
      <Link href="/connexion" className="btn-primary mt-8 w-full">Se connecter</Link>
    </div>
  );
}
