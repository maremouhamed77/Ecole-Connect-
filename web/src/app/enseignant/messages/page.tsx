import { ConversationList } from "@/components/messaging";

export const metadata = { title: "Messages" };

export default function Page() {
  return <ConversationList space="enseignant" />;
}
