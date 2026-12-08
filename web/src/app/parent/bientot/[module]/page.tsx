import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/ui";
import { UPCOMING } from "@/lib/modules";

export default async function Soon({ params }: { params: Promise<{ module: string }> }) {
  const m = UPCOMING[(await params).module];
  if (!m) notFound();
  return <ComingSoon {...m} />;
}
