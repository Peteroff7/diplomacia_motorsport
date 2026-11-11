"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { invalidatePersistentCache } from "@/lib/persistent-cache";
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
} from "lucide-react";

interface UserOption {
  id: string;
  name: string;
  email: string;
  role: string;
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
  allUsers: UserOption[];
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
  allUsers,
  isAdminAuthenticated = false,
}: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [newName, setNewName] = useState("");
  const [newLogin, setNewLogin] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSwitchUser(userId: string) {
    setLoading(true);
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SWITCH_USER", userId }),
      });
      setDropdownOpen(false);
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
        <div className="h-1 w-full bg-gradient-to-r from-motorsport-red via-red-500 to-amber-500" />

        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
          {/* Identidade Visual Diplomacia Motorsport */}
          <Link href="/" className="flex min-w-0 items-center gap-2.5 sm:gap-3 group">
            <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-lg bg-motorsport-red font-display text-sm sm:text-lg font-black tracking-tighter text-white shadow-lg shadow-red-950/60 transition-transform group-hover:scale-105">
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
                Campeonato Oficial de Fórmula 1 • Temporada I
              </p>
            </div>
          </Link>

          {/* Seletor de Sessão de Jogador Ativo */}
          <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-2">
            {isAdminAuthenticated && (
              <Link
                href="/admin"
                className="hidden md:inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[10px] font-bold uppercase text-amber-300"
              >
                <Lock className="h-3 w-3" />
                <span>Admin Logado</span>
              </Link>
            )}

            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setDropdownOpen(!dropdownOpen);
              }}
              disabled={loading}
              className="flex max-w-[155px] sm:max-w-none items-center gap-2 rounded-lg border border-motorsport-border bg-motorsport-surface px-2.5 py-1.5 sm:px-3 text-left text-xs transition hover:border-slate-600"
            >
              <span
                className="h-2 w-2 sm:h-2.5 sm:w-2.5 shrink-0 rounded-full"
                style={{
                  backgroundColor:
                    activeUser?.ownedTeam?.primaryColor || "#10B981",
                }}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-semibold text-white">
                  <span className="truncate text-[11px] sm:text-xs">
                    {activeUser?.name || "Conta / Login"}
                  </span>
                  {activeUser?.ownedTeam && (
                    <span
                      className="hidden sm:inline-block shrink-0 rounded px-1.5 py-0.2 text-[10px] font-bold text-white"
                      style={{
                        backgroundColor: activeUser.ownedTeam.primaryColor,
                      }}
                    >
                      {activeUser.ownedTeam.shortName}
                    </span>
                  )}
                  {activeUser?.driver && (
                    <span className="hidden lg:inline-block shrink-0 font-mono text-[10px] text-slate-400">
                      #{activeUser.driver.number} {activeUser.driver.code}
                    </span>
                  )}
                </div>
                <div className="hidden sm:block text-[10px] text-slate-400">
                  Trocar Jogador Ativo
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </button>

            <button
              onClick={() => setRegisterModalOpen(true)}
              className="hidden sm:flex items-center gap-1.5 rounded-lg bg-motorsport-red px-3 py-2 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-red-700"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span>Novo Jogador</span>
            </button>

            <button
              onClick={() => {
                setDropdownOpen(false);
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

            {dropdownOpen && (
              <div className="fixed inset-x-3 top-14 sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 z-50 sm:w-80 rounded-xl border border-motorsport-border bg-[#10131C] p-3 shadow-2xl">
                <div className="mb-2 flex items-center justify-between border-b border-motorsport-border px-1 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>Jogadores Cadastrados</span>
                  <button
                    onClick={() => setDropdownOpen(false)}
                    className="text-slate-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                  {allUsers.length === 0 ? (
                    <div className="py-4 text-center text-xs text-slate-400">
                      Nenhum jogador cadastrado ainda.
                    </div>
                  ) : (
                    allUsers.map((u) => {
                      const isCurrent = u.id === activeUser?.id;
                      return (
                        <button
                          key={u.id}
                          onClick={() => handleSwitchUser(u.id)}
                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition ${
                            isCurrent
                              ? "bg-motorsport-red/20 border border-motorsport-red/40 text-white"
                              : "hover:bg-slate-800/70 text-slate-300"
                          }`}
                        >
                          <div className="truncate pr-2">
                            <div className="flex items-center gap-1.5 font-medium">
                              <UserCheck className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                              <span className="truncate">{u.name}</span>
                            </div>
                            <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                              {u.ownedTeam && u.driver
                                ? `Proprietário & Piloto (${u.ownedTeam.name})`
                                : u.ownedTeam
                                ? `Escuderia: ${u.ownedTeam.name} (${u.ownedTeam.status})`
                                : u.driver
                                ? `Piloto #${u.driver.number} (${u.driver.code})`
                                : "Jogador sem escuderia/piloto"}
                            </div>
                          </div>
                          {u.ownedTeam && (
                            <span
                              className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                              style={{
                                backgroundColor: u.ownedTeam.primaryColor,
                              }}
                            >
                              {u.ownedTeam.shortName}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
                <div className="mt-2 border-t border-motorsport-border pt-2">
                  <button
                    onClick={() => {
                      setDropdownOpen(false);
                      setRegisterModalOpen(true);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-motorsport-red py-2 text-xs font-bold uppercase text-white hover:bg-red-700"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>Criar Login / Entrar na Conta</span>
                  </button>
                </div>
              </div>
            )}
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
                      ? "bg-motorsport-red text-white shadow-sm"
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
              <button
                onClick={() => {
                  setMobileMenuOpen(false);
                  setRegisterModalOpen(true);
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-motorsport-red py-2.5 text-xs font-bold uppercase text-white hover:bg-red-700"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Criar Login / Entrar</span>
              </button>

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
          </div>
        )}
      </header>

      {/* Barra de Navegação Fixa Inferior Mobile (Bottom HUD) */}
      <div className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-motorsport-border/90 bg-[#08090E]/95 py-1.5 px-1 backdrop-blur-md md:hidden">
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
            setDropdownOpen(false);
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
                : "Acesse sua conta existente informando seu login e senha cadastrados."}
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
                    Nome do Jogador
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
                  {authMode === "register" ? "Criar Login" : "Login"}
                </label>
                <input
                  type="text"
                  required
                  value={newLogin}
                  onChange={(e) => setNewLogin(e.target.value)}
                  placeholder="Ex: enzo_f1"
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
    </>
  );
}
