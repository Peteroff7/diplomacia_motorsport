import React from "react";
import { SponsorBanner, SponsorSlot } from "@/lib/sponsor-types";
import { Award, ExternalLink } from "lucide-react";

interface SponsorBannerDisplayProps {
  sponsors: SponsorBanner[];
  slot: SponsorSlot;
  showPlaceholderWhenEmpty?: boolean;
  placeholderTitle?: string;
  compact?: boolean;
}

export function SponsorBannerDisplay({
  sponsors,
  slot,
  showPlaceholderWhenEmpty = true,
  placeholderTitle = "Espaço Oficial de Patrocínio • Diplomacia Motorsport",
  compact = false,
}: SponsorBannerDisplayProps) {
  const slotSponsors = sponsors.filter((s) => s.slot === slot);

  if (slotSponsors.length === 0) {
    if (!showPlaceholderWhenEmpty) return null;

    return (
      <div className="relative overflow-hidden rounded-2xl border border-dashed border-motorsport-border/80 bg-gradient-to-r from-[#0B0E17] via-[#101422] to-[#0B0E17] px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400">
              <Award className="h-4 w-4" />
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                Parceiro Oficial da Temporada
              </div>
              <div className="font-display text-xs sm:text-sm font-bold uppercase text-slate-300">
                {placeholderTitle}
              </div>
            </div>
          </div>
          <span className="rounded-full border border-slate-700/80 bg-[#08090E] px-3 py-1 font-mono text-[10px] uppercase tracking-wider text-slate-400">
            Espaço Publicitário Oficial
          </span>
        </div>
      </div>
    );
  }

  // Modo Régua de Patrocinadores (ex: Rodapé Global ou múltiplos parceiros lado a lado)
  if (slot === "GLOBAL_PARTNERS") {
    return (
      <div className="rounded-2xl border border-motorsport-border bg-[#0B0E17]/90 p-5">
        <div className="mb-3 flex items-center justify-center gap-2 text-center">
          <Award className="h-3.5 w-3.5 text-amber-400" />
          <span className="font-display text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Patrocinadores & Parceiros Oficiais — Diplomacia Motorsport
          </span>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 items-center">
          {slotSponsors.map((sp) => {
            const content = (
              <div className="group relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-motorsport-border/80 bg-[#08090E] p-3 transition hover:border-amber-500/50">
                <div className="relative flex h-20 w-full items-center justify-center overflow-hidden rounded-lg bg-black/40">
                  <img
                    src={sp.imageUrl}
                    alt={sp.name}
                    className="max-h-full max-w-full object-contain transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="mt-2 flex w-full items-center justify-between gap-2 px-1">
                  <span className="truncate font-display text-[11px] font-bold uppercase text-white">
                    {sp.name}
                  </span>
                  {sp.targetUrl && (
                    <ExternalLink className="h-3 w-3 shrink-0 text-slate-400 group-hover:text-amber-400" />
                  )}
                </div>
                {sp.tagline && (
                  <p className="mt-0.5 w-full truncate px-1 text-[10px] text-slate-400">
                    {sp.tagline}
                  </p>
                )}
              </div>
            );

            return sp.targetUrl ? (
              <a
                key={sp.id}
                href={sp.targetUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {content}
              </a>
            ) : (
              <div key={sp.id}>{content}</div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      className={`grid gap-4 ${
        slotSponsors.length > 1 ? "md:grid-cols-2" : "grid-cols-1"
      }`}
    >
      {slotSponsors.map((sp) => {
        const bannerCard = (
          <div className="group relative overflow-hidden rounded-2xl border border-motorsport-border bg-motorsport-surface shadow-xl transition hover:border-amber-500/50">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-motorsport-border/80 bg-[#08090E] px-4 py-2">
              <div className="flex items-center gap-2">
                <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-widest text-amber-300 border border-amber-500/30">
                  Patrocinador Oficial
                </span>
                <span className="font-display text-xs font-bold uppercase text-white">
                  {sp.name}
                </span>
                {sp.tagline && (
                  <span className="hidden sm:inline text-xs text-slate-400">
                    • {sp.tagline}
                  </span>
                )}
              </div>
              {sp.targetUrl && (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase text-amber-400 group-hover:underline">
                  <span>Visitar Parceiro</span>
                  <ExternalLink className="h-3 w-3" />
                </span>
              )}
            </div>

            <div
              className={`relative w-full overflow-hidden bg-[#06070B] ${
                compact ? "h-28 sm:h-36" : "h-36 sm:h-48 md:h-56"
              }`}
            >
              <img
                src={sp.imageUrl}
                alt={sp.name}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
            </div>
          </div>
        );

        return sp.targetUrl ? (
          <a
            key={sp.id}
            href={sp.targetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="block"
          >
            {bannerCard}
          </a>
        ) : (
          <div key={sp.id}>{bannerCard}</div>
        );
      })}
    </div>
  );
}

