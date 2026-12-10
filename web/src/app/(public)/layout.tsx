import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/ui";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-white lg:flex">
        <Logo size={44} light />
        <div>
          <h2 className="text-4xl font-bold leading-tight">Une école connectée,<br /><span className="text-sky">une éducation mieux suivie.</span></h2>
          <p className="mt-4 max-w-md text-white/70">
            Administration, enseignants, parents et élèves réunis sur une seule plateforme de gestion scolaire.
          </p>
        </div>
        <p className="text-xs text-white/40">© ÉcoleConnect · Sénégal</p>
        <div className="pointer-events-none absolute -right-24 -bottom-24 h-96 w-96 rounded-full border-[40px] border-sky/10" />
      </section>
      <section className="flex items-center justify-center p-6">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-navy hover:underline"><ArrowLeft size={16} aria-hidden /> Retour au site</Link>
          <div className="mb-8 lg:hidden"><Logo size={40} /></div>
          {children}
        </div>
      </section>
    </div>
  );
}
