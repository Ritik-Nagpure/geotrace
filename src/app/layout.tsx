import type { Metadata } from "next";
import { StoreProvider } from "@/components/providers/StoreProvider";
import { getFastLayoutSessionUser } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: "WanderVault — Global 3D Travel Media Archive",
  description:
    "Interactive space-themed 3D Earth travel media archive. Pin photos and videos to real-world coordinates.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const initialUser = await getFastLayoutSessionUser();

  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#020612] text-slate-100 antialiased">
        <StoreProvider initialUser={initialUser}>{children}</StoreProvider>
      </body>
    </html>
  );
}
