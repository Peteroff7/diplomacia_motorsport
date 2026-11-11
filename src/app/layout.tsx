import type { Metadata } from "next";
import { Orbitron, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { PersistentCacheProvider } from "@/components/PersistentCacheProvider";
import { getActiveUser, isAdminAuthenticated } from "@/lib/session";
import { prisma } from "@/lib/prisma";

const orbitron = Orbitron({
  subsets: ["latin"],
  variable: "--font-orbitron",
  weight: ["600", "700", "800", "900"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "Diplomacia Motorsport | Campeonato Oficial de Fórmula 1",
  description:
    "Simulador multiplayer de automobilismo integrado ao universo Diplomacia. Gestão de escuderias, desenvolvimento de carros, evolução de pilotos e transmissão de corridas.",
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const activeUser = await getActiveUser();
  const adminAuthed = isAdminAuthenticated();
  const allUsers = await prisma.user.findMany({
    where: { role: "PLAYER" },
    include: {
      ownedTeam: {
        select: {
          id: true,
          name: true,
          shortName: true,
          primaryColor: true,
          status: true,
        },
      },
      driver: {
        select: { id: true, name: true, code: true, number: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return (
    <html
      lang="pt-BR"
      className={`${orbitron.variable} ${inter.variable} ${jetbrains.variable} dark`}
    >
      <body className="font-sans antialiased selection:bg-motorsport-red selection:text-white">
        <PersistentCacheProvider>
          <Navbar
            activeUser={activeUser}
            allUsers={allUsers}
            isAdminAuthenticated={adminAuthed}
          />
          <main className="mx-auto max-w-7xl px-4 py-6 pb-24 md:pb-8">{children}</main>
          <footer className="mt-16 border-t border-motorsport-border bg-[#06070B] py-8 text-xs text-slate-500">
            <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row">
              <div>
                <span className="font-display font-bold uppercase text-slate-300">
                  Diplomacia Motorsport v1.1
                </span>{" "}
                — Federação Automobilística Oficial do Universo Diplomacia.
              </div>
              <div className="flex gap-4">
                <span>Grid: 10 Escuderias / 20 Pilotos</span>
                <span>•</span>
                <span>Motor Determinístico Auditável • Cloudflare Ready</span>
              </div>
            </div>
          </footer>
        </PersistentCacheProvider>
      </body>
    </html>
  );
}
