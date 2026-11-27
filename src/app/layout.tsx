import type { Metadata, Viewport } from "next";
import { Orbitron, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { PersistentCacheProvider } from "@/components/PersistentCacheProvider";
import { PWAProvider } from "@/components/PWAProvider";
import { SponsorBannerDisplay } from "@/components/SponsorBannerDisplay";
import { ChristmasOverlay } from "@/components/ChristmasTheme";
import { CHRISTMAS_THEME_ENABLED } from "@/lib/seasonal-theme";
import { getNavbarUser, isAdminAuthenticated } from "@/lib/session";
import { getSponsors } from "@/lib/sponsors";
import { Sparkles } from "lucide-react";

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

export const viewport: Viewport = {
  themeColor: CHRISTMAS_THEME_ENABLED ? "#070A10" : "#08090E",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Diplomacia Motorsport | Campeonato Oficial de Fórmula 1",
  description:
    "Simulador multiplayer de automobilismo integrado ao universo Diplomacia. Gestão de escuderias, desenvolvimento de carros, evolução de pilotos e transmissão de corridas.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "DP Motorsport",
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [activeUser, sponsors] = await Promise.all([
    getNavbarUser(),
    getSponsors({ slot: "GLOBAL_PARTNERS" }),
  ]);
  const adminAuthed = isAdminAuthenticated();

  return (
    <html
      lang="pt-BR"
      className={`${orbitron.variable} ${inter.variable} ${jetbrains.variable} dark ${
        CHRISTMAS_THEME_ENABLED ? "christmas-theme" : ""
      }`}
    >
      <body className="font-sans antialiased selection:bg-motorsport-red selection:text-white">
        <PersistentCacheProvider>
          <PWAProvider>
            {CHRISTMAS_THEME_ENABLED && <ChristmasOverlay />}
            <Navbar
              activeUser={activeUser}
              isAdminAuthenticated={adminAuthed}
            />
            <main className="mx-auto max-w-7xl px-4 py-6 pb-24 md:pb-8">
              {children}
              <div className="mt-10">
                <SponsorBannerDisplay
                  sponsors={sponsors}
                  slot="GLOBAL_PARTNERS"
                  placeholderTitle="Patrocinador Oficial • Diplomacia Motorsport"
                />
              </div>
            </main>
            <footer className="relative mt-8 border-t border-motorsport-border bg-[#06070B] text-xs text-slate-500">
              {CHRISTMAS_THEME_ENABLED && (
                <div className="h-0.5 w-full xmas-top-gradient opacity-80" />
              )}
              <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <span>
                    <span className="font-display font-bold uppercase text-slate-300">
                      Diplomacia Motorsport v1.1
                    </span>{" "}
                    — Federação Automobilística Oficial do Universo Diplomacia.
                  </span>
                  {CHRISTMAS_THEME_ENABLED && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      Edição Especial de Natal • Boas Festas no Grid
                    </span>
                  )}
                </div>
                <div className="flex gap-4">
                  <span>Grid: 10 Escuderias / 20 Pilotos</span>
                  <span>•</span>
                  <span>Motor Determinístico Auditável • Cloudflare Ready</span>
                </div>
              </div>
            </footer>
          </PWAProvider>
        </PersistentCacheProvider>
      </body>
    </html>
  );
}
