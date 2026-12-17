import { redirect } from "next/navigation";
import { routes } from "@/lib/routes";

/** Events now live on the cabinet overview. */
export default function EventsRedirect() {
  redirect(`${routes.dashboard}#events`);
}
