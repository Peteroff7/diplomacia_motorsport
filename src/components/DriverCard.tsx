"use client";

import React, { useRef, useState } from "react";
import { DriverRadarChart } from "@/components/DriverRadarChart";
import { getXpForNextLevel } from "@/engine/progression";
import {
  Camera,
  Trash2,
  Share2,
  Check,
  Trophy,
  Flag,
  Zap,
  Shield,
  Sparkles,
  Loader2,
} from "lucide-react";

export interface DriverCardData {
  id: string;
  name: string;
  code: string;
  number: number;
  nationality: string;
  avatarUrl?: string | null;
  level: number;
  xp: number;
  teamName: string;
  teamColor: string;
  teamShortName?: string;
  careerWins: number;
  careerPodiums: number;
  careerPoles: number;
  careerFastestLaps: number;
  careerPoints: number;
  careerRaces: number;
  attributes: {
    speed: number;
    control: number;
    consistency: number;
    overtaking: number;
    defense: number;
    tireManagement: number;
    overall: number;
  };
}

interface DriverCardProps {
  driver: DriverCardData;
  isOwner?: boolean;
  onAvatarUpdated?: (newUrl: string | null) => void;
  showShareButton?: boolean;
}

function getFlagEmoji(countryCode: string): string {
  if (!countryCode || countryCode.length !== 2) return "🏁";
  try {
    const codePoints = countryCode
      .toUpperCase()
      .split("")
      .map((char) => 127397 + char.charCodeAt(0));
    return String.fromCodePoint(...codePoints);
  } catch {
    return "🏁";
  }
}

export function DriverCard({
  driver,
  isOwner = false,
  onAvatarUpdated,
  showShareButton = true,
}: DriverCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [currentAvatar, setCurrentAvatar] = useState<string | null>(
    driver.avatarUrl || null
  );
  const [uploading, setUploading] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const nextLevelXp = getXpForNextLevel(driver.level);
  const xpPct = Math.min(100, Math.round((driver.xp / nextLevelXp) * 100));

  // Determina Tier com base no Overall
  const ovr = driver.attributes.overall;
  const tierConfig =
    ovr >= 90
      ? {
          name: "LENDÁRIO",
          badgeBg: "bg-gradient-to-r from-amber-500 to-yellow-600",
          text: "text-amber-300",
          border: "border-amber-400/50",
          glow: "shadow-[0_0_20px_rgba(245,158,11,0.25)]",
        }
      : ovr >= 80
      ? {
          name: "ELITE",
          badgeBg: "bg-gradient-to-r from-purple-500 to-indigo-600",
          text: "text-purple-300",
          border: "border-purple-400/50",
          glow: "shadow-[0_0_20px_rgba(168,85,247,0.25)]",
        }
      : ovr >= 70
      ? {
          name: "PRO",
          badgeBg: "bg-gradient-to-r from-sky-500 to-blue-600",
          text: "text-sky-300",
          border: "border-sky-400/50",
          glow: "shadow-[0_0_20px_rgba(14,165,233,0.25)]",
        }
      : {
          name: "ROOKIE",
          badgeBg: "bg-gradient-to-r from-emerald-500 to-teal-600",
          text: "text-emerald-300",
          border: "border-emerald-400/50",
          glow: "shadow-[0_0_20px_rgba(16,185,129,0.2)]",
        };

  /**
   * Compactador ultraleve Client-Side:
   * Recorta centralizado em quadrado 256x256 e comprime para WebP (0.82)
   * Resultando em apenas ~10 a 15 KB (0 impacto em egress).
   */
  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setErrorMsg(null);
    setUploading(true);

    try {
      const reader = new FileReader();
      const readPromise = new Promise<string>((resolve, reject) => {
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
      });
      reader.readAsDataURL(file);
      const rawDataUrl = await readPromise;

      const img = new Image();
      const loadPromise = new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = reject;
      });
      img.src = rawDataUrl;
      await loadPromise;

      const canvas = document.createElement("canvas");
      const targetSize = 256;
      canvas.width = targetSize;
      canvas.height = targetSize;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context indisponível");

      // Recorte centralizado proporcional (cover)
      const minDim = Math.min(img.width, img.height);
      const sx = (img.width - minDim) / 2;
      const sy = (img.height - minDim) / 2;

      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, targetSize, targetSize);

      let compressedDataUrl = canvas.toDataURL("image/webp", 0.82);
      if (!compressedDataUrl.startsWith("data:image/webp")) {
        compressedDataUrl = canvas.toDataURL("image/jpeg", 0.82);
      }

      // Envia para o backend salvar no User e Driver
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_AVATAR",
          avatarUrl: compressedDataUrl,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao salvar foto de perfil.");
      }

      setCurrentAvatar(compressedDataUrl);
      if (onAvatarUpdated) onAvatarUpdated(compressedDataUrl);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao processar imagem";
      setErrorMsg(msg);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleRemoveAvatar() {
    if (!confirm("Deseja realmente remover sua foto de perfil?")) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_AVATAR",
          avatarUrl: null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erro ao remover foto");

      setCurrentAvatar(null);
      if (onAvatarUpdated) onAvatarUpdated(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao remover foto";
      setErrorMsg(msg);
    } finally {
      setUploading(false);
    }
  }

  async function handleShare() {
    const url = `${window.location.origin}/drivers/${driver.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Card Oficial: ${driver.name} (#${driver.number})`,
          text: `Confira o Card Oficial e atributos de ${driver.name} no Diplomacia Motorsport!`,
          url,
        });
        return;
      } catch {
        // Fallback para cópia
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopyFeedback(true);
      setTimeout(() => setCopyFeedback(false), 2500);
    } catch {
      // Ignora erro de clipboard se bloqueado
    }
  }

  return (
    <div
      className={`relative overflow-hidden rounded-3xl border ${tierConfig.border} bg-gradient-to-b from-[#101422] via-[#0B0E17] to-[#07090F] p-6 text-white shadow-2xl ${tierConfig.glow} transition-all`}
    >
      {/* Faixa superior com a cor da equipe */}
      <div
        className="absolute inset-x-0 top-0 h-2.5 shadow-md"
        style={{
          background: `linear-gradient(90deg, ${driver.teamColor}, #ffffff 95%)`,
        }}
      />

      {/* Cabeçalho do Card */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4 pt-1">
        <div className="flex items-center gap-3">
          <span className="font-display text-4xl font-black tracking-tighter text-white">
            #{driver.number}
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-black uppercase tracking-wider text-slate-300">
                {driver.code}
              </span>
              <span
                className="text-lg"
                title={`Nacionalidade: ${driver.nationality}`}
              >
                {getFlagEmoji(driver.nationality)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: driver.teamColor }}
              />
              <span className="font-medium">{driver.teamName}</span>
            </div>
          </div>
        </div>

        {/* Badge de Overall + Tier */}
        <div className="flex items-center gap-2">
          <div className="flex flex-col items-end">
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[9px] font-black uppercase tracking-widest text-white shadow-sm ${tierConfig.badgeBg}`}
            >
              {tierConfig.name}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-slate-400">
              Nível {driver.level}
            </span>
          </div>
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-white/20 bg-black/60 font-display text-2xl font-black text-white shadow-inner">
            {ovr}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="mt-3 rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-center text-xs text-red-300">
          {errorMsg}
        </div>
      )}

      {/* Corpo do Card: Foto do Piloto + Info Principal */}
      <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12 md:items-center">
        {/* Foto do Piloto com Uploader embutido */}
        <div className="flex flex-col items-center justify-center md:col-span-5">
          <div className="relative group">
            <div
              className="relative flex h-36 w-36 items-center justify-center overflow-hidden rounded-2xl border-2 bg-gradient-to-br from-slate-800 to-black shadow-2xl transition group-hover:border-white/50"
              style={{ borderColor: driver.teamColor }}
            >
              {currentAvatar ? (
                <img
                  src={currentAvatar}
                  alt={driver.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400">
                  <span className="font-display text-4xl font-black text-slate-300">
                    {driver.code}
                  </span>
                  <span className="mt-1 text-[10px] uppercase tracking-wider text-slate-400">
                    Sem Foto
                  </span>
                </div>
              )}

              {uploading && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/75">
                  <Loader2 className="h-6 w-6 animate-spin text-white" />
                </div>
              )}
            </div>

            {/* Controles de Foto para o Dono da Conta */}
            {isOwner && !uploading && (
              <div className="mt-2.5 flex items-center justify-center gap-2">
                <input
                  type="file"
                  ref={fileInputRef}
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/90 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-slate-700 hover:text-white"
                  title="Alterar foto (comprimida automaticamente em WebP leve)"
                >
                  <Camera className="h-3 w-3" />
                  <span>{currentAvatar ? "Trocar" : "Adicionar Foto"}</span>
                </button>
                {currentAvatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="inline-flex items-center rounded-lg border border-red-500/30 bg-red-500/10 p-1 text-red-400 transition hover:bg-red-500/20"
                    title="Remover foto"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          <h2 className="mt-3 text-center font-display text-xl font-black uppercase text-white">
            {driver.name}
          </h2>
          <span className="font-mono text-xs uppercase tracking-widest text-slate-400">
            {driver.teamName}
          </span>
        </div>

        {/* Radar Pentágono Oficial de Atributos */}
        <div className="flex flex-col items-center justify-center md:col-span-7">
          <div className="rounded-2xl border border-white/5 bg-[#060810]/70 p-3 w-full flex flex-col items-center">
            <span className="mb-1 font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Pentágono de Performance
            </span>
            <DriverRadarChart
              speed={driver.attributes.speed}
              control={driver.attributes.control}
              consistency={driver.attributes.consistency}
              overtaking={driver.attributes.overtaking}
              defense={driver.attributes.defense}
              tireManagement={driver.attributes.tireManagement}
              color={driver.teamColor}
              size={240}
            />
          </div>
        </div>
      </div>

      {/* Estatísticas de Carreira em Linha */}
      <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl border border-white/10 bg-black/40 p-3 sm:grid-cols-6 text-center">
        <div>
          <div className="text-[9px] uppercase tracking-wider text-slate-400">
            GPs
          </div>
          <div className="font-mono text-base font-black text-white">
            {driver.careerRaces}
          </div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-wider text-slate-400">
            Vitórias
          </div>
          <div className="font-mono text-base font-black text-amber-400">
            {driver.careerWins}
          </div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-wider text-slate-400">
            Pódios
          </div>
          <div className="font-mono text-base font-black text-white">
            {driver.careerPodiums}
          </div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-wider text-slate-400">
            Poles
          </div>
          <div className="font-mono text-base font-black text-white">
            {driver.careerPoles}
          </div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-wider text-slate-400">
            M. Voltas
          </div>
          <div className="font-mono text-base font-black text-purple-400">
            {driver.careerFastestLaps}
          </div>
        </div>
        <div>
          <div className="text-[9px] uppercase tracking-wider text-slate-400">
            Pontos
          </div>
          <div className="font-mono text-base font-black text-emerald-400">
            {driver.careerPoints}
          </div>
        </div>
      </div>

      {/* Barra de XP e Botão de Compartilhar */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
        <div className="flex-1 min-w-[200px]">
          <div className="mb-1 flex items-center justify-between text-[10px]">
            <span className="font-bold uppercase text-slate-400">
              Progresso Nível {driver.level}
            </span>
            <span className="font-mono font-bold text-emerald-400">
              {driver.xp} / {nextLevelXp} XP ({xpPct}%)
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-400"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>

        {showShareButton && (
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-1.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-white/15"
          >
            {copyFeedback ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-emerald-400">Link Copiado!</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5 text-slate-300" />
                <span>Compartilhar Card</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

