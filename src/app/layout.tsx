import type { Metadata } from "next";
import { StoreProvider } from "@/components/providers/StoreProvider";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { AuthUserSummary } from "@/types/geoorbit";
import "./globals.css";

export const metadata: Metadata = {
  title: "WanderVault — Global 3D Travel Media Archive",
  description:
    "Interactive space-themed 3D Earth travel media archive. Pin photos and videos to real-world coordinates.",
};

async function getInitialAuthUser(): Promise<AuthUserSummary | null> {
  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    const supabase = await createSupabaseServerClient();
    // Read session from cookie locally (no blocking network round-trip in RootLayout)
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const user = session?.user;
    if (!user) return null;

    return {
      id: user.id,
      email: user.email ?? "",
      username:
        (user.user_metadata?.username as string | undefined) ||
        (user.user_metadata?.full_name as string | undefined) ||
        user.email?.split("@")[0] ||
        "Explorer",
      avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
    };
  } catch {
    return null;
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialUser = await getInitialAuthUser();

  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#020612] text-slate-100 antialiased">
        <StoreProvider initialUser={initialUser}>{children}</StoreProvider>
      </body>
    </html>
  );
}
