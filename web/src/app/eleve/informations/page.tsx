import { FamilyInfos } from "@/components/family-pages";

export const metadata = { title: "Informations et agenda" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FamilyInfos role="student" searchParams={searchParams} />;
}
