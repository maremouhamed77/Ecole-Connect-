import { FamilyTimetable } from "@/components/family-pages";

export const metadata = { title: "Emploi du temps" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <FamilyTimetable role="student" searchParams={searchParams} />;
}
