/**
 * Centralizador de Configurações e Variáveis de Ambiente (Melhoria 5 - Cloudflare Ready)
 * Garante que credenciais e segredos permaneçam estritamente no servidor.
 */

export const serverEnv = {
  get databaseUrl(): string {
    return process.env.DATABASE_URL || "file:./dev.db";
  },
  get adminEmail(): string {
    return (process.env.ADMIN_EMAIL || "admin@dpmotor.com").toLowerCase().trim();
  },
  get adminPassword(): string {
    return process.env.ADMIN_PASSWORD || "";
  },
  get editorEmail(): string {
    return (process.env.EDITOR_EMAIL || "editor@dpmotor.com").toLowerCase().trim();
  },
  get editorPassword(): string {
    return process.env.EDITOR_PASSWORD || "";
  },
  get adminSessionSecret(): string {
    return (
      process.env.ADMIN_SESSION_SECRET || "dm-motorsport-server-secret-2026-v1"
    );
  },
};

export const publicEnv = {
  appVersion: process.env.NEXT_PUBLIC_APP_VERSION || "1.1.0",
  wsUrl: process.env.NEXT_PUBLIC_WS_URL || "",
};

