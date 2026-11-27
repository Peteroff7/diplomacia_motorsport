"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { invalidatePersistentCache } from "@/lib/persistent-cache";
import { NotificationBell } from "@/components/NotificationBell";
import { DeleteAccountModal } from "@/components/DeleteAccountModal";
import {
  ChristmasLightsBar,
  ChristmasSnowToggle,
  SantaHatIcon,
} from "@/components/ChristmasTheme";
import { CHRISTMAS_THEME_ENABLED } from "@/lib/seasonal-theme";
import {
  Flag,
  Trophy,
  Shield,
  Users,
  MapPin,
  Radio,
  Wrench,
  TrendingUp,
  Settings,
  UserCheck,
  PlusCircle,
  ChevronDown,
  X,
  Lock,
  Menu,
  LogOut,
  User,
  Trash2,
  Download,
  Snowflake,
} from "lucide-react";

interface UserOption {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl?: string | null;
  ownedTeam?: {
    id: string;
    name: string;
    shortName: string;
    primaryColor: string;
    status?: string;
  } | null;
  driver?: {
    id: string;
    name: string;
    code: string;
    number: number;
  } | null;
}

interface NavbarProps {
  activeUser: UserOption | null;
  isAdminAuthenticated?: boolean;
}

const NAV_ITEMS = [
  { href: "/", label: "Início", icon: Flag },
  { href: "/championship", label: "Campeonato", icon: Trophy },
  { href: "/teams", label: "Escuderias", icon: Shield },
  { href: "/drivers", label: "Pilotos", icon: Users },
  { href: "/circuits", label: "Circuitos", icon: MapPin },
  { href: "/races", label: "Corridas", icon: Radio },
  { href: "/garage", label: "Garagem", icon: Wrench },
  { href: "/career", label: "Carreira", icon: TrendingUp },
  { href: "/admin", label: "Administração", icon: Settings },
];

export function Navbar({
  activeUser,
  isAdminAuthenticated = false,
}: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"register" | "login">("login");
  const [newName, setNewName] = useState("");
  const [newLogin, setNewLogin] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogout() {
    setLoading(true);
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "USER_LOGOUT" }),
      });
      setUserMenuOpen(false);
      await invalidatePersistentCache();
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleRegisterUser(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const payload =
        authMode === "register"
          ? {
              action: "REGISTER_USER",
              name: newName,
              login: newLogin,
              password: newPassword,
            }
          : {
              action: "LOGIN_USER",
              login: newLogin,
              password: newPassword,
            };

      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao autenticar conta.");
      } else {
        setRegisterModalOpen(false);
        setNewName("");
        setNewLogin("");
        setNewPassword("");
        await invalidatePersistentCache();
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-motorsport-border bg-[#08090E]/95 backdrop-blur-md">
        <div
          className={`h-1 w-full ${
            CHRISTMAS_THEME_ENABLED
              ? "xmas-top-gradient"
              : "bg-gradient-to-r from-motorsport-red via-red-500 to-amber-500"
          }`}
        />
        {CHRISTMAS_THEME_ENABLED && <ChristmasLightsBar />}

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          {/* Identidade Visual Diplomacia Motorsport */}
          <Link href="/" className="flex min-w-0 items-center gap-2.5 sm:gap-3 group">
            <div className="relative flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg bg-motorsport-red font-display text-sm sm:text-lg font-black tracking-tighter text-white shadow-lg shadow-red-950/60 transition-transform group-hover:scale-105">
              {CHRISTMAS_THEME_ENABLED && <SantaHatIcon />}
              DM
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="font-display text-xs sm:text-base font-black uppercase tracking-wider text-white truncate">
                  Diplomacia
                </span>
                <span className="rounded bg-motorsport-red/20 px-1.5 py-0.5 font-display text-[9px] sm:text-[11px] font-bold uppercase tracking-widest text-red-400 border border-red-500/30">
                  Motorsport
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-slate-400">
                {CHRISTMAS_THEME_ENABLED ? (
                  <>
                    Campeonato Oficial de Fórmula 1 • Edição de Natal
                    <Snowflake className="inline h-3 w-3 text-sky-300 ml-1 -mt-0.5" />
                  </>
                ) : (
                  "Campeonato Oficial de Fórmula 1 • Temporada I"
                )}
              </p>
            </div>
          </Link>

          {/* Área de Autenticação / Perfil do Jogador */}
          <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
            {CHRISTMAS_THEME_ENABLED && <ChristmasSnowToggle />}
            <NotificationBell
              currentUserId={activeUser?.id}
              currentUserTeamId={activeUser?.ownedTeam?.id}
            />

            {isAdminAuthenticated && (
              <Link
                href="/admin"
                className="hidden md:inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[10px] font-bold uppercase text-amber-300"
              >
                <Lock className="h-3 w-3" />
                <span>Admin Logado</span>
              </Link>
            )}

            {activeUser ? (
              <div className="relative">
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setUserMenuOpen(!userMenuOpen);
                  }}
                  disabled={loading}
                  className="flex max-w-[170px] sm:max-w-none items-center gap-2 rounded-lg border border-motorsport-border bg-motorsport-surface px-2.5 py-1.5 sm:px-3 text-left text-xs transition hover:border-slate-600"
                >
                  {activeUser.avatarUrl ? (
                    <img
                      src={activeUser.avatarUrl}
                      alt={activeUser.name}
                      className="h-6 w-6 shrink-0 rounded-full object-cover border border-slate-700"
                    />
                  ) : (
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor:
                          activeUser.ownedTeam?.primaryColor || "#10B981",
                      }}
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <span className="truncate text-[11px] sm:text-xs">
                        {activeUser.name}
                      </span>
                      {activeUser.ownedTeam && (
                        <span
                          className="hidden sm:inline-block shrink-0 rounded px-1.5 py-0.2 text-[10px] font-bold text-white"
                          style={{
                            backgroundColor: activeUser.ownedTeam.primaryColor,
                          }}
                        >
                          {activeUser.ownedTeam.shortName}
                        </span>
                      )}
                      {activeUser.driver && (
                        <span className="hidden lg:inline-block shrink-0 font-mono text-[10px] text-slate-400">
                          #{activeUser.driver.number} {activeUser.driver.code}
                        </span>
                      )}
                    </div>
                    <div className="hidden sm:block text-[10px] text-emerald-400 font-medium">
                      Conta Ativa
                    </div>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>

                {userMenuOpen && (
                  <div className="fixed inset-x-3 top-14 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 z-50 sm:w-72 rounded-xl border border-motorsport-border bg-[#10131C] p-3 shadow-2xl">
                    <div className="mb-2 flex items-center justify-between border-b border-motorsport-border px-1 pb-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {activeUser.avatarUrl ? (
                          <img
                            src={activeUser.avatarUrl}
                            alt={activeUser.name}
                            className="h-8 w-8 shrink-0 rounded-full object-cover border border-slate-700"
                          />
                        ) : (
                          <div
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white shadow"
                            style={{
                              backgroundColor:
                                activeUser.ownedTeam?.primaryColor || "#E10600",
                            }}
                          >
                            {activeUser.name.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-white text-xs truncate">
                            {activeUser.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {activeUser.email}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => setUserMenuOpen(false)}
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-1 py-1 text-xs">
                      {activeUser.ownedTeam && (
                        <Link
                          href="/garage"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center justify-between rounded-lg px-2.5 py-2 text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
                        >
                          <div className="flex items-center gap-2">
                            <Wrench className="h-3.5 w-3.5 text-slate-400" />
                            <span>Minha Garagem</span>
                          </div>
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                            style={{
                              backgroundColor: activeUser.ownedTeam.primaryColor,
                            }}
                          >
                            {activeUser.ownedTeam.shortName}
                          </span>
                        </Link>
                      )}

                      {activeUser.driver && (
                        <Link
                          href="/career"
                          onClick={() => setUserMenuOpen(false)}
                          className="flex items-center justify-between rounded-lg px-2.5 py-2 text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
                        >
                          <div className="flex items-center gap-2">
                            <TrendingUp className="h-3.5 w-3.5 text-slate-400" />
                            <span>Minha Carreira</span>
                          </div>
                          <span className="font-mono text-[10px] text-slate-400">
                            #{activeUser.driver.number} {activeUser.driver.code}
                          </span>
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setUserMenuOpen(false);
                          window.dispatchEvent(
                            new CustomEvent("dpm-open-pwa-install")
                          );
                        }}
                        className="flex items-center justify-between w-full rounded-lg px-2.5 py-2 text-slate-300 hover:bg-slate-800/70 hover:text-white transition"
                      >
                        <div className="flex items-center gap-2">
                          <Download className="h-3.5 w-3.5 text-red-400" />
                          <span>Instalar Aplicativo</span>
                        </div>
                        <span className="rounded bg-motorsport-red/20 px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase text-red-300">
                          App PWA
                        </span>
                      </button>
                    </div>

                    <div className="mt-2 border-t border-motorsport-border pt-2 space-y-1.5">
                      <button
                        onClick={handleLogout}
                        disabled={loading}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700/60 bg-slate-800/40 py-2 text-xs font-bold uppercase text-slate-300 hover:bg-slate-800 hover:text-white transition"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sair da Conta</span>
                      </button>

                      <button
                        onClick={() => {
                          setUserMenuOpen(false);
                          setDeleteModalOpen(true);
                        }}
                        disabled={loading}
                        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 py-1.5 text-[11px] font-bold uppercase text-red-400 hover:bg-red-500/20 transition"
                        title="Excluir permanentemente sua conta de usuário"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Excluir Conta</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => {
                  setAuthMode("login");
                  setRegisterModalOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-lg bg-motorsport-red px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-red-700 shadow-sm"
              >
                <User className="h-3.5 w-3.5" />
                <span>Entrar / Cadastrar</span>
              </button>
            )}

            <button
              onClick={() => {
                setUserMenuOpen(false);
                setMobileMenuOpen(!mobileMenuOpen);
              }}
              className="md:hidden flex h-8 w-8 items-center justify-center rounded-lg border border-motorsport-border bg-motorsport-surface text-slate-300 hover:text-white"
              aria-label="Abrir menu de navegação"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4 text-motorsport-red" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Barra de Navegação Desktop (Oculta no Mobile para não duplicar HUD) */}
        <nav className="hidden md:block border-t border-motorsport-border/70 bg-[#0B0E16]">
          <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold uppercase tracking-wider transition ${
                    isActive
                      ? `bg-motorsport-red text-white shadow-sm ${
                          CHRISTMAS_THEME_ENABLED
                            ? "ring-1 ring-amber-400/40"
                            : ""
                        }`
                      : "text-slate-400 hover:bg-slate-800/60 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Menu Gaveta Mobile Expandido */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-motorsport-border bg-[#0B0E16]/98 px-3 py-3 shadow-2xl backdrop-blur-md">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400 px-1">
              Todas as Seções do Campeonato
            </div>
            <div className="grid grid-cols-3 gap-1.5 pb-3 border-b border-motorsport-border">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl p-2.5 text-center text-[10px] font-bold uppercase tracking-wide transition ${
                      isActive
                        ? "bg-motorsport-red text-white shadow"
                        : "bg-motorsport-surface border border-motorsport-border/60 text-slate-300 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate w-full">{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              {activeUser ? (
                <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-motorsport-border bg-motorsport-surface p-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {activeUser.avatarUrl ? (
                      <img
                        src={activeUser.avatarUrl}
                        alt={activeUser.name}
                        className="h-7 w-7 shrink-0 rounded-full object-cover border border-slate-700"
                      />
                    ) : (
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            activeUser.ownedTeam?.primaryColor || "#10B981",
                        }}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">
                        {activeUser.name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {activeUser.ownedTeam?.name ||
                          (activeUser.driver
                            ? `Piloto #${activeUser.driver.number} (${activeUser.driver.code})`
                            : activeUser.email)}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        handleLogout();
                      }}
                      disabled={loading}
                      className="flex items-center gap-1 rounded-lg border border-slate-700/60 bg-slate-800/40 px-2.5 py-1.5 text-[10px] font-bold uppercase text-slate-300 hover:bg-slate-800 hover:text-white"
                    >
                      <LogOut className="h-3 w-3" />
                      <span>Sair</span>
                    </button>
                    <button
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setDeleteModalOpen(true);
                      }}
                      disabled={loading}
                      className="flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1.5 text-[10px] font-bold uppercase text-red-400 hover:bg-red-500/20"
                      title="Excluir Conta"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Excluir</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthMode("login");
                    setRegisterModalOpen(true);
                  }}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-motorsport-red py-2.5 text-xs font-bold uppercase text-white hover:bg-red-700"
                >
                  <User className="h-4 w-4" />
                  <span>Entrar / Cadastrar</span>
                </button>
              )}

              {isAdminAuthenticated && (
                <Link
                  href="/admin"
                  onClick={() => setMobileMenuOpen(false)}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-2.5 text-xs font-bold uppercase text-amber-300"
                >
                  <Lock className="h-3.5 w-3.5" />
                  <span>Admin</span>
                </Link>
              )}
            </div>

            <div className="mt-3 pt-3 border-t border-motorsport-border/60">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  window.dispatchEvent(
                    new CustomEvent("dpm-open-pwa-install")
                  );
                }}
                className="flex items-center justify-between w-full rounded-xl border border-motorsport-red/40 bg-motorsport-red/10 px-3 py-2.5 text-xs font-bold text-red-300 hover:bg-motorsport-red/20 transition"
              >
                <div className="flex items-center gap-2">
                  <Download className="h-4 w-4 text-motorsport-red" />
                  <span>Instalar Diplomacia Motorsport</span>
                </div>
                <span className="rounded bg-motorsport-red px-1.5 py-0.5 text-[9px] font-mono font-bold text-white uppercase">
                  App PWA
                </span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Barra de Navegação Fixa Inferior Mobile (Bottom HUD) */}
      <div className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-motorsport-border/90 bg-[#08090E]/95 py-1.5 px-1 backdrop-blur-md md:hidden">
        {CHRISTMAS_THEME_ENABLED && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] xmas-top-gradient opacity-75" />
        )}
        {[
          { href: "/", label: "Início", icon: Flag },
          { href: "/championship", label: "Tabela", icon: Trophy },
          { href: "/races", label: "Corridas", icon: Radio },
          { href: "/garage", label: "Garagem", icon: Wrench },
          { href: "/career", label: "Carreira", icon: TrendingUp },
        ].map((item) => {
          const Icon = item.icon;
          const isActive =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className={`flex flex-col items-center justify-center py-1 rounded-lg text-[9px] font-bold uppercase tracking-tight transition ${
                isActive
                  ? "text-motorsport-red font-black"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Icon
                className={`h-4 w-4 mb-0.5 ${
                  isActive ? "text-motorsport-red" : "text-slate-400"
                }`}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setUserMenuOpen(false);
            setMobileMenuOpen(!mobileMenuOpen);
          }}
          className={`flex flex-col items-center justify-center py-1 rounded-lg text-[9px] font-bold uppercase tracking-tight transition ${
            mobileMenuOpen
              ? "text-motorsport-red font-black"
              : "text-slate-400 hover:text-white"
          }`}
        >
          <Menu
            className={`h-4 w-4 mb-0.5 ${
              mobileMenuOpen ? "text-motorsport-red" : "text-slate-400"
            }`}
          />
          <span>Seções</span>
        </button>
      </div>

      {/* Modal de Cadastro / Login de Jogador */}
      {registerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold uppercase text-white">
                {authMode === "register"
                  ? "Cadastro de Novo Jogador"
                  : "Entrar na Conta"}
              </h3>
              <button
                onClick={() => setRegisterModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl border border-motorsport-border bg-[#08090E] p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setError("");
                }}
                className={`rounded-lg py-1.5 text-xs font-bold uppercase transition ${
                  authMode === "register"
                    ? "bg-motorsport-red text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Criar Cadastro
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setError("");
                }}
                className={`rounded-lg py-1.5 text-xs font-bold uppercase transition ${
                  authMode === "login"
                    ? "bg-motorsport-red text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Já Tenho Login
              </button>
            </div>

            <p className="mb-4 text-xs text-slate-400">
              {authMode === "register"
                ? "Ao criar sua conta no Diplomacia Motorsport, você poderá solicitar a criação de uma escuderia, inscrever-se como piloto titular ou ambos."
                : "Acesse sua conta existente informando seu login ou apelido/nickname e senha cadastrados."}
            </p>
            {error && (
              <div className="mb-3 rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-300">
                {error}
              </div>
            )}
            <form onSubmit={handleRegisterUser} className="space-y-3">
              {authMode === "register" && (
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                    Nome do Jogador / Apelido
                  </label>
                  <input
                    type="text"
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="Ex: Enzo Albuquerque"
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-sm text-white focus:border-motorsport-red focus:outline-none"
                  />
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                  {authMode === "register"
                    ? "Criar Login (ou use seu apelido)"
                    : "Login ou Apelido / Nickname"}
                </label>
                <input
                  type="text"
                  required
                  value={newLogin}
                  onChange={(e) => setNewLogin(e.target.value)}
                  placeholder={
                    authMode === "register"
                      ? "Ex: enzo_f1"
                      : "Seu login ou apelido"
                  }
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-sm text-white focus:border-motorsport-red focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-300">
                  {authMode === "register" ? "Criar Senha" : "Senha"}
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo de 4 caracteres"
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-sm text-white focus:border-motorsport-red focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRegisterModalOpen(false)}
                  className="rounded-lg border border-motorsport-border px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-motorsport-red px-4 py-2 text-xs font-bold uppercase text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {loading
                    ? "Processando..."
                    : authMode === "register"
                    ? "Criar Conta e Entrar"
                    : "Entrar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {activeUser && (
        <DeleteAccountModal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          userName={activeUser.name}
          userEmail={activeUser.email}
          hasOwnedTeam={Boolean(activeUser.ownedTeam)}
          teamName={activeUser.ownedTeam?.name}
          hasDriver={Boolean(activeUser.driver)}
          driverName={
            activeUser.driver
              ? `#${activeUser.driver.number} ${activeUser.driver.name}`
              : undefined
          }
        />
      )}
    </>
  );
}
