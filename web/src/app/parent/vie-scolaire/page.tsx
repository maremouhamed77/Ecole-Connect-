import { FamilyAttendance } from "@/components/family-pages";

export const metadata = { title: "Vie scolaire" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FamilyAttendance role="parent" searchParams={searchParams} />;
}
