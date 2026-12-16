"use client";
import { Download, Share, X } from "lucide-react";
import { useEffect, useState } from "react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: BIP | null = null;

/** Enregistre le service worker (une fois, dans la mise en page racine). */
export function RegisterSW() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const keep = (e: Event) => { e.preventDefault(); deferred = e as BIP; window.dispatchEvent(new Event("ec-installable")); };
    window.addEventListener("beforeinstallprompt", keep);
    return () => window.removeEventListener("beforeinstallprompt", keep);
  }, []);
  return null;
}

/** Bouton « Installer l'application » : Android/ordinateur via le navigateur, iPhone avec la marche à suivre. */
export function InstallButton({ className = "" }: { className?: string }) {
  const [mode, setMode] = useState<"none" | "prompt" | "ios" | "installed">("none");
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const update = () => setMode(standalone ? "installed" : deferred ? "prompt" : ios ? "ios" : "none");
    update();
    window.addEventListener("ec-installable", update);
    return () => window.removeEventListener("ec-installable", update);
  }, []);
  if (mode === "none") return null;
  if (mode === "installed") return <p className={"text-sm text-emerald-400 " + className}>Application installée sur cet appareil.</p>;
  return (
    <div className={className}>
      <button type="button" onClick={async () => {
        if (mode === "prompt" && deferred) { await deferred.prompt(); deferred = null; setMode("none"); } else setHelp(true);
      }} className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#E11D2E] px-5 py-3 font-bold text-white shadow-lg shadow-[#E11D2E]/30 hover:brightness-110">
        <Download size={18} aria-hidden /> Installer l&apos;application
      </button>
      {help && (
        <div role="dialog" aria-label="Installer sur iPhone" className="mt-3 rounded-2xl bg-[#0E1A38] p-4 text-sm text-white ring-1 ring-white/15">
          <div className="flex items-start justify-between gap-3">
            <p className="font-bold">Sur iPhone (Safari)</p>
            <button type="button" onClick={() => setHelp(false)} aria-label="Fermer" className="cursor-pointer text-white/60 hover:text-white"><X size={18} /></button>
          </div>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-white/80">
            <li>Touchez le bouton Partager <Share size={14} aria-hidden className="inline" /> en bas de l&apos;écran.</li>
            <li>Choisissez « Sur l&apos;écran d&apos;accueil ».</li>
            <li>Touchez « Ajouter » : l&apos;icône ÉcoleConnect apparaît avec vos autres applications.</li>
          </ol>
        </div>
      )}
    </div>
  );
}
