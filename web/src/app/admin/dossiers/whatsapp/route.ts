import { whatsappReminder } from "@/lib/whatsapp";

export const POST = (request: Request) => whatsappReminder(request, "whatsapp_reminder");
