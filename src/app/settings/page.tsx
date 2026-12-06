import { redirect } from "next/navigation";
import { getServerSessionUser } from "@/lib/auth";
import { SettingsView } from "@/components/profile/SettingsView";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await getServerSessionUser();
  if (!user) {
    redirect("/login?next=/settings");
  }

  return <SettingsView currentUser={user} />;
}
