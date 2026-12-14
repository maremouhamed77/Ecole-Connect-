import Link from "next/link";
import { MailCheck } from "lucide-react";

export const metadata = { title: "Confirmez votre adresse e-mail" };

export default async function Verifier({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return (
    <div className="bg-ink px-5 py-20 text-white sm:py-28">
      <div className="mx-auto max-w-xl rounded-[2rem] bg-[#0E1A38] p-8 text-center ring-1 ring-white/10 sm:p-12">
        <span className="mx-auto grid size-16 place-items-center rounded-full bg-crimson/15 text-crimson"><MailCheck className="size-8" /></span>
        <h1 className="mt-6 text-3xl font-extrabold">Ouvrez votre boîte e-mail</h1>
        <p className="mt-4 text-white/75">
          Nous avons envoyé un lien de confirmation{email ? <> à <strong className="text-white">{email}</strong></> : null}.
          Touchez ce lien : l&apos;espace de votre école sera créé aussitôt.
        </p>
        <p className="mt-4 text-sm text-white/50">Rien reçu après quelques minutes ? Regardez dans les courriers indésirables (spam).</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/connexion" className="rounded-full bg-white px-6 py-3 font-bold text-ink">J&apos;ai confirmé : me connecter</Link>
          <Link href="/contact" className="rounded-full px-6 py-3 font-semibold ring-1 ring-white/25 hover:bg-white/10">Besoin d&apos;aide</Link>
        </div>
      </div>
    </div>
  );
}
