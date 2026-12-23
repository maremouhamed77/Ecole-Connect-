import { FamilyFinances } from "@/components/family-finances";

export const metadata = { title: "Frais de scolarité" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FamilyFinances role="parent" searchParams={searchParams} />;
}
