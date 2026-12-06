import { redirect } from "next/navigation";
import { getFamilyForUser } from "@/db/queries/family";
import { getServerSessionUser } from "@/lib/auth";
import { FamilyManager } from "@/components/family/FamilyManager";

export const dynamic = "force-dynamic";

export default async function FamilyPage() {
  const user = await getServerSessionUser();
  if (!user) {
    redirect("/login?next=/family");
  }

  const family = await getFamilyForUser(user.id);

  return <FamilyManager currentUser={user} family={family} />;
}
