"use client";

import React, { useEffect, useState } from "react";
import { Download, X, Smartphone, WifiOff, CheckCircle2, Share } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export function PWAProvider({ children }: { children: React.ReactNode }) {
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showPromptBanner, setShowPromptBanner] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showIOSTip, setShowIOSTip] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [backOnlineNotice, setBackOnlineNotice] = useState(false);

  useEffect(() => {
    // 1. Registro seguro do Service Worker
    if (
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      process.env.NODE_ENV === "production"
    ) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          // Checa por atualizações do SW periodicamente
          reg.onupdatefound = () => {
            const installing = reg.installing;
            if (installing) {
              installing.onstatechange = () => {
                if (
                  installing.state === "installed" &&
                  navigator.serviceWorker.controller
                ) {
                  // Nova versão disponível
                }
              };
            }
          };
        })
        .catch((err) => {
          console.warn("[PWA] Erro ao registrar Service Worker:", err);
        });
    }

    // 2. Monitor de Status Online / Offline
    function handleOnline() {
      setIsOffline(false);
      setBackOnlineNotice(true);
      setTimeout(() => setBackOnlineNotice(false), 3500);
    }
    function handleOffline() {
      setIsOffline(true);
    }

    if (typeof window !== "undefined") {
      setIsOffline(!navigator.onLine);
      window.addEventListener("online", handleOnline);
      window.addEventListener("offline", handleOffline);
    }

    // 3. Captura do evento de Instalação Nativa (Android, Chrome, Edge, PC)
    function handleBeforeInstallPrompt(e: Event) {
      e.preventDefault();
      const pwaEvent = e as BeforeInstallPromptEvent;
      setInstallPrompt(pwaEvent);

      // Checa se o usuário já dispensou recentemente (últimos 7 dias)
      const dismissedAt = localStorage.getItem("dpm_pwa_dismissed_at");
      if (dismissedAt) {
        const diffDays =
          (Date.now() - parseInt(dismissedAt, 10)) / (1000 * 60 * 60 * 24);
        if (diffDays < 7) return;
      }

      // Exibe após 3 segundos para não interromper o primeiro carregamento
      const timer = setTimeout(() => {
        setShowPromptBanner(true);
      }, 3000);

      return () => clearTimeout(timer);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // 4. Ouvinte de evento manual de instalação disparado pelo menu do usuário
    function handleManualInstallRequest() {
      if (installPrompt) {
        installPrompt.prompt();
      } else if (isAppleDevice && !isStandalone) {
        setShowIOSTip(true);
      } else {
        alert(
          "Para instalar o app: clique no menu do navegador (⋮) e escolha 'Instalar Diplomacia Motorsport' ou 'Adicionar à tela inicial'."
        );
      }
    }
    window.addEventListener("dpm-open-pwa-install", handleManualInstallRequest);

    // 5. Detecção de iOS Safari (que não suporta beforeinstallprompt mas suporta Web App nativo)
    const ua = window.navigator.userAgent;
    const isAppleDevice = /iPad|iPhone|iPod/.test(ua) && !(window as unknown as { MSStream?: unknown }).MSStream;
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone;

    if (isAppleDevice && !isStandalone) {
      setIsIOS(true);
      const iosDismissed = localStorage.getItem("dpm_ios_tip_dismissed");
      if (!iosDismissed) {
        const timer = setTimeout(() => {
          setShowIOSTip(true);
        }, 4000);
        return () => clearTimeout(timer);
      }
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt
      );
      window.removeEventListener(
        "dpm-open-pwa-install",
        handleManualInstallRequest
      );
    };
  }, []);

  async function handleInstallClick() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setShowPromptBanner(false);
        setInstallPrompt(null);
      }
    } catch (err) {
      console.warn("[PWA] Falha na instalação:", err);
    }
  }

  function handleDismiss() {
    setShowPromptBanner(false);
    localStorage.setItem("dpm_pwa_dismissed_at", Date.now().toString());
  }

  function handleDismissIOSTip() {
    setShowIOSTip(false);
    localStorage.setItem("dpm_ios_tip_dismissed", "true");
  }

  return (
    <>
      {/* Alerta de Status de Conexão (Offline / Online) */}
      {isOffline && (
        <div className="fixed top-0 inset-x-0 z-50 flex items-center justify-center gap-2 bg-red-600/95 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-lg backdrop-blur-md">
          <WifiOff className="h-4 w-4 animate-pulse" />
          <span>Modo Offline • Conexão perdida. A telemetria ao vivo sincronizará ao retornar.</span>
        </div>
      )}
      {backOnlineNotice && (
        <div className="fixed top-0 inset-x-0 z-50 flex items-center justify-center gap-2 bg-emerald-600/95 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white shadow-lg backdrop-blur-md">
          <CheckCircle2 className="h-4 w-4" />
          <span>Conexão restabelecida • Sistema operacional 100% online!</span>
        </div>
      )}

      {/* Banner Flutuante de Instalação do PWA (Android, Chrome, PC) */}
      {showPromptBanner && installPrompt && (
        <div className="fixed bottom-20 sm:bottom-6 right-3 left-3 sm:left-auto sm:right-6 z-50 sm:max-w-md animate-in fade-in slide-in-from-bottom-5 duration-300">
          <div className="relative overflow-hidden rounded-2xl border border-motorsport-red/40 bg-gradient-to-br from-[#141828] via-[#0E121E] to-[#08090E] p-4 text-white shadow-2xl backdrop-blur-xl">
            {/* Faixa decorativa vermelha */}
            <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-motorsport-red via-red-500 to-amber-500" />

            <div className="flex items-start gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black/60 shadow-inner">
                <img
                  src="/icons/icon-192.png"
                  alt="Diplomacia Motorsport"
                  className="h-10 w-10 rounded-lg object-contain"
                />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] font-bold uppercase tracking-widest text-red-400">
                    Aplicativo Oficial F1
                  </span>
                  <button
                    onClick={handleDismiss}
                    className="rounded-lg p-1 text-slate-400 hover:text-white"
                    title="Fechar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <h4 className="font-display text-sm font-black uppercase text-white">
                  Instalar Diplomacia Motorsport
                </h4>
                <p className="mt-0.5 text-xs text-slate-300 leading-relaxed">
                  Acesse suas corridas, garagem e carreira em tela cheia com 1 toque direto da tela inicial.
                </p>

                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={handleInstallClick}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-motorsport-red px-3.5 py-1.5 font-display text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-red-600/30 transition hover:bg-red-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Instalar App</span>
                  </button>
                  <button
                    onClick={handleDismiss}
                    className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/10"
                  >
                    Agora não
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dica de Instalação para iOS Safari */}
      {showIOSTip && isIOS && (
        <div className="fixed bottom-20 sm:bottom-6 right-3 left-3 sm:left-auto sm:right-6 z-50 sm:max-w-sm animate-in fade-in slide-in-from-bottom-5 duration-300">
          <div className="relative overflow-hidden rounded-2xl border border-motorsport-border bg-[#0F121E]/95 p-4 text-white shadow-2xl backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-motorsport-red" />
                <span className="font-display text-xs font-bold uppercase text-white">
                  Instalar no iPhone / iPad
                </span>
              </div>
              <button
                onClick={handleDismissIOSTip}
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-300 leading-relaxed">
              Para instalar como aplicativo nativo: toque no botão{" "}
              <strong className="text-white inline-flex items-center gap-1">
                <Share className="h-3 w-3 inline" /> Compartilhar
              </strong>{" "}
              do Safari e selecione{" "}
              <strong className="text-red-400">&ldquo;Adicionar à Tela de Início&rdquo;</strong>.
            </p>
          </div>
        </div>
      )}

      {children}
    </>
  );
}
