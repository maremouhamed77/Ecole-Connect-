import { LifeSection } from "@/components/vie-ecole";

export const metadata = { title: "Vie de l'école" };

type Props = { params: Promise<{ rubrique: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
export default function Page(props: Props) {
  return <LifeSection role="teacher" {...props} />;
}
