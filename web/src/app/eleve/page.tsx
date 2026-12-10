import { FamilyHome } from "@/components/family-pages";

export const metadata = { title: "Accueil" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FamilyHome role="student" searchParams={searchParams} />;
}
