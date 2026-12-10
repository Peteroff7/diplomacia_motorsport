"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { invalidatePersistentCache } from "@/lib/persistent-cache";
import { getTeamFontColorHex } from "@/lib/car-visuals";
import {
  formatBrazilDateTime,
  toBrazilDatetimeLocal,
  parseBrazilDatetimeLocal,
} from "@/lib/timezone";
import {
  SponsorBanner,
  SponsorSlot,
  SPONSOR_SLOT_LABELS,
  SPONSOR_SLOT_GUIDES,
} from "@/lib/sponsor-types";
import {
  Settings,
  Flag,
  ShieldAlert,
  FileText,
  CheckCircle2,
  AlertTriangle,
  PlusCircle,
  Radio,
  Shield,
  LogOut,
  DollarSign,
  XCircle,
  Calendar,
  Clock,
  Trash2,
  Edit2,
  Image as ImageIcon,
  Save,
  X,
  Bell,
  Send,
  Upload,
  Link as LinkIcon,
  Info,
  FileImage,
  Check,
  HelpCircle,
  Maximize2,
  ExternalLink,
  Award,
  Users,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Search,
  Lock,
  RefreshCw,
  UserPlus,
} from "lucide-react";

interface AdminTeamRequestRow {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl?: string | null;
  status: string;
  rejectionReason: string | null;
  requestedCarModel: string;
  requestedJoinAsDriver: boolean;
  allowSingleDriverException: boolean;
  ownerName: string;
  budget?: number;
  titularDriversCount: number;
  sponsorName?: string | null;
  sponsorLogoUrl?: string | null;
  sponsorTagline?: string | null;
  sponsorTargetUrl?: string | null;
  createdAt: string;
}

interface AdminRaceRow {
  id: string;
  roundNumber: number;
  name: string;
  circuitName: string;
  weather: string;
  status: string;
  scheduledAt: string;
}

interface AdminDriverOption {
  id: string;
  name: string;
  code: string;
  number: number;
  teamName: string;
  availablePoints?: number;
  level?: number;
  userId?: string | null;
  userName?: string | null;
  userEmail?: string | null;
  isTitular?: boolean;
  teamId?: string | null;
}

interface AdminCircuitOption {
  id: string;
  name: string;
  country: string;
  imageUrl?: string | null;
  city?: string;
}

interface AuditLogRow {
  id: string;
  adminName: string;
  actionType: string;
  targetEntity: string;
  summary: string;
  reason: string;
  previousState?: string | null;
  newState?: string | null;
  createdAt: string;
}

interface AdminUserRow {
  id: string;
  name: string;
  email?: string;
  role: string;
  password?: string | null;
  driverId?: string | null;
  driverName?: string | null;
  teamName?: string | null;
}

interface AdminClientProps {
  staffRole?: "ADMIN" | "EDITOR";
  staffName?: string;
  season: {
    id: string;
    name: string;
    registrationOpen: boolean;
    maxTeams: number;
    teamCreationCost: number;
    maxDevPointsPerTeam: number;
    maxAttrPointsPerDriver: number;
    regulationSummary: string;
  };
  teamRequests: AdminTeamRequestRow[];
  races: AdminRaceRow[];
  drivers: AdminDriverOption[];
  circuits: AdminCircuitOption[];
  sponsors?: SponsorBanner[];
  users?: AdminUserRow[];
  auditLogs: AuditLogRow[];
}

export function AdminClient({
  staffRole = "ADMIN",
  staffName = "Administração Oficial",
  season,
  teamRequests,
  races,
  drivers,
  circuits,
  sponsors = [],
  users = [],
  auditLogs,
}: AdminClientProps) {
  const router = useRouter();
  const isAdmin = staffRole === "ADMIN";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Estado de Criação de Conta de Editor (Exclusivo Admin)
  const [editorNameInput, setEditorNameInput] = useState("");
  const [editorLoginInput, setEditorLoginInput] = useState("");
  const [editorPasswordInput, setEditorPasswordInput] = useState("");

  // Estado de Recuperação e Redefinição de Senhas de Jogadores (Exclusivo Admin)
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [revealedPasswords, setRevealedPasswords] = useState<Record<string, boolean>>({});
  const [resettingUserId, setResettingUserId] = useState<string | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState("");
  const [resetPasswordReason, setResetPasswordReason] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lastResetFeedback, setLastResetFeedback] = useState<{
    userName: string;
    login: string;
    newPass: string;
  } | null>(null);

  function generateRandomPassword() {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    let rand = "";
    for (let i = 0; i < 6; i++) {
      rand += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return `dpm-${rand}`;
  }

  function handleStartPasswordReset(user: AdminUserRow) {
    if (resettingUserId === user.id) {
      setResettingUserId(null);
      return;
    }
    setResettingUserId(user.id);
    setResetPasswordInput(generateRandomPassword());
    setResetPasswordReason("Recuperação de senha solicitada pelo jogador");
  }

  async function copyText(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2500);
    } catch {
      // ignore
    }
  }

  async function handleConfirmPasswordReset(e: React.FormEvent, targetUser: AdminUserRow) {
    e.preventDefault();
    const cleanPass = resetPasswordInput.trim();
    if (cleanPass.length < 4) {
      setError("A senha deve possuir pelo menos 4 caracteres.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RESET_USER_PASSWORD",
          userId: targetUser.id,
          newPassword: cleanPass,
          reason: resetPasswordReason.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao redefinir senha do usuário.");
      } else {
        setSuccess(`Senha de ${targetUser.name} redefinida com sucesso para '${cleanPass}'!`);
        setLastResetFeedback({
          userName: targetUser.name,
          login: targetUser.email || targetUser.name,
          newPass: cleanPass,
        });
        setResettingUserId(null);
        await invalidatePersistentCache();
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  // Estado de Justificativa de Rejeição de Escuderia
  const [rejectingTeamId, setRejectingTeamId] = useState<string | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState("");

  // Estado de Transferência de Dono da Escuderia
  const [transferringTeamId, setTransferringTeamId] = useState<string | null>(null);
  const [selectedNewOwnerId, setSelectedNewOwnerId] = useState("");

  // Estado de Punição / Correção Auditada
  const [penaltyRaceId, setPenaltyRaceId] = useState(races[0]?.id || "");
  const [penaltyDriverId, setPenaltyDriverId] = useState(drivers[0]?.id || "");
  const [penaltySeconds, setPenaltySeconds] = useState("5");
  const [disqualify, setDisqualify] = useState(false);
  const [penaltyReason, setPenaltyReason] = useState("");

  // Estado de Suspensão de Prova
  const [suspendRaceId, setSuspendRaceId] = useState(races[0]?.id || "");
  const [suspendReason, setSuspendReason] = useState("");

  // Estado de Regulamento, Vagas e Taxa de Criação Configurável
  const [regOpen, setRegOpen] = useState(season.registrationOpen);
  const [maxTeams, setMaxTeams] = useState(String(season.maxTeams));
  const [teamCreationCost, setTeamCreationCost] = useState(
    String(season.teamCreationCost)
  );
  const [maxDevPts, setMaxDevPts] = useState(
    String(season.maxDevPointsPerTeam)
  );
  const [maxAttrPts, setMaxAttrPts] = useState(
    String(season.maxAttrPointsPerDriver)
  );
  const [regSummary, setRegSummary] = useState(season.regulationSummary);

  // Estado de Nova Etapa no Calendário
  const [newRaceName, setNewRaceName] = useState("");
  const [newRaceRoundNumber, setNewRaceRoundNumber] = useState<string>("");
  const [newRaceCircuitId, setNewRaceCircuitId] = useState(
    circuits[0]?.id || ""
  );
  const [newRaceWeather, setNewRaceWeather] = useState("DRY");
  const [newRaceScheduledAt, setNewRaceScheduledAt] = useState("");

  // Estado de Edição de Corrida Existente
  const [editingRaceId, setEditingRaceId] = useState<string | null>(null);
  const [editRaceName, setEditRaceName] = useState("");
  const [editRaceScheduledAt, setEditRaceScheduledAt] = useState("");
  const [editRaceWeather, setEditRaceWeather] = useState("DRY");
  const [editRaceResetToScheduled, setEditRaceResetToScheduled] = useState(false);

  // Estado de Capa de Pistas / Circuitos
  const [selectedCircuitForImage, setSelectedCircuitForImage] = useState(
    circuits[0]?.id || ""
  );
  const [circuitImageUrlInput, setCircuitImageUrlInput] = useState(
    circuits[0]?.imageUrl || ""
  );

  // Estado de Restituição / Ajuste de Dinheiro de Escuderia e Pontos de Piloto
  const [budgetTeamId, setBudgetTeamId] = useState(teamRequests[0]?.id || "");
  const [budgetMode, setBudgetMode] = useState<"ADD" | "SET">("ADD");
  const [budgetAmount, setBudgetAmount] = useState("1000000");
  const [budgetReason, setBudgetReason] = useState("");

  const [pointsDriverId, setPointsDriverId] = useState(drivers[0]?.id || "");
  const [pointsMode, setPointsMode] = useState<"ADD" | "SET">("ADD");
  const [pointsAmount, setPointsAmount] = useState("2");
  const [pointsReason, setPointsReason] = useState("");

  // Estado de Vínculo de Piloto a Conta de Usuário
  const [linkDriverId, setLinkDriverId] = useState(drivers[0]?.id || "");
  const [linkUserId, setLinkUserId] = useState(drivers[0]?.userId || "");

  // Estado do Modal de Gerenciamento de Grid de Largada (Admin)
  const [gridModalRace, setGridModalRace] = useState<{
    id: string;
    name: string;
    roundNumber: number;
  } | null>(null);
  const [gridLoading, setGridLoading] = useState(false);
  const [gridCurrentEntries, setGridCurrentEntries] = useState<
    Array<{
      position: number;
      driverId: string;
      driverName: string;
      driverCode: string;
      driverNumber: number;
      teamName: string;
      teamColor: string;
      qualyTimeMs: number;
    }>
  >([]);
  const [gridCandidates, setGridCandidates] = useState<
    Array<{
      id: string;
      name: string;
      code: string;
      number: number;
      isTitular: boolean;
      teamId?: string;
      teamName: string;
      teamShortName: string;
      teamStatus: string;
      teamColor: string;
      isOwner: boolean;
      ownerName?: string;
    }>
  >([]);

  async function loadGridModal(race: {
    id: string;
    name: string;
    roundNumber: number;
  }) {
    setGridModalRace(race);
    setGridLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "GET_RACE_GRID", raceId: race.id }),
      });
      const data = await res.json();
      if (res.ok) {
        setGridCurrentEntries(data.currentGrid || []);
        setGridCandidates(data.candidateDrivers || []);
      } else {
        alert(data.error || "Falha ao carregar grid da etapa.");
      }
    } catch {
      alert("Erro ao conectar à API de administração.");
    } finally {
      setGridLoading(false);
    }
  }

  async function handleRemoveDriverFromModal(
    driverId: string,
    driverName: string,
    isOwner?: boolean
  ) {
    if (!gridModalRace) return;
    let unsetTitular = false;
    if (isOwner) {
      const resp = window.confirm(
        `ATENÇÃO: O perfil de ${driverName} pertence ao Chefe de Escuderia!\n\nDeseja remover este piloto do grid de largada?\n\nClique em OK para prosseguir com a remoção do grid.`
      );
      if (!resp) return;
      unsetTitular = window.confirm(
        `Deseja também desmarcar ${driverName} como piloto titular da sua equipe para que a vaga fique livre para outros pilotos e ele atue apenas como Dono/Chefe?`
      );
    } else {
      const confirmed = window.confirm(
        `Deseja realmente remover o piloto ${driverName} do grid de largada da etapa #${gridModalRace.roundNumber} (${gridModalRace.name})?\n\nAs posições dos demais pilotos serão reordenadas automaticamente.`
      );
      if (!confirmed) return;
    }

    setGridLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REMOVE_DRIVER_FROM_GRID",
          raceId: gridModalRace.id,
          driverId,
          unsetTitular,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setGridCurrentEntries(data.qualifying || []);
        await loadGridModal(gridModalRace);
        router.refresh();
      } else {
        alert(data.error || "Falha ao remover piloto do grid.");
      }
    } finally {
      setGridLoading(false);
    }
  }

  async function handleAddDriverToModal(driverId: string, driverName: string) {
    if (!gridModalRace) return;
    setGridLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADD_DRIVERS_TO_GRID",
          raceId: gridModalRace.id,
          driverId,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setGridCurrentEntries(data.qualifying || []);
        await loadGridModal(gridModalRace);
        router.refresh();
      } else {
        alert(data.error || "Falha ao adicionar piloto ao grid.");
      }
    } finally {
      setGridLoading(false);
    }
  }

  async function handleAddAllEligibleToModal() {
    if (!gridModalRace) return;
    setGridLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADD_DRIVERS_TO_GRID",
          raceId: gridModalRace.id,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setGridCurrentEntries(data.qualifying || []);
        await loadGridModal(gridModalRace);
        router.refresh();
      } else {
        alert(data.error || "Falha ao adicionar pilotos ao grid.");
      }
    } finally {
      setGridLoading(false);
    }
  }

  async function handleLinkDriverUser(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LINK_DRIVER_USER",
          driverId: linkDriverId,
          targetUserId: linkUserId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro ao vincular piloto.");
      } else {
        setSuccess(data.message || "Vínculo atualizado com sucesso!");
        router.refresh();
      }
    } catch {
      setError("Erro de rede ao vincular piloto.");
    } finally {
      setLoading(false);
    }
  }

  // Estado de Banners de Patrocinadores
  const [sponsorName, setSponsorName] = useState("");
  const [sponsorSlot, setSponsorSlot] = useState<SponsorSlot>("HOME_MAIN");
  const [sponsorImageUrl, setSponsorImageUrl] = useState("");
  const [sponsorTagline, setSponsorTagline] = useState("");
  const [sponsorTargetUrl, setSponsorTargetUrl] = useState("");
  const [sponsorImageSource, setSponsorImageSource] = useState<"UPLOAD" | "URL">("UPLOAD");
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [uploadedFileSize, setUploadedFileSize] = useState("");
  const [uploadedDimensions, setUploadedDimensions] = useState("");
  const [isProcessingImage, setIsProcessingImage] = useState(false);
  const [showDimensionGuide, setShowDimensionGuide] = useState(false);

  function formatFileSize(bytes: number): string {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  }

  function handleSponsorFileChange(file: File) {
    if (!file) return;
    setIsProcessingImage(true);
    setUploadedFileName(file.name);
    setUploadedFileSize(formatFileSize(file.size));

    if (file.type === "image/svg+xml") {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = (e.target?.result as string) || "";
        setSponsorImageUrl(result);
        setUploadedDimensions("Vetor SVG (Escalável)");
        setIsProcessingImage(false);
      };
      reader.onerror = () => setIsProcessingImage(false);
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const rawDataUrl = (e.target?.result as string) || "";
      const img = new Image();
      img.onload = () => {
        const origW = img.width;
        const origH = img.height;
        setUploadedDimensions(`${origW} × ${origH} px`);

        // Otimização inteligente: redimensiona banners horizontais para máx. 1200px mantendo proporção,
        // sem ampliar imagens menores, preservando transparência em WebP (qualidade ~0.82)
        const MAX_W = 1200;
        const MAX_H = 675;
        let targetW = origW;
        let targetH = origH;

        if (targetW > MAX_W || targetH > MAX_H) {
          const ratio = Math.min(MAX_W / targetW, MAX_H / targetH);
          targetW = Math.max(1, Math.round(targetW * ratio));
          targetH = Math.max(1, Math.round(targetH * ratio));
        }

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const webpData = canvas.toDataURL("image/webp", 0.82);
          const optimizedData = webpData.startsWith("data:image/webp")
            ? webpData
            : canvas.toDataURL(
                file.type === "image/png" ? "image/png" : "image/jpeg",
                0.82
              );
          setSponsorImageUrl(optimizedData);
        } else {
          setSponsorImageUrl(rawDataUrl);
        }
        setIsProcessingImage(false);
      };
      img.onerror = () => {
        setSponsorImageUrl(rawDataUrl);
        setIsProcessingImage(false);
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => setIsProcessingImage(false);
    reader.readAsDataURL(file);
  }

  function clearSponsorImage() {
    setSponsorImageUrl("");
    setUploadedFileName("");
    setUploadedFileSize("");
    setUploadedDimensions("");
  }

  // Estado do Painel "Patrocinadores das Equipes" (Exclusivo ADMIN)
  const approvedTeams = teamRequests.filter((t) => t.status === "APPROVED");
  const [selectedTeamForSponsor, setSelectedTeamForSponsor] = useState(
    approvedTeams[0]?.id || ""
  );
  const [teamSponsorName, setTeamSponsorName] = useState(
    approvedTeams[0]?.sponsorName || ""
  );
  const [teamSponsorLogoUrl, setTeamSponsorLogoUrl] = useState(
    approvedTeams[0]?.sponsorLogoUrl || ""
  );
  const [teamSponsorTagline, setTeamSponsorTagline] = useState(
    approvedTeams[0]?.sponsorTagline || ""
  );
  const [teamSponsorTargetUrl, setTeamSponsorTargetUrl] = useState(
    approvedTeams[0]?.sponsorTargetUrl || ""
  );
  const [teamSponsorImageSource, setTeamSponsorImageSource] = useState<"UPLOAD" | "URL">("UPLOAD");
  const [teamSponsorFileName, setTeamSponsorFileName] = useState("");
  const [teamSponsorFileSize, setTeamSponsorFileSize] = useState("");
  const [teamSponsorDimensions, setTeamSponsorDimensions] = useState("");
  const [isProcessingTeamSponsorImage, setIsProcessingTeamSponsorImage] = useState(false);

  function handleSelectTeamForSponsor(tId: string) {
    setSelectedTeamForSponsor(tId);
    const targetTeam = teamRequests.find((t) => t.id === tId);
    if (targetTeam) {
      setTeamSponsorName(targetTeam.sponsorName || "");
      setTeamSponsorLogoUrl(targetTeam.sponsorLogoUrl || "");
      setTeamSponsorTagline(targetTeam.sponsorTagline || "");
      setTeamSponsorTargetUrl(targetTeam.sponsorTargetUrl || "");
      setTeamSponsorFileName("");
      setTeamSponsorFileSize("");
      setTeamSponsorDimensions("");
    }
  }

  function handleTeamSponsorFileChange(file: File) {
    if (!file) return;
    setIsProcessingTeamSponsorImage(true);
    setTeamSponsorFileName(file.name);
    setTeamSponsorFileSize(formatFileSize(file.size));

    if (file.type === "image/svg+xml") {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = (e.target?.result as string) || "";
        setTeamSponsorLogoUrl(result);
        setTeamSponsorDimensions("Vetor SVG (Escalável)");
        setIsProcessingTeamSponsorImage(false);
      };
      reader.onerror = () => setIsProcessingTeamSponsorImage(false);
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const rawDataUrl = (e.target?.result as string) || "";
      const img = new Image();
      img.onload = () => {
        const origW = img.width;
        const origH = img.height;
        setTeamSponsorDimensions(`${origW} × ${origH} px`);

        // Otimização inteligente: redimensiona logos de equipes para máx. 800px mantendo proporção,
        // sem ampliar imagens menores, preservando transparência em WebP (qualidade ~0.82)
        const MAX_W = 800;
        const MAX_H = 600;
        let targetW = origW;
        let targetH = origH;

        if (targetW > MAX_W || targetH > MAX_H) {
          const ratio = Math.min(MAX_W / targetW, MAX_H / targetH);
          targetW = Math.max(1, Math.round(targetW * ratio));
          targetH = Math.max(1, Math.round(targetH * ratio));
        }

        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const webpData = canvas.toDataURL("image/webp", 0.82);
          const optimizedData = webpData.startsWith("data:image/webp")
            ? webpData
            : canvas.toDataURL(
                file.type === "image/png" ? "image/png" : "image/jpeg",
                0.82
              );
          setTeamSponsorLogoUrl(optimizedData);
        } else {
          setTeamSponsorLogoUrl(rawDataUrl);
        }
        setIsProcessingTeamSponsorImage(false);
      };
      img.onerror = () => {
        setTeamSponsorLogoUrl(rawDataUrl);
        setIsProcessingTeamSponsorImage(false);
      };
      img.src = rawDataUrl;
    };
    reader.onerror = () => setIsProcessingTeamSponsorImage(false);
    reader.readAsDataURL(file);
  }

  function clearTeamSponsorImage() {
    setTeamSponsorLogoUrl("");
    setTeamSponsorFileName("");
    setTeamSponsorFileSize("");
    setTeamSponsorDimensions("");
  }

  // Estado para Comunicado Geral (Notificação de Pista / Treino / Corrida)
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastSending, setBroadcastSending] = useState(false);

  async function callAdminApi(payload: Record<string, unknown>, okMsg: string) {
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Falha na operação administrativa.");
      } else {
        setSuccess(okMsg);
        await invalidatePersistentCache();
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleAdminLogout() {
    setLoading(true);
    try {
      await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ADMIN_LOGOUT",
          clearUserSession: staffRole === "EDITOR",
        }),
      });
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Cabeçalho */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-amber-400">
              {isAdmin
                ? "Federação Automobilística • Direção de Prova & Auditoria"
                : "Federação Automobilística • Painel de Edição Oficial"}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                isAdmin
                  ? "border border-amber-500/40 bg-amber-500/15 text-amber-300"
                  : "border border-purple-500/40 bg-purple-500/15 text-purple-300"
              }`}
            >
              Rule: {isAdmin ? "ADMIN" : "EDITOR"}
            </span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-black uppercase text-white">
            {isAdmin
              ? "Painel Administrativo do Campeonato"
              : "Painel do Editor do Campeonato"}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Autenticado como <strong>{staffName}</strong>.{" "}
            {isAdmin
              ? "Gerencie solicitações de escuderias, recursos financeiros/XP, corridas, patrocinadores e regulamento."
              : "Gerencie imagens de capa das pistas, calendário de etapas, patrocinadores e comunicados de pista."}
          </p>
        </div>

        <button
          onClick={handleAdminLogout}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/15 px-4 py-2 text-xs font-bold uppercase text-red-300 hover:bg-red-500/25"
        >
          <LogOut className="h-4 w-4" />
          <span>Encerrar Sessão {isAdmin ? "Admin" : "Editor"}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{success}</span>
        </div>
      )}

      {/* 1. GERENCIAMENTO DE SOLICITAÇÕES DE ESCUDERIAS (Exclusivo ADMIN) */}
      {isAdmin && (
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-motorsport-red" />
            <h2 className="font-display text-base font-bold uppercase text-white">
              Gerenciamento de Solicitações e Aprovação de Escuderias
            </h2>
          </div>
          <span className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1 font-mono text-xs font-bold text-amber-300">
            Valor Atual da Taxa de Criação: ${" "}
            {season.teamCreationCost.toLocaleString("pt-BR")}
          </span>
        </div>

        {teamRequests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-motorsport-border bg-[#0B0E17] p-8 text-center text-xs text-slate-400">
            Nenhuma solicitação de escuderia submetida até o momento.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-motorsport-border text-[10px] uppercase text-slate-400">
                  <th className="py-2.5 pl-2">Escuderia / Chassi</th>
                  <th className="py-2.5">Proprietário</th>
                  <th className="py-2.5 text-center">Pilotos Titulares</th>
                  <th className="py-2.5 text-center">Estado Atual</th>
                  <th className="py-2.5 text-center">Exceção 1 Piloto</th>
                  <th className="py-2.5 pr-2 text-right">
                    Deliberação Administrativa
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-motorsport-border/60">
                {teamRequests.map((t) => (
                  <React.Fragment key={t.id}>
                    <tr className="hover:bg-slate-800/40">
                      <td className="py-3 pl-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="flex h-7 w-9 items-center justify-center rounded font-display text-[10px] font-black"
                            style={{
                              backgroundColor: t.primaryColor,
                              color: getTeamFontColorHex(
                                t.logoUrl,
                                t.primaryColor
                              ),
                            }}
                          >
                            {t.shortName}
                          </span>
                          <div>
                            <div className="font-bold text-white">{t.name}</div>
                            <div className="font-mono text-[10px] text-slate-400">
                              Chassi: {t.requestedCarModel} • Saldo: ${" "}
                              {(t.budget ?? 10000000).toLocaleString("pt-BR")}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3">
                        <div className="font-medium text-slate-200">
                          {t.ownerName}
                        </div>
                        {isAdmin && transferringTeamId !== t.id && (
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => {
                              setTransferringTeamId(t.id);
                              setSelectedNewOwnerId("");
                            }}
                            className="mt-1 text-[10px] font-bold uppercase text-amber-400 hover:text-amber-300 underline-offset-2 hover:underline"
                          >
                            Trocar dono
                          </button>
                        )}
                        {isAdmin && transferringTeamId === t.id && (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (!selectedNewOwnerId) return;
                              const chosen = users.find(
                                (u) => u.id === selectedNewOwnerId
                              );
                              await callAdminApi(
                                {
                                  action: "TRANSFER_TEAM_OWNER",
                                  teamId: t.id,
                                  newOwnerId: selectedNewOwnerId,
                                },
                                `Propriedade de '${t.name}' transferida para ${
                                  chosen?.name || "novo dono"
                                }.`
                              );
                              setTransferringTeamId(null);
                              setSelectedNewOwnerId("");
                            }}
                            className="mt-1.5 flex flex-col gap-1.5"
                          >
                            <select
                              value={selectedNewOwnerId}
                              onChange={(e) =>
                                setSelectedNewOwnerId(e.target.value)
                              }
                              required
                              className="max-w-[220px] rounded border border-amber-500/40 bg-[#0B0C10] px-2 py-1 text-[11px] text-white focus:border-amber-400 focus:outline-none"
                            >
                              <option value="">Selecione o novo dono...</option>
                              {users
                                .filter((u) => !u.teamName)
                                .map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.name}
                                    {u.driverName ? ` (${u.driverName})` : ""}
                                    {u.email ? ` — ${u.email}` : ""}
                                  </option>
                                ))}
                            </select>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="submit"
                                disabled={loading || !selectedNewOwnerId}
                                className="rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold uppercase text-black hover:bg-amber-400 disabled:opacity-50"
                              >
                                Salvar
                              </button>
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => {
                                  setTransferringTeamId(null);
                                  setSelectedNewOwnerId("");
                                }}
                                className="rounded border border-slate-600 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300 hover:bg-slate-800"
                              >
                                Cancelar
                              </button>
                            </div>
                          </form>
                        )}
                      </td>
                      <td className="py-3 text-center font-mono">
                        <span
                          className={
                            t.titularDriversCount === 2
                              ? "text-emerald-400 font-bold"
                              : "text-amber-400"
                          }
                        >
                          {t.titularDriversCount} / 2
                        </span>
                      </td>
                      <td className="py-3 text-center">
                        <span
                          className={`rounded px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            t.status === "APPROVED"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : t.status === "AWAITING_PAYMENT"
                              ? "bg-amber-500/20 text-amber-300"
                              : t.status === "REJECTED"
                              ? "bg-red-500/20 text-red-300"
                              : "bg-blue-500/20 text-blue-300"
                          }`}
                        >
                          {t.status === "PENDING"
                            ? "Pendente"
                            : t.status === "AWAITING_PAYMENT"
                            ? "Aguardando Pagamento"
                            : t.status === "APPROVED"
                            ? "Aprovada"
                            : "Rejeitada"}
                        </span>
                        {t.rejectionReason && (
                          <div className="mt-1 text-[10px] text-red-300">
                            Motivo: {t.rejectionReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 text-center">
                        <input
                          type="checkbox"
                          checked={t.allowSingleDriverException}
                          onChange={(e) =>
                            callAdminApi(
                              {
                                action: "TOGGLE_SINGLE_DRIVER_EXCEPTION",
                                teamId: t.id,
                                allowException: e.target.checked,
                              },
                              `Exceção administrativa atualizada para ${t.name}.`
                            )
                          }
                          title="Permitir competir oficialmente mesmo com apenas 1 piloto titular"
                          className="cursor-pointer"
                        />
                      </td>
                      <td className="py-3 pr-2 text-right">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {(t.status === "PENDING" ||
                            t.status === "REJECTED") && (
                            <button
                              onClick={() =>
                                callAdminApi(
                                  {
                                    action: "AUTHORIZE_TEAM_REQUEST",
                                    teamId: t.id,
                                  },
                                  `Escuderia '${t.name}' autorizada! Status alterado para 'Aguardando pagamento'.`
                                )
                              }
                              disabled={loading}
                              className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold uppercase text-black hover:bg-amber-400"
                            >
                              1. Autorizar (Aguardar Pagamento)
                            </button>
                          )}

                          {t.status === "AWAITING_PAYMENT" && (
                            <button
                              onClick={() =>
                                callAdminApi(
                                  {
                                    action: "CONFIRM_TEAM_PAYMENT",
                                    teamId: t.id,
                                  },
                                  `Pagamento confirmado! Escuderia '${t.name}' oficialmente criada e liberada no grid.`
                                )
                              }
                              disabled={loading}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold uppercase text-white hover:bg-emerald-500"
                            >
                              <DollarSign className="h-3.5 w-3.5" />
                              <span>2. Confirmar Pagamento e Liberar</span>
                            </button>
                          )}

                          {t.status !== "REJECTED" && (
                            <button
                              onClick={() => {
                                setRejectingTeamId(
                                  rejectingTeamId === t.id ? null : t.id
                                );
                                setRejectionReasonInput("");
                              }}
                              disabled={loading}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-2.5 py-1.5 text-[11px] font-bold text-red-300 hover:bg-red-500/25"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Rejeitar</span>
                            </button>
                          )}

                          <button
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Tem certeza que deseja APAGAR permanentemente a escuderia '${t.name}' (${t.shortName})? Os pilotos da equipe serão liberados como agentes livres.`
                                )
                              ) {
                                callAdminApi(
                                  {
                                    action: "DELETE_TEAM",
                                    teamId: t.id,
                                  },
                                  `Escuderia '${t.name}' foi permanentemente apagada.`
                                );
                              }
                            }}
                            disabled={loading}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-600/50 bg-red-600/20 px-2.5 py-1.5 text-[11px] font-bold text-red-200 hover:bg-red-600/35"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Apagar</span>
                          </button>
                        </div>
                      </td>
                    </tr>

                    {rejectingTeamId === t.id && (
                      <tr className="bg-red-950/20">
                        <td colSpan={6} className="p-3">
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              callAdminApi(
                                {
                                  action: "REJECT_TEAM_REQUEST",
                                  teamId: t.id,
                                  reason: rejectionReasonInput,
                                },
                                `Solicitação da escuderia '${t.name}' rejeitada.`
                              );
                              setRejectingTeamId(null);
                            }}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <input
                              type="text"
                              required
                              value={rejectionReasonInput}
                              onChange={(e) =>
                                setRejectionReasonInput(e.target.value)
                              }
                              placeholder="Informe a justificativa de rejeição para o proprietário e histórico..."
                              className="flex-1 rounded-lg border border-red-500/40 bg-[#08090E] px-3 py-1.5 text-xs text-white"
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-bold uppercase text-white hover:bg-red-500"
                            >
                              Confirmar Rejeição
                            </button>
                            <button
                              type="button"
                              onClick={() => setRejectingTeamId(null)}
                              className="rounded-lg border border-motorsport-border px-3 py-1.5 text-xs text-slate-300"
                            >
                              Cancelar
                            </button>
                          </form>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      {/* Modal de Gerenciamento do Grid de Largada */}
      {gridModalRace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-motorsport-border bg-[#0B0E17] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-motorsport-border/70 pb-3">
              <div>
                <span className="font-mono text-xs uppercase text-cyan-400">
                  Etapa #{gridModalRace.roundNumber}
                </span>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Gerenciar Grid de Largada: {gridModalRace.name}
                </h3>
              </div>
              <button
                onClick={() => setGridModalRace(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {gridLoading ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Carregando dados do grid...
              </div>
            ) : (
              <div className="space-y-6">
                {/* Seção 1: Pilotos no Grid Atual */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-amber-400">
                      Pilotos no Grid de Largada ({gridCurrentEntries.length})
                    </h4>
                    <span className="text-[11px] text-slate-400">
                      Clique em Remover para tirar um piloto indevido do grid
                    </span>
                  </div>

                  {gridCurrentEntries.length === 0 ? (
                    <div className="rounded-xl border border-motorsport-border/60 bg-[#08090E] p-4 text-center text-xs text-slate-400">
                      Nenhum piloto no grid de largada.
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto rounded-xl border border-motorsport-border/70 bg-[#08090E]">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-[#0D111D] text-[10px] font-bold uppercase text-slate-400">
                          <tr>
                            <th className="py-2 pl-3">Pos</th>
                            <th className="py-2">Piloto</th>
                            <th className="py-2">Escuderia</th>
                            <th className="py-2 text-right">Tempo Qualy</th>
                            <th className="py-2 pr-3 text-center">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-motorsport-border/50 font-mono">
                          {gridCurrentEntries.map((entry) => {
                            const candidateMatch = gridCandidates.find(
                              (c) => c.id === entry.driverId
                            );
                            const isOwnerCandidate = candidateMatch?.isOwner;
                            return (
                              <tr
                                key={entry.driverId}
                                className="hover:bg-slate-800/30"
                              >
                                <td className="py-2 pl-3 font-bold text-white">
                                  P{entry.position}
                                </td>
                                <td className="py-2 font-sans font-semibold text-white">
                                  #{entry.driverNumber} {entry.driverName}{" "}
                                  <span className="font-mono text-[10px] text-slate-400">
                                    ({entry.driverCode})
                                  </span>
                                </td>
                                <td className="py-2 font-sans">
                                  <span className="inline-flex items-center gap-1.5 text-slate-300">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{
                                        backgroundColor: entry.teamColor,
                                      }}
                                    />
                                    {entry.teamName}
                                  </span>
                                </td>
                                <td className="py-2 text-right text-slate-300">
                                  {entry.qualyTimeMs
                                    ? (entry.qualyTimeMs / 1000).toFixed(3) + "s"
                                    : "N/A"}
                                </td>
                                <td className="py-2 pr-3 text-center">
                                  <button
                                    onClick={() =>
                                      handleRemoveDriverFromModal(
                                        entry.driverId,
                                        entry.driverName,
                                        Boolean(isOwnerCandidate)
                                      )
                                    }
                                    title="Remover piloto do grid desta etapa"
                                    className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-300 hover:bg-red-500/30"
                                  >
                                    Remover
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Seção 2: Pilotos Fora do Grid (Candidatos) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <h4 className="font-display text-xs font-bold uppercase tracking-wider text-emerald-400">
                        Pilotos Disponíveis Fora do Grid ({gridCandidates.length})
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Adicione novos inscritos ou pilotos de escuderias recém-criadas ao fim do grid
                      </p>
                    </div>
                    {gridCandidates.length > 0 && (
                      <button
                        onClick={handleAddAllEligibleToModal}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold uppercase text-white hover:bg-emerald-500"
                      >
                        + Adicionar Todos
                      </button>
                    )}
                  </div>

                  {gridCandidates.length === 0 ? (
                    <div className="rounded-xl border border-motorsport-border/60 bg-[#08090E] p-4 text-center text-xs text-slate-400">
                      Não há outros pilotos cadastrados fora do grid.
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto rounded-xl border border-motorsport-border/70 bg-[#08090E]">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-[#0D111D] text-[10px] font-bold uppercase text-slate-400">
                          <tr>
                            <th className="py-2 pl-3">Piloto</th>
                            <th className="py-2">Escuderia</th>
                            <th className="py-2">Papel / Status</th>
                            <th className="py-2 pr-3 text-center">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-motorsport-border/50 font-mono">
                          {gridCandidates.map((c) => (
                            <tr key={c.id} className="hover:bg-slate-800/30">
                              <td className="py-2 pl-3 font-sans font-semibold text-white">
                                #{c.number} {c.name}{" "}
                                <span className="font-mono text-[10px] text-slate-400">
                                  ({c.code})
                                </span>
                              </td>
                              <td className="py-2 font-sans">
                                <span className="inline-flex items-center gap-1.5 text-slate-300">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: c.teamColor }}
                                  />
                                  {c.teamName}
                                </span>
                              </td>
                              <td className="py-2 font-sans text-[11px]">
                                {c.isOwner && (
                                  <span className="mr-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                    Chefe da Escuderia
                                  </span>
                                )}
                                {c.isTitular ? (
                                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                    Titular
                                  </span>
                                ) : (
                                  <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300">
                                    Não-Titular
                                  </span>
                                )}
                                {c.teamStatus !== "APPROVED" && (
                                  <span className="ml-1 rounded bg-yellow-500/20 px-1.5 py-0.5 text-[10px] text-yellow-300">
                                    {c.teamStatus}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 pr-3 text-center">
                                <button
                                  onClick={() =>
                                    handleAddDriverToModal(c.id, c.name)
                                  }
                                  title="Adicionar este piloto às últimas colocações do grid"
                                  className="rounded bg-emerald-600/30 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-600/50"
                                >
                                  + Adicionar ao Grid
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setGridModalRace(null)}
                className="rounded-xl border border-motorsport-border px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Painel de Restituição e Ajuste Manual de Recursos (Dinheiro de Escuderias & Pontos de Pilotos) — Exclusivo ADMIN */}
      {isAdmin && (
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-emerald-400" />
            <h2 className="font-display text-base font-bold uppercase text-white">
              Restituição & Ajuste Manual de Recursos (Equipes e Pilotos)
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Adicione, remova ou redefina o saldo financeiro de escuderias e os pontos de atributos de pilotos.
          </span>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Card 1: Orçamento de Escuderias */}
          <div className="rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
            <h3 className="mb-3 font-display text-xs font-bold uppercase tracking-wider text-emerald-400">
              1. Ajustar Orçamento de Escuderia ($)
            </h3>

            {teamRequests.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nenhuma escuderia cadastrada no momento.
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  callAdminApi(
                    {
                      action: "ADJUST_TEAM_BUDGET",
                      teamId: budgetTeamId || teamRequests[0]?.id,
                      mode: budgetMode,
                      amount: Number(budgetAmount),
                      reason: budgetReason,
                    },
                    "Orçamento da escuderia atualizado com sucesso!"
                  );
                  setBudgetReason("");
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="mb-1 block font-semibold uppercase text-slate-300">
                    Escuderia
                  </label>
                  <select
                    value={budgetTeamId}
                    onChange={(e) => setBudgetTeamId(e.target.value)}
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
                  >
                    {teamRequests.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.shortName}) — Saldo atual: ${" "}
                        {(t.budget ?? 10000000).toLocaleString("pt-BR")}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-semibold uppercase text-slate-300">
                      Operação
                    </label>
                    <select
                      value={budgetMode}
                      onChange={(e) =>
                        setBudgetMode(e.target.value as "ADD" | "SET")
                      }
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
                    >
                      <option value="ADD">Somar (+) / Subtrair (-)</option>
                      <option value="SET">Definir Saldo Exato (=)</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold uppercase text-slate-300">
                      Valor ($)
                    </label>
                    <input
                      type="number"
                      step={50000}
                      required
                      value={budgetAmount}
                      onChange={(e) => setBudgetAmount(e.target.value)}
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 font-mono text-white"
                    />
                  </div>
                </div>

                {/* Botões Rápidos de Valor */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "+$ 350k", val: "350000" },
                    { label: "+$ 500k", val: "500000" },
                    { label: "+$ 1M", val: "1000000" },
                    { label: "+$ 2.5M", val: "2500000" },
                    { label: "+$ 5M", val: "5000000" },
                    { label: "-$ 500k", val: "-500000" },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setBudgetMode("ADD");
                        setBudgetAmount(preset.val);
                      }}
                      className="rounded border border-motorsport-border bg-[#08090E] px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-emerald-500/50 hover:text-emerald-300"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block font-semibold uppercase text-slate-300">
                    Motivo / Justificativa (Opcional)
                  </label>
                  <input
                    type="text"
                    value={budgetReason}
                    onChange={(e) => setBudgetReason(e.target.value)}
                    placeholder="Ex: Restituição de bug, premiação extra ou correção de saldo"
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold uppercase text-white transition hover:bg-emerald-500 disabled:opacity-50"
                >
                  Aplicar Ajuste Financeiro na Escuderia
                </button>
              </form>
            )}
          </div>

          {/* Card 2: Pontos de Atributo de Pilotos */}
          <div className="rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
            <h3 className="mb-3 font-display text-xs font-bold uppercase tracking-wider text-amber-400">
              2. Ajustar Pontos de Atributos de Piloto
            </h3>

            {drivers.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nenhum piloto cadastrado no momento.
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  callAdminApi(
                    {
                      action: "ADJUST_DRIVER_POINTS",
                      driverId: pointsDriverId || drivers[0]?.id,
                      mode: pointsMode,
                      points: Number(pointsAmount),
                      reason: pointsReason,
                    },
                    "Pontos de atributo do piloto atualizados com sucesso!"
                  );
                  setPointsReason("");
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="mb-1 block font-semibold uppercase text-slate-300">
                    Piloto
                  </label>
                  <select
                    value={pointsDriverId}
                    onChange={(e) => setPointsDriverId(e.target.value)}
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
                  >
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        #{d.number} {d.name} ({d.code} • {d.teamName}) —{" "}
                        {d.availablePoints ?? 0} pt(s) disp.
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block font-semibold uppercase text-slate-300">
                      Operação
                    </label>
                    <select
                      value={pointsMode}
                      onChange={(e) =>
                        setPointsMode(e.target.value as "ADD" | "SET")
                      }
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
                    >
                      <option value="ADD">Somar (+) / Subtrair (-)</option>
                      <option value="SET">Definir Total Exato (=)</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold uppercase text-slate-300">
                      Quantidade de Pontos
                    </label>
                    <input
                      type="number"
                      required
                      value={pointsAmount}
                      onChange={(e) => setPointsAmount(e.target.value)}
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 font-mono text-white"
                    />
                  </div>
                </div>

                {/* Botões Rápidos de Pontos */}
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "+1 pt", val: "1" },
                    { label: "+2 pts", val: "2" },
                    { label: "+3 pts", val: "3" },
                    { label: "+5 pts", val: "5" },
                    { label: "+10 pts", val: "10" },
                    { label: "-1 pt", val: "-1" },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setPointsMode("ADD");
                        setPointsAmount(preset.val);
                      }}
                      className="rounded border border-motorsport-border bg-[#08090E] px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-amber-500/50 hover:text-amber-300"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="mb-1 block font-semibold uppercase text-slate-300">
                    Motivo / Justificativa (Opcional)
                  </label>
                  <input
                    type="text"
                    value={pointsReason}
                    onChange={(e) => setPointsReason(e.target.value)}
                    placeholder="Ex: Restituição de pontos de evolução ou bônus administrativo"
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-amber-500 py-2.5 font-bold uppercase text-black transition hover:bg-amber-400 disabled:opacity-50"
                >
                  Aplicar Pontos de Atributo no Piloto
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Card 3: Vincular / Desvincular Piloto a Conta de Jogador */}
        <div className="mt-6 rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
          <div className="mb-4 flex items-center justify-between border-b border-motorsport-border/60 pb-3">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-400" />
              <h3 className="font-display text-sm font-bold uppercase text-white">
                3. Gerenciamento de Vínculo: Pilotos & Contas de Usuário
              </h3>
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              Correção de superlicenças e contas
            </span>
          </div>

          <p className="mb-4 text-xs text-slate-400">
            Vincule perfis de pilotos oficiais a contas registradas de jogadores ou desvincule pilotos órfãos. Garante que o jogador correto tenha acesso para pedir vagas em escuderias e evoluir atributos.
          </p>

          <form onSubmit={handleLinkDriverUser} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold uppercase text-slate-300 text-xs">
                  Piloto Oficial
                </label>
                <select
                  value={linkDriverId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setLinkDriverId(id);
                    const drv = drivers.find((d) => d.id === id);
                    setLinkUserId(drv?.userId || "");
                  }}
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white text-xs font-mono"
                >
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      #{d.number} {d.name} ({d.code}) • {d.teamName} [Conta: {d.userName || "NENHUMA"}]
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-slate-300 text-xs">
                  Conta de Usuário / Jogador
                </label>
                <select
                  value={linkUserId}
                  onChange={(e) => setLinkUserId(e.target.value)}
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white text-xs font-mono"
                >
                  <option value="">(Nenhuma conta - Desvincular Piloto)</option>
                  {(users || []).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.email || u.id}) {u.driverName ? `• Já tem piloto: ${u.driverName}` : "• Sem piloto"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-400">
                {linkUserId ? (
                  <span>
                    O piloto selecionado será vinculado à conta de usuário escolhida.
                  </span>
                ) : (
                  <span className="text-amber-400">
                    Atenção: nenhuma conta selecionada. O piloto ficará desvinculado (sem conta de acesso).
                  </span>
                )}
              </span>
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-emerald-600 px-5 py-2 font-bold uppercase text-white transition hover:bg-emerald-500 disabled:opacity-50 text-xs"
              >
                Salvar Vínculo do Piloto
              </button>
            </div>
          </form>
        </div>
      </section>
      )}

      {/* 2. Direção de Prova — Controle do Calendário e Simulação */}
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-motorsport-red" />
            <h2 className="font-display text-base font-bold uppercase text-white">
              Direção de Prova — Controle das Etapas
            </h2>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-motorsport-border text-[10px] uppercase text-slate-400">
                <th className="py-2.5 pl-2">Etapa</th>
                <th className="py-2.5">Grande Prêmio / Circuito</th>
                <th className="py-2.5">Data & Horário</th>
                <th className="py-2.5">Clima</th>
                <th className="py-2.5">Status Atual</th>
                <th className="py-2.5 text-right pr-2">
                  Ações Oficiais da Direção de Prova
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-motorsport-border/60">
              {races.map((r) => {
                const isEditing = editingRaceId === r.id;

                return (
                  <tr key={r.id} className="hover:bg-slate-800/40">
                    <td className="py-3 pl-2 font-mono font-bold text-white">
                      R#{r.roundNumber}
                    </td>
                    <td className="py-3">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editRaceName}
                          onChange={(e) => setEditRaceName(e.target.value)}
                          className="rounded border border-motorsport-border bg-[#08090E] px-2 py-1 text-xs text-white"
                        />
                      ) : (
                        <>
                          <Link
                            href={`/races/${r.id}`}
                            className="font-semibold text-white hover:text-red-400"
                          >
                            {r.name}
                          </Link>
                          <div className="text-[11px] text-slate-400">
                            {r.circuitName}
                          </div>
                        </>
                      )}
                    </td>
                    <td className="py-3 font-mono text-[11px] text-slate-300">
                      {isEditing ? (
                        <div className="space-y-1">
                          <input
                            type="datetime-local"
                            value={editRaceScheduledAt}
                            onChange={(e) => setEditRaceScheduledAt(e.target.value)}
                            className="rounded border border-motorsport-border bg-[#08090E] px-2 py-1 text-xs text-white"
                          />
                          {isAdmin && r.status !== "SCHEDULED" && (
                            <label className="flex items-center gap-1.5 text-[10px] font-semibold text-amber-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={editRaceResetToScheduled}
                                onChange={(e) => setEditRaceResetToScheduled(e.target.checked)}
                                className="rounded border-amber-500/40 bg-[#08090E] text-amber-500 focus:ring-0"
                              />
                              <span>Resetar para AGENDADA (limpar simulação)</span>
                            </label>
                          )}
                        </div>
                      ) : (
                        formatBrazilDateTime(r.scheduledAt, {
                          dateStyle: "short",
                          timeStyle: "short",
                        })
                      )}
                    </td>
                    <td className="py-3 font-mono text-slate-300">
                      {isEditing ? (
                        <select
                          value={editRaceWeather}
                          onChange={(e) => setEditRaceWeather(e.target.value)}
                          className="rounded border border-motorsport-border bg-[#08090E] px-2 py-1 text-xs text-white"
                        >
                          <option value="DRY">DRY</option>
                          <option value="LIGHT_RAIN">LIGHT_RAIN</option>
                          <option value="HEAVY_RAIN">HEAVY_RAIN</option>
                          <option value="MIXED">MIXED</option>
                        </select>
                      ) : (
                        r.weather
                      )}
                    </td>
                    <td className="py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                          r.status === "HOMOLOGATED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : r.status === "COMPLETED"
                            ? "bg-blue-500/20 text-blue-300"
                            : r.status === "QUALIFYING_READY"
                            ? "bg-amber-500/20 text-amber-300"
                            : r.status === "SUSPENDED"
                            ? "bg-red-500/20 text-red-300"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 pr-2 text-right">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {isEditing ? (
                          <>
                            <button
                              onClick={() => {
                                if (editRaceResetToScheduled) {
                                  const confirmed = window.confirm(
                                    `ATENÇÃO: Ao remarcar e resetar a etapa #${r.roundNumber} (${r.name}), todos os resultados e eventos da simulação prematura serão apagados, e a homologação (se houver) será revertida.\n\nDeseja confirmar a remarcação?`
                                  );
                                  if (!confirmed) return;
                                }
                                callAdminApi(
                                  {
                                    action: "UPDATE_RACE",
                                    raceId: r.id,
                                    name: editRaceName,
                                    scheduledAt: editRaceScheduledAt
                                      ? parseBrazilDatetimeLocal(editRaceScheduledAt)?.toISOString()
                                      : undefined,
                                    weather: editRaceWeather,
                                    resetToScheduled: editRaceResetToScheduled,
                                  },
                                  `Etapa ${r.name} remarcada com sucesso!`
                                );
                                setEditingRaceId(null);
                              }}
                              disabled={loading}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                            >
                              <Save className="h-3 w-3" />
                              <span>Salvar</span>
                            </button>
                            <button
                              onClick={() => setEditingRaceId(null)}
                              className="inline-flex items-center gap-1 rounded-lg border border-motorsport-border px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                            >
                              <X className="h-3 w-3" />
                              <span>Cancelar</span>
                            </button>
                          </>
                        ) : (
                          <>
                            {r.status !== "HOMOLOGATED" && (
                              <button
                                onClick={() => {
                                  const isEarlier =
                                    r.scheduledAt &&
                                    new Date(r.scheduledAt).getTime() > Date.now();
                                  let forceEarlier = false;
                                  if (isEarlier) {
                                    const formatted = formatBrazilDateTime(
                                      r.scheduledAt,
                                      {
                                        dateStyle: "short",
                                        timeStyle: "short",
                                      }
                                    );
                                    const confirmed = window.confirm(
                                      `ATENÇÃO: A etapa ${r.name} está agendada para ${formatted}.\n\nDeseja realmente antecipar e processar a classificação oficial antes do horário previsto?`
                                    );
                                    if (!confirmed) return;
                                    forceEarlier = true;
                                  }
                                  callAdminApi(
                                    {
                                      action: "PREPARE_QUALY",
                                      raceId: r.id,
                                      forceEarlier,
                                    },
                                    `Classificação processada para ${r.name}!`
                                  );
                                }}
                                disabled={loading}
                                className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25"
                              >
                                Qualy
                              </button>
                            )}

                            {/* Botão Adicionar Novos Pilotos ao Grid (Exclusivo ADMIN quando o status for QUALIFYING_READY) */}
                            {isAdmin && r.status === "QUALIFYING_READY" && (
                              <button
                                onClick={() => {
                                  const confirmed = window.confirm(
                                    `Deseja verificar e adicionar novos pilotos inscritos às últimas colocações do grid da etapa #${r.roundNumber} (${r.name})?\n\nEsta ação irá:\n1. Buscar pilotos titulares de escuderias aprovadas que não constam no grid atual.\n2. Alocá-los nas últimas posições sem alterar quem já se qualificou.\n3. Atualizar a lista oficial do grid de largada.\n\nDeseja continuar?`
                                  );
                                  if (!confirmed) return;
                                  callAdminApi(
                                    {
                                      action: "ADD_DRIVERS_TO_GRID",
                                      raceId: r.id,
                                    },
                                    `Grid da etapa ${r.name} atualizado com novos pilotos!`
                                  );
                                }}
                                disabled={loading}
                                title="Adicionar novos pilotos inscritos às últimas colocações do grid (Exclusivo ADMIN)"
                                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-2 py-1 text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/30"
                              >
                                <UserPlus className="h-3 w-3" />
                                <span>+ Pilotos Grid</span>
                              </button>
                            )}

                            {r.status !== "HOMOLOGATED" && (
                              <button
                                onClick={() => {
                                  const isEarlier =
                                    r.scheduledAt &&
                                    new Date(r.scheduledAt).getTime() > Date.now();
                                  let forceEarlier = false;
                                  if (isEarlier) {
                                    const formatted = formatBrazilDateTime(
                                      r.scheduledAt,
                                      {
                                        dateStyle: "short",
                                        timeStyle: "short",
                                      }
                                    );
                                    const confirmed = window.confirm(
                                      `ATENÇÃO: A corrida ${r.name} está agendada para ${formatted}.\n\nDeseja realmente antecipar e DISPARAR a largada antes do horário previsto?`
                                    );
                                    if (!confirmed) return;
                                    forceEarlier = true;
                                  }
                                  callAdminApi(
                                    {
                                      action: "SIMULATE_RACE",
                                      raceId: r.id,
                                      forceEarlier,
                                    },
                                    `Corrida ${r.name} simulada com sucesso!`
                                  );
                                }}
                                disabled={loading}
                                className="rounded-lg bg-motorsport-red px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-700"
                              >
                                Iniciar
                              </button>
                            )}

                            {r.status === "COMPLETED" && (
                              <button
                                onClick={() =>
                                  callAdminApi(
                                    { action: "HOMOLOGATE_RACE", raceId: r.id },
                                    `Resultados homologados e XP creditada para ${r.name}!`
                                  )
                                }
                                disabled={loading}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                              >
                                Homologar
                              </button>
                            )}

                            {/* Botão Tirar Homologação (Exclusivo ADMIN) */}
                            {isAdmin && r.status === "HOMOLOGATED" && (
                              <button
                                onClick={() => {
                                  const confirmed = window.confirm(
                                    `ATENÇÃO: Deseja realmente TIRAR A HOMOLOGAÇÃO da etapa #${r.roundNumber} (${r.name})?\n\nEsta ação irá:\n1. Reverter a experiência (XP) e níveis creditados aos pilotos nesta prova.\n2. Devolver a corrida ao status COMPLETED.\n3. Recalcular a pontuação do campeonato.\n\nDeseja continuar?`
                                  );
                                  if (!confirmed) return;
                                  callAdminApi(
                                    { action: "REVERT_HOMOLOGATION", raceId: r.id },
                                    `Homologação da etapa ${r.name} revogada com sucesso!`
                                  );
                                }}
                                disabled={loading}
                                title="Revogar homologação oficial da prova e reverter XP (Exclusivo ADMIN)"
                                className="rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/30"
                              >
                                Tirar Homologação
                              </button>
                            )}

                            {/* Botão Remarcar / Editar (Exclusivo ADMIN) */}
                            {isAdmin && (
                              <button
                                onClick={() => {
                                  setEditingRaceId(r.id);
                                  setEditRaceName(r.name);
                                  setEditRaceWeather(r.weather);
                                  setEditRaceResetToScheduled(false);
                                  setEditRaceScheduledAt(toBrazilDatetimeLocal(r.scheduledAt));
                                }}
                                title="Remarcar data, horário ou editar parâmetros da corrida (Exclusivo ADMIN)"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
                              >
                                <Edit2 className="h-3 w-3" />
                                <span>Remarcar</span>
                              </button>
                            )}

                            {isAdmin && r.status !== "HOMOLOGATED" && (
                              <button
                                onClick={() => {
                                  if (
                                    confirm(
                                      `Tem certeza que deseja apagar a etapa #${r.roundNumber} (${r.name}) do calendário?`
                                    )
                                  ) {
                                    callAdminApi(
                                      { action: "DELETE_RACE", raceId: r.id },
                                      `Etapa ${r.name} removida do calendário!`
                                    );
                                  }
                                }}
                                disabled={loading}
                                title="Apagar corrida do calendário"
                                className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-2 py-1 text-[11px] font-bold text-red-300 hover:bg-red-500/25"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Apagar</span>
                              </button>
                            )}

                            <Link
                              href={`/races/${r.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:text-white"
                            >
                              <Radio className="h-3 w-3 text-red-400" />
                              <span>Transmissão</span>
                            </Link>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Punições / Correções Auditadas + Regulamento + Agendamento */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Aplicar Punição ou Correção Oficial */}
        <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-3 flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-400" />
            <h3 className="font-display text-sm font-bold uppercase text-white">
              Aplicar Punição / Correção Auditada
            </h3>
          </div>
          <p className="mb-4 text-xs text-slate-400">
            Aplica acréscimo de tempo ou desclassificação (DSQ), reordena a
            classificação oficial e registra log de auditoria.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              callAdminApi(
                {
                  action: "APPLY_PENALTY",
                  raceId: penaltyRaceId,
                  driverId: penaltyDriverId,
                  penaltySeconds: Number(penaltySeconds),
                  disqualify,
                  reason: penaltyReason,
                },
                "Punição/correção aplicada e registrada no Log de Auditoria!"
              );
              setPenaltyReason("");
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="mb-1 block font-semibold uppercase text-slate-300">
                Etapa
              </label>
              <select
                value={penaltyRaceId}
                onChange={(e) => setPenaltyRaceId(e.target.value)}
                className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
              >
                {races.map((r) => (
                  <option key={r.id} value={r.id}>
                    R#{r.roundNumber} - {r.name} ({r.status})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold uppercase text-slate-300">
                Piloto Infrator
              </label>
              <select
                value={penaltyDriverId}
                onChange={(e) => setPenaltyDriverId(e.target.value)}
                className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
              >
                {drivers.length === 0 ? (
                  <option value="">Nenhum piloto titular inscrito</option>
                ) : (
                  drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      #{d.number} {d.name} ({d.teamName})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-semibold uppercase text-slate-300">
                  Punição (Segundos)
                </label>
                <input
                  type="number"
                  value={penaltySeconds}
                  onChange={(e) => setPenaltySeconds(e.target.value)}
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 font-mono text-white"
                />
              </div>
              <label className="mt-5 flex items-center gap-2 text-slate-300">
                <input
                  type="checkbox"
                  checked={disqualify}
                  onChange={(e) => setDisqualify(e.target.checked)}
                />
                <span>Desclassificar (DSQ)</span>
              </label>
            </div>

            <div>
              <label className="mb-1 block font-semibold uppercase text-slate-300">
                Justificativa Oficial (Auditoria)
              </label>
              <input
                type="text"
                required
                value={penaltyReason}
                onChange={(e) => setPenaltyReason(e.target.value)}
                placeholder="Ex: Colisão evitável na curva 1 (Art. 14.2)"
                className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
              />
            </div>

            <button
              type="submit"
              disabled={loading || drivers.length === 0}
              className="w-full rounded-xl bg-motorsport-red py-2 font-bold uppercase text-white hover:bg-red-700 disabled:opacity-40"
            >
              Aplicar Decisão dos Comissários
            </button>
          </form>
        </div>

        {/* Regulamento Técnico, Vagas e Valor Configurável de Escuderia (Exclusivo ADMIN) */}
        {isAdmin && (
        <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-3 flex items-center gap-2">
            <Settings className="h-5 w-5 text-amber-400" />
            <h3 className="font-display text-sm font-bold uppercase text-white">
              Regulamento, Vagas & Taxa de Escuderia
            </h3>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              callAdminApi(
                {
                  action: "TOGGLE_SEASON_CONFIG",
                  seasonId: season.id,
                  registrationOpen: regOpen,
                  maxTeams: Number(maxTeams),
                  teamCreationCost: Number(teamCreationCost),
                  maxDevPointsPerTeam: Number(maxDevPts),
                  maxAttrPointsPerDriver: Number(maxAttrPts),
                  regulationSummary: regSummary,
                },
                "Regulamento, vagas e valor de criação de escuderia atualizados!"
              );
            }}
            className="space-y-3 text-xs"
          >
            <label className="flex items-center gap-2 rounded-lg border border-motorsport-border bg-[#08090E] p-3 text-slate-200">
              <input
                type="checkbox"
                checked={regOpen}
                onChange={(e) => setRegOpen(e.target.checked)}
              />
              <span>Inscrições Abertas para Solicitações de Escuderias</span>
            </label>

            <div>
              <label className="mb-1 block font-semibold uppercase text-amber-300">
                Valor de Criação da Escuderia ($ no Diplomacia)
              </label>
              <input
                type="number"
                min={0}
                value={teamCreationCost}
                onChange={(e) => setTeamCreationCost(e.target.value)}
                className="w-full rounded-lg border border-amber-500/40 bg-[#08090E] px-3 py-2 font-mono text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Máx. Equipes
                </label>
                <input
                  type="number"
                  value={maxTeams}
                  onChange={(e) => setMaxTeams(e.target.value)}
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-1.5 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Teto Carro
                </label>
                <input
                  type="number"
                  value={maxDevPts}
                  onChange={(e) => setMaxDevPts(e.target.value)}
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-1.5 font-mono text-white"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Teto Piloto
                </label>
                <input
                  type="number"
                  value={maxAttrPts}
                  onChange={(e) => setMaxAttrPts(e.target.value)}
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-1.5 font-mono text-white"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block font-semibold uppercase text-slate-300">
                Resumo do Regulamento Oficial
              </label>
              <textarea
                rows={2}
                value={regSummary}
                onChange={(e) => setRegSummary(e.target.value)}
                className="w-full rounded-lg border border-motorsport-border bg-[#08090E] p-2.5 text-white"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-amber-500 py-2 font-bold uppercase text-black hover:bg-amber-400"
            >
              Salvar Regulamento e Taxa
            </button>
          </form>

          {/* Resetar / Recalcular Tabela Oficial (Exclusivo ADMIN) */}
          <div className="mt-5 border-t border-motorsport-border pt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-rose-400">
                Tabela de Classificação & Pontuação
              </span>
              <span className="rounded bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                Exclusivo ADMIN
              </span>
            </div>
            <p className="mb-3 text-[11px] text-slate-400 leading-relaxed">
              Recalcula a classificação oficial considerando exclusivamente provas homologadas, purga registros duplicados de pilotos/equipes e remove pontuações de corridas disparadas antes do tempo ou não homologadas.
            </p>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                const confirmed = window.confirm(
                  `ATENÇÃO: Deseja recalcular e resetar a tabela de classificação oficial?\n\nEsta ação irá:\n1. Considerar apenas pontos de provas devidamente HOMOLOGADAS (provas não homologadas terão pontuação zerada).\n2. Purgar registros duplicados de pilotos ou equipes.\n3. Limpar resultados de corridas não homologadas disparadas antes do tempo.\n4. Atualizar o cache de todos os jogadores.\n\nDeseja continuar?`
                );
                if (!confirmed) return;
                callAdminApi(
                  {
                    action: "RESET_CHAMPIONSHIP_STANDINGS",
                    seasonId: season.id,
                    cleanUnconfirmedRaces: true,
                  },
                  "Classificação recalculada, duplicatas removidas e pontuações resetadas com sucesso!"
                );
              }}
              className="w-full rounded-xl border border-rose-500/40 bg-rose-500/10 py-2.5 text-xs font-bold uppercase text-rose-300 hover:bg-rose-500/20 transition-colors"
            >
              Resetar / Recalcular Tabela de Pontos
            </button>
          </div>
        </div>
        )}

        {/* Agendar Nova Corrida + Suspender Prova */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
            <div className="mb-3 flex items-center gap-2">
              <PlusCircle className="h-5 w-5 text-emerald-400" />
              <h3 className="font-display text-sm font-bold uppercase text-white">
                Adicionar Etapa ao Calendário
              </h3>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const existingRounds = new Set(races.map((r) => r.roundNumber));
                let nextSuggested = 1;
                while (existingRounds.has(nextSuggested)) nextSuggested++;

                const selectedRound = newRaceRoundNumber
                  ? Number(newRaceRoundNumber)
                  : nextSuggested;

                callAdminApi(
                  {
                    action: "CREATE_RACE",
                    seasonId: season.id,
                    circuitId: newRaceCircuitId,
                    name: newRaceName,
                    weather: newRaceWeather,
                    roundNumber: selectedRound,
                    scheduledAt: newRaceScheduledAt
                      ? parseBrazilDatetimeLocal(newRaceScheduledAt)?.toISOString()
                      : undefined,
                  },
                  `Etapa #${selectedRound} (${newRaceName}) adicionada ao calendário!`
                );
                setNewRaceName("");
                setNewRaceScheduledAt("");
                setNewRaceRoundNumber("");
              }}
              className="space-y-2.5 text-xs"
            >
              <input
                type="text"
                required
                value={newRaceName}
                onChange={(e) => setNewRaceName(e.target.value)}
                placeholder="Nome do GP (ex: GP de Hockenheim)"
                className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
              />
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <input
                    type="number"
                    min="1"
                    value={newRaceRoundNumber}
                    onChange={(e) => setNewRaceRoundNumber(e.target.value)}
                    placeholder={`Etapa #${(() => {
                      const existingRounds = new Set(races.map((r) => r.roundNumber));
                      let r = 1;
                      while (existingRounds.has(r)) r++;
                      return r;
                    })()} (Automático)`}
                    title="Número da Etapa (ou deixe em branco para o próximo número automático)"
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-2 text-white"
                  />
                </div>
                <div>
                  <input
                    type="datetime-local"
                    value={newRaceScheduledAt}
                    onChange={(e) => setNewRaceScheduledAt(e.target.value)}
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-2 text-white"
                  />
                </div>
                <div>
                  <select
                    value={newRaceCircuitId}
                    onChange={(e) => setNewRaceCircuitId(e.target.value)}
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-2 text-white"
                  >
                    {circuits.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <select
                  value={newRaceWeather}
                  onChange={(e) => setNewRaceWeather(e.target.value)}
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-2.5 py-2 text-white"
                >
                  <option value="DRY">Pista Seca (DRY)</option>
                  <option value="LIGHT_RAIN">Chuva Leve</option>
                  <option value="HEAVY_RAIN">Chuva Forte</option>
                  <option value="MIXED">Clima Instável</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-emerald-600 py-2 font-bold uppercase text-white hover:bg-emerald-500"
              >
                Agendar Etapa
              </button>
            </form>
          </div>

          {/* Suspender Prova */}
          <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
            <div className="mb-2 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <h3 className="font-display text-xs font-bold uppercase text-white">
                Suspender Prova (Seção 8)
              </h3>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                callAdminApi(
                  {
                    action: "SUSPEND_RACE",
                    raceId: suspendRaceId,
                    reason: suspendReason,
                  },
                  "Prova suspensa com registro no Log de Auditoria."
                );
                setSuspendReason("");
              }}
              className="space-y-2 text-xs"
            >
              <select
                value={suspendRaceId}
                onChange={(e) => setSuspendRaceId(e.target.value)}
                className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-1.5 text-white"
              >
                {races.map((r) => (
                  <option key={r.id} value={r.id}>
                    R#{r.roundNumber} - {r.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                placeholder="Motivo técnico obrigatório p/ auditoria"
                className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-1.5 text-white"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg border border-red-500/40 bg-red-500/15 py-1.5 font-bold uppercase text-red-300 hover:bg-red-500/25"
              >
                Suspender Prova
              </button>
            </form>
          </div>

          {/* Gerenciamento de Imagens de Capa dos Circuitos */}
          <div className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
            <div className="mb-2 flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-purple-400" />
              <h3 className="font-display text-xs font-bold uppercase text-white">
                Imagens de Capa das Pistas
              </h3>
            </div>
            <p className="mb-3 text-[11px] text-slate-400">
              Adicione ou altere o link (URL) da imagem de capa que ilustra o circuito no calendário e nas corridas.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                callAdminApi(
                  {
                    action: "UPDATE_CIRCUIT_IMAGE",
                    circuitId: selectedCircuitForImage,
                    imageUrl: circuitImageUrlInput,
                  },
                  "Imagem de capa do circuito atualizada!"
                );
              }}
              className="space-y-2 text-xs"
            >
              <select
                value={selectedCircuitForImage}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedCircuitForImage(id);
                  const found = circuits.find((c) => c.id === id);
                  setCircuitImageUrlInput(found?.imageUrl || "");
                }}
                className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-1.5 text-white"
              >
                {circuits.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.country})
                  </option>
                ))}
              </select>

              <input
                type="url"
                value={circuitImageUrlInput}
                onChange={(e) => setCircuitImageUrlInput(e.target.value)}
                placeholder="https://exemplo.com/foto-interlagos.jpg"
                className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-1.5 text-white"
              />

              {circuitImageUrlInput && (
                <div className="relative h-20 w-full overflow-hidden rounded-lg border border-motorsport-border/80">
                  <img
                    src={circuitImageUrlInput}
                    alt="Preview"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = "none";
                    }}
                  />
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setCircuitImageUrlInput("")}
                  className="rounded-lg border border-motorsport-border px-3 py-1.5 text-slate-400 hover:text-white"
                >
                  Limpar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 rounded-lg bg-purple-600 py-1.5 font-bold uppercase text-white hover:bg-purple-500"
                >
                  Salvar Imagem de Capa
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Painel de Banners de Patrocinadores Oficiais */}
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-base font-bold uppercase text-white">
              Gerenciamento de Banners de Patrocinadores Oficiais
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDimensionGuide(!showDimensionGuide)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                showDimensionGuide
                  ? "border-amber-500 bg-amber-500/20 text-amber-300"
                  : "border-motorsport-border bg-[#08090E] text-slate-300 hover:border-slate-500 hover:text-white"
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              <span>{showDimensionGuide ? "Ocultar Guia de Dimensões" : "Guia de Dimensões dos Banners (5 Locais)"}</span>
            </button>
          </div>
        </div>

        {/* Guia Expansível de Dimensões para todos os 5 locais */}
        {showDimensionGuide && (
          <div className="mb-6 rounded-xl border border-amber-500/30 bg-[#07090F] p-4 text-xs">
            <div className="mb-3 flex items-center justify-between border-b border-motorsport-border pb-2">
              <div className="flex items-center gap-2">
                <Info className="h-4 w-4 text-amber-400" />
                <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-400">
                  Especificações Técnicas de Dimensões por Local do Site
                </span>
              </div>
              <span className="text-[10px] text-slate-400">Dimensões oficiais para designers e patrocinadores</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(Object.keys(SPONSOR_SLOT_GUIDES) as SponsorSlot[]).map((slotKey) => {
                const guide = SPONSOR_SLOT_GUIDES[slotKey];
                const isSelected = sponsorSlot === slotKey;
                return (
                  <div
                    key={slotKey}
                    onClick={() => setSponsorSlot(slotKey)}
                    className={`cursor-pointer rounded-lg border p-3 transition ${
                      isSelected
                        ? "border-amber-500 bg-amber-500/10 shadow-lg shadow-amber-500/10"
                        : "border-motorsport-border/80 bg-[#0B0E17] hover:border-slate-600"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-display text-[11px] font-bold uppercase text-white truncate">
                        {guide.title}
                      </span>
                      {isSelected && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.2 font-mono text-[9px] font-bold text-amber-300 border border-amber-500/30">
                          Selecionado
                        </span>
                      )}
                    </div>
                    <div className="space-y-1 text-[11px] text-slate-300">
                      <div>
                        <span className="text-slate-400">Recomendado: </span>
                        <strong className="text-amber-400 font-mono">{guide.recommendedDimensions}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400">Proporção: </span>
                        <span>{guide.aspectRatio}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Formato: </span>
                        <span>{guide.idealFormat}</span>
                      </div>
                      <p className="mt-1 text-[10px] text-slate-400 leading-tight">
                        {guide.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Formulário de Inserção de Novo Patrocinador */}
          <div className="lg:col-span-5 rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
            <h3 className="mb-3 font-display text-xs font-bold uppercase tracking-wider text-amber-400">
              Adicionar Novo Banner de Patrocinador
            </h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!sponsorImageUrl) {
                  setError("Envie uma imagem do computador ou informe a URL do banner.");
                  return;
                }
                callAdminApi(
                  {
                    action: "ADD_SPONSOR",
                    name: sponsorName,
                    slot: sponsorSlot,
                    imageUrl: sponsorImageUrl,
                    tagline: sponsorTagline,
                    targetUrl: sponsorTargetUrl,
                  },
                  `Patrocinador '${sponsorName}' adicionado com sucesso!`
                );
                setSponsorName("");
                clearSponsorImage();
                setSponsorTagline("");
                setSponsorTargetUrl("");
              }}
              className="space-y-3.5 text-xs"
            >
              <div>
                <label className="mb-1 block font-semibold uppercase text-slate-300">
                  Nome do Patrocinador / Marca
                </label>
                <input
                  type="text"
                  required
                  value={sponsorName}
                  onChange={(e) => setSponsorName(e.target.value)}
                  placeholder="Ex: Banco Diplomacia / Pirelli / Petrobras"
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-slate-300">
                  Local Estratégico no Site
                </label>
                <select
                  value={sponsorSlot}
                  onChange={(e) => setSponsorSlot(e.target.value as SponsorSlot)}
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                >
                  {(Object.keys(SPONSOR_SLOT_LABELS) as SponsorSlot[]).map(
                    (slotKey) => (
                      <option key={slotKey} value={slotKey}>
                        {SPONSOR_SLOT_LABELS[slotKey]}
                      </option>
                    )
                  )}
                </select>

                {/* Card de especificações técnicas do slot selecionado */}
                {SPONSOR_SLOT_GUIDES[sponsorSlot] && (
                  <div className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-[11px] text-slate-300">
                    <div className="flex items-center gap-1.5 font-bold text-amber-400">
                      <Info className="h-3.5 w-3.5 shrink-0" />
                      <span>Dimensões para {SPONSOR_SLOT_GUIDES[sponsorSlot].title}:</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>
                        Resolução: <strong className="font-mono text-white">{SPONSOR_SLOT_GUIDES[sponsorSlot].recommendedDimensions}</strong>
                      </span>
                      <span>
                        Proporção: <strong className="text-white">{SPONSOR_SLOT_GUIDES[sponsorSlot].aspectRatio}</strong>
                      </span>
                      <span>
                        Formato ideal: <strong className="text-white">{SPONSOR_SLOT_GUIDES[sponsorSlot].idealFormat}</strong>
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Seletor de Origem da Imagem: Upload vs URL */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="font-semibold uppercase text-slate-300">
                    Imagem do Banner / Logotipo
                  </label>
                  <div className="flex rounded-lg border border-motorsport-border bg-[#08090E] p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setSponsorImageSource("UPLOAD")}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold transition ${
                        sponsorImageSource === "UPLOAD"
                          ? "bg-amber-500 text-black"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <Upload className="h-3 w-3" />
                      <span>Enviar Arquivo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSponsorImageSource("URL")}
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold transition ${
                        sponsorImageSource === "URL"
                          ? "bg-amber-500 text-black"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      <LinkIcon className="h-3 w-3" />
                      <span>Inserir URL</span>
                    </button>
                  </div>
                </div>

                {sponsorImageSource === "UPLOAD" ? (
                  <div className="space-y-2">
                    <label className="relative flex min-h-[96px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-motorsport-border bg-[#08090E] p-4 text-center transition hover:border-amber-500/70 hover:bg-black/60">
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleSponsorFileChange(file);
                        }}
                      />
                      {isProcessingImage ? (
                        <div className="flex items-center gap-2 text-amber-400 font-semibold">
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
                          <span>Otimizando imagem para o portal...</span>
                        </div>
                      ) : uploadedFileName ? (
                        <div className="flex flex-col items-center gap-1">
                          <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                            <Check className="h-4 w-4" />
                            <span>Arquivo selecionado: {uploadedFileName}</span>
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {uploadedFileSize} • {uploadedDimensions} — Clique para substituir
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-slate-400">
                          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/60 text-slate-300">
                            <Upload className="h-4 w-4" />
                          </div>
                          <div className="text-slate-200 font-bold">
                            Clique ou arraste a imagem do patrocinador aqui
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Suporta PNG, JPG, WEBP e SVG (otimização e preservação de transparência automáticas)
                          </div>
                        </div>
                      )}
                    </label>

                    {uploadedFileName && (
                      <div className="flex items-center justify-between px-1 text-[11px]">
                        <span className="text-slate-400">
                          Dimensões detectadas: <strong className="font-mono text-white">{uploadedDimensions}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={clearSponsorImage}
                          className="text-red-400 hover:underline hover:text-red-300 font-semibold"
                        >
                          Remover Imagem
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <input
                      type="url"
                      value={sponsorImageUrl}
                      onChange={(e) => {
                        setSponsorImageUrl(e.target.value);
                        setUploadedFileName("");
                        setUploadedFileSize("");
                        setUploadedDimensions("");
                      }}
                      placeholder="https://exemplo.com/banner-patrocinador.png"
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                    <div className="text-[10px] text-slate-400">
                      Cole um link direto para a imagem hospedada (PNG, JPG, WEBP, SVG).
                    </div>
                  </div>
                )}
              </div>

              {/* Preview Dinâmico do Banner */}
              {sponsorImageUrl && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold uppercase text-slate-300">Prévia de Exibição</span>
                    <span className="text-[10px] text-amber-400 font-mono">
                      Banner Panorâmico
                    </span>
                  </div>
                  <div className="relative h-32 w-full overflow-hidden rounded-xl border border-motorsport-border bg-black/60 p-2 flex items-center justify-center">
                    <img
                      src={sponsorImageUrl}
                      alt="Preview do Patrocinador"
                      className="max-h-full w-full object-cover rounded-lg"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = "none";
                      }}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold uppercase text-slate-300">
                  Slogan / Texto Curto (Opcional)
                </label>
                <input
                  type="text"
                  value={sponsorTagline}
                  onChange={(e) => setSponsorTagline(e.target.value)}
                  placeholder="Ex: Fornecedor Oficial da Temporada I"
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold uppercase text-slate-300">
                  Link de Destino ao Clicar (Opcional)
                </label>
                <input
                  type="url"
                  value={sponsorTargetUrl}
                  onChange={(e) => setSponsorTargetUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading || isProcessingImage}
                className="w-full rounded-xl bg-amber-500 py-2.5 font-bold uppercase text-black transition hover:bg-amber-400 disabled:opacity-50"
              >
                {isProcessingImage ? "Processando Imagem..." : "Publicar Banner de Patrocinador"}
              </button>
            </form>
          </div>

          {/* Lista de Banners Ativos */}
          <div className="lg:col-span-7 rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
            <h3 className="mb-3 font-display text-xs font-bold uppercase tracking-wider text-white">
              Banners de Patrocinadores Publicados ({sponsors.length})
            </h3>

            {sponsors.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-motorsport-border p-6 text-center text-xs text-slate-400">
                Nenhum banner de patrocinador inserido ainda. Os espaços estratégicos exibem o quadro reservado até você publicar o primeiro banner ao lado.
              </div>
            ) : (
              <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {sponsors.map((sp) => (
                  <div
                    key={sp.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-motorsport-border bg-[#08090E] p-3 sm:flex-row sm:items-center"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-motorsport-border bg-black/60 flex items-center justify-center">
                        <img
                          src={sp.imageUrl}
                          alt={sp.name}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display text-xs font-bold uppercase text-white truncate">
                          {sp.name}
                        </div>
                        <div className="mt-0.5 text-[10px] font-semibold text-amber-400 truncate">
                          {SPONSOR_SLOT_LABELS[sp.slot] || sp.slot}
                        </div>
                        {sp.tagline && (
                          <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                            {sp.tagline}
                          </div>
                        )}
                        {sp.targetUrl && (
                          <a
                            href={sp.targetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-amber-400 hover:underline"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span className="truncate max-w-[200px]">{sp.targetUrl}</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        callAdminApi(
                          {
                            action: "DELETE_SPONSOR",
                            sponsorId: sp.id,
                          },
                          `Banner de '${sp.name}' removido.`
                        )
                      }
                      disabled={loading}
                      className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-[11px] font-bold text-red-300 hover:bg-red-500/25"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remover</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Painel de Patrocinadores das Equipes — Exclusivo ADMIN */}
      {isAdmin && (
        <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-amber-400" />
              <h2 className="font-display text-base font-bold uppercase text-white">
                Patrocinadores das Equipes
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300 border border-amber-500/30">
                Acesso Exclusivo Administrador
              </span>
            </div>
          </div>

          <p className="mb-6 text-xs text-slate-300">
            Defina ou atualize o patrocinador oficial exclusivo de cada escuderia homologada. O banner e a marca serão exibidos com destaque no showroom oficial da equipe na página da escuderia. Apenas administradores têm permissão para editar os patrocínios.
          </p>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Formulário de Configuração do Patrocinador da Equipe */}
            <div className="lg:col-span-5 rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
              <h3 className="mb-3 font-display text-xs font-bold uppercase tracking-wider text-amber-400">
                Configurar Patrocinador Oficial da Escuderia
              </h3>

              {approvedTeams.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-400">
                  Nenhuma escuderia homologada no momento.
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!selectedTeamForSponsor) {
                      setError("Selecione uma escuderia.");
                      return;
                    }
                    if (!teamSponsorLogoUrl && !teamSponsorName) {
                      setError("Informe ao menos o nome ou envie a imagem do patrocinador.");
                      return;
                    }
                    const targetTeam = approvedTeams.find((t) => t.id === selectedTeamForSponsor);
                    callAdminApi(
                      {
                        action: "UPDATE_TEAM_SPONSOR",
                        teamId: selectedTeamForSponsor,
                        sponsorName: teamSponsorName,
                        sponsorLogoUrl: teamSponsorLogoUrl,
                        sponsorTagline: teamSponsorTagline,
                        sponsorTargetUrl: teamSponsorTargetUrl,
                      },
                      `Patrocinador da escuderia '${targetTeam?.name}' salvo com sucesso!`
                    );
                  }}
                  className="space-y-3.5 text-xs"
                >
                  <div>
                    <label className="mb-1 block font-semibold uppercase text-slate-300">
                      Escuderia Selecionada
                    </label>
                    <select
                      value={selectedTeamForSponsor}
                      onChange={(e) => handleSelectTeamForSponsor(e.target.value)}
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white focus:border-amber-500 focus:outline-none"
                    >
                      {approvedTeams.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.shortName}) {t.sponsorName ? `— [Patrocinador: ${t.sponsorName}]` : "— [Sem Patrocinador]"}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold uppercase text-slate-300">
                      Nome do Patrocinador / Marca
                    </label>
                    <input
                      type="text"
                      required
                      value={teamSponsorName}
                      onChange={(e) => setTeamSponsorName(e.target.value)}
                      placeholder="Ex: Petronas / Oracle / Santander / Shell / Red Bull"
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  {/* Informação de dimensões recomendadas */}
                  <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-2.5 text-[11px] text-slate-300">
                    <div className="flex items-center gap-1.5 font-bold text-amber-400">
                      <Info className="h-3.5 w-3.5 shrink-0" />
                      <span>Dimensões para o Banner da Escuderia:</span>
                    </div>
                    <div className="mt-1 space-y-0.5">
                      <div>
                        Recomendado: <strong className="font-mono text-white">1920 × 400 px</strong> ou <strong className="font-mono text-white">1200 × 280 px</strong>
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Proporção: Panorâmica (~5:1 a 16:9). Para logotipo contido, use PNG transparente (600 × 200 px).
                      </div>
                    </div>
                  </div>

                  {/* Upload vs URL para a Escuderia */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="font-semibold uppercase text-slate-300">
                        Banner / Logotipo do Patrocinador
                      </label>
                      <div className="flex rounded-lg border border-motorsport-border bg-[#08090E] p-0.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setTeamSponsorImageSource("UPLOAD")}
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold transition ${
                            teamSponsorImageSource === "UPLOAD"
                              ? "bg-amber-500 text-black"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          <Upload className="h-3 w-3" />
                          <span>Upload</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTeamSponsorImageSource("URL")}
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-bold transition ${
                            teamSponsorImageSource === "URL"
                              ? "bg-amber-500 text-black"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          <LinkIcon className="h-3 w-3" />
                          <span>Link Web</span>
                        </button>
                      </div>
                    </div>

                    {teamSponsorImageSource === "UPLOAD" ? (
                      <div className="space-y-2">
                        <label className="relative flex min-h-[96px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-motorsport-border bg-[#08090E] p-4 text-center transition hover:border-amber-500/70 hover:bg-black/60">
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp,image/svg+xml"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleTeamSponsorFileChange(file);
                            }}
                          />
                          {isProcessingTeamSponsorImage ? (
                            <div className="flex items-center gap-2 text-amber-400 font-semibold">
                              <span className="h-4 w-4 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
                              <span>Processando banner da equipe...</span>
                            </div>
                          ) : teamSponsorFileName ? (
                            <div className="flex flex-col items-center gap-1">
                              <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
                                <Check className="h-4 w-4" />
                                <span>{teamSponsorFileName}</span>
                              </div>
                              <span className="text-[10px] text-slate-400">
                                {teamSponsorFileSize} • {teamSponsorDimensions} — Clique para substituir
                              </span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-1.5 text-slate-400">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/60 text-slate-300">
                                <Upload className="h-4 w-4" />
                              </div>
                              <div className="text-slate-200 font-bold">
                                Clique ou arraste o banner do patrocinador aqui
                              </div>
                              <div className="text-[10px] text-slate-400">
                                PNG, JPG, WEBP e SVG (otimização e preservação de transparência)
                              </div>
                            </div>
                          )}
                        </label>

                        {teamSponsorFileName && (
                          <div className="flex items-center justify-between px-1 text-[11px]">
                            <span className="text-slate-400">
                              Resolução: <strong className="font-mono text-white">{teamSponsorDimensions}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={clearTeamSponsorImage}
                              className="text-red-400 hover:underline hover:text-red-300 font-semibold"
                            >
                              Remover Arquivo
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <input
                          type="url"
                          value={teamSponsorLogoUrl}
                          onChange={(e) => {
                            setTeamSponsorLogoUrl(e.target.value);
                            setTeamSponsorFileName("");
                            setTeamSponsorFileSize("");
                            setTeamSponsorDimensions("");
                          }}
                          placeholder="https://exemplo.com/banner-patrocinador-equipe.png"
                          className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                        />
                        <div className="text-[10px] text-slate-400">
                          Cole o link direto da imagem hospedada.
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Prévia do Banner da Escuderia */}
                  {teamSponsorLogoUrl && (
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                        <span className="font-semibold uppercase text-slate-300">Prévia na Página da Escuderia</span>
                        <span className="text-[10px] text-amber-400 font-mono">Quadro de Destaque</span>
                      </div>
                      <div className="relative h-28 w-full overflow-hidden rounded-xl border border-motorsport-border bg-black/60 p-2 flex items-center justify-center">
                        <img
                          src={teamSponsorLogoUrl}
                          alt="Preview do Patrocinador da Equipe"
                          className="max-h-full max-w-full object-contain rounded-lg"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = "none";
                          }}
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block font-semibold uppercase text-slate-300">
                      Slogan / Descrição do Patrocínio (Opcional)
                    </label>
                    <input
                      type="text"
                      value={teamSponsorTagline}
                      onChange={(e) => setTeamSponsorTagline(e.target.value)}
                      placeholder="Ex: Parceiro Técnico Oficial de Alta Performance"
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold uppercase text-slate-300">
                      Link do Site Oficial do Patrocinador (Opcional)
                    </label>
                    <input
                      type="url"
                      value={teamSponsorTargetUrl}
                      onChange={(e) => setTeamSponsorTargetUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex gap-2 pt-1">
                    {approvedTeams.find((t) => t.id === selectedTeamForSponsor)?.sponsorName && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetTeam = approvedTeams.find((t) => t.id === selectedTeamForSponsor);
                          if (!confirm(`Deseja remover o patrocinador oficial da escuderia '${targetTeam?.name}'?`)) return;
                          callAdminApi(
                            {
                              action: "UPDATE_TEAM_SPONSOR",
                              teamId: selectedTeamForSponsor,
                              sponsorName: "",
                              sponsorLogoUrl: "",
                              sponsorTagline: "",
                              sponsorTargetUrl: "",
                            },
                            `Patrocinador removido da escuderia '${targetTeam?.name}'.`
                          );
                          setTeamSponsorName("");
                          clearTeamSponsorImage();
                          setTeamSponsorTagline("");
                          setTeamSponsorTargetUrl("");
                        }}
                        disabled={loading}
                        className="rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2.5 font-bold uppercase text-red-300 hover:bg-red-500/25 disabled:opacity-50"
                      >
                        Remover
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={loading || isProcessingTeamSponsorImage}
                      className="flex-1 rounded-xl bg-amber-500 py-2.5 font-bold uppercase text-black transition hover:bg-amber-400 disabled:opacity-50"
                    >
                      {isProcessingTeamSponsorImage ? "Processando Imagem..." : "Salvar Patrocinador da Equipe"}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Listagem de Escuderias e seus respectivos Patrocinadores Oficiais */}
            <div className="lg:col-span-7 rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-xs font-bold uppercase tracking-wider text-white">
                  Escuderias Homologadas & Patrocínios Ativos ({approvedTeams.length})
                </h3>
                <span className="text-[10px] text-slate-400">
                  {approvedTeams.filter((t) => Boolean(t.sponsorName || t.sponsorLogoUrl)).length} com Patrocinador Oficial
                </span>
              </div>

              {approvedTeams.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center rounded-xl border border-dashed border-motorsport-border p-6 text-center text-xs text-slate-400">
                  Nenhuma escuderia homologada encontrada.
                </div>
              ) : (
                <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
                  {approvedTeams.map((team) => {
                    const hasSponsor = Boolean(team.sponsorName || team.sponsorLogoUrl);
                    const isSelected = selectedTeamForSponsor === team.id;

                    return (
                      <div
                        key={team.id}
                        className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition sm:flex-row sm:items-center ${
                          isSelected
                            ? "border-amber-500/80 bg-amber-500/5 shadow-lg shadow-amber-500/5"
                            : "border-motorsport-border bg-[#08090E] hover:border-slate-600"
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Badge de Cor / Sigla da Equipe */}
                          <div
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg font-display text-xs font-black shadow"
                            style={{
                              backgroundColor: team.primaryColor,
                              color: getTeamFontColorHex(team.logoUrl, team.primaryColor),
                            }}
                          >
                            {team.shortName}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-display text-xs font-bold uppercase text-white truncate">
                                {team.name}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                ({team.ownerName})
                              </span>
                            </div>

                            {hasSponsor ? (
                              <div className="mt-1 flex items-center gap-2">
                                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300 border border-amber-500/30">
                                  {team.sponsorName || "Patrocinador Oficial"}
                                </span>
                                {team.sponsorTagline && (
                                  <span className="text-[10px] text-slate-400 truncate max-w-[200px]">
                                    {team.sponsorTagline}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="mt-0.5 text-[10px] text-slate-500 italic">
                                Sem patrocinador oficial vinculado
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Thumbnail do Patrocinador e Botão de Ação */}
                        <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                          {team.sponsorLogoUrl && (
                            <div className="h-10 w-16 overflow-hidden rounded border border-motorsport-border bg-black/60 flex items-center justify-center">
                              <img
                                src={team.sponsorLogoUrl}
                                alt={team.sponsorName || "Logo"}
                                className="max-h-full max-w-full object-contain"
                              />
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => handleSelectTeamForSponsor(team.id)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold uppercase transition ${
                              isSelected
                                ? "bg-amber-500 text-black"
                                : "border border-motorsport-border bg-[#0B0E17] text-slate-300 hover:border-amber-500/50 hover:text-white"
                            }`}
                          >
                            {isSelected ? "Editando" : "Gerenciar"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Central de Comunicados Gerais e Notificações de Pista (Treinos, Corridas e Avisos) */}
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-amber-400" />
            <h2 className="font-display text-base font-bold uppercase text-white">
              Transmissão de Notificações Gerais de Pista (FIA Broadcast)
            </h2>
          </div>
          <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
            Geral p/ Todos os Jogadores
          </span>
        </div>

        <p className="mb-4 text-xs text-slate-300">
          Envie comunicados oficiais sobre horários de treinos livres, sessões de classificação, abertura do grid ou início iminente de corridas. A notificação aparecerá no sino de alertas de todos os usuários logados.
        </p>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!broadcastTitle || !broadcastMessage) return;
            setBroadcastSending(true);
            try {
              const res = await fetch("/api/notifications", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "BROADCAST_GENERAL",
                  title: broadcastTitle,
                  message: broadcastMessage,
                }),
              });
              if (res.ok) {
                setSuccess("Comunicado oficial de pista transmitido a todos os pilotos e escuderias!");
                setBroadcastTitle("");
                setBroadcastMessage("");
                await invalidatePersistentCache();
                router.refresh();
              } else {
                setError("Falha ao disparar comunicado.");
              }
            } finally {
              setBroadcastSending(false);
            }
          }}
          className="grid gap-4 rounded-xl border border-motorsport-border bg-[#0B0E17] p-4 sm:grid-cols-12 text-xs"
        >
          <div className="sm:col-span-4">
            <label className="mb-1 block font-semibold uppercase text-slate-300">
              Título do Comunicado
            </label>
            <input
              type="text"
              required
              value={broadcastTitle}
              onChange={(e) => setBroadcastTitle(e.target.value)}
              placeholder="Ex: Treino Livre #1 Aberto / Corrida às 20h"
              className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-6">
            <label className="mb-1 block font-semibold uppercase text-slate-300">
              Mensagem Oficial de Pista
            </label>
            <input
              type="text"
              required
              value={broadcastMessage}
              onChange={(e) => setBroadcastMessage(e.target.value)}
              placeholder="Ex: Pista liberada em Interlagos para voltas de reconhecimento e estratégia de pneus."
              className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={broadcastSending}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold uppercase text-black hover:bg-amber-400 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{broadcastSending ? "Enviando..." : "Transmitir"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* 3. Gerenciamento de Usuários, Recuperação de Senhas & Rule de Editor (Exclusivo ADMIN) */}
      {isAdmin && (
        <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6 space-y-6">
          <div className="flex flex-col gap-1 border-b border-motorsport-border/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-amber-400" />
              <h2 className="font-display text-base font-bold uppercase text-white">
                Contas de Usuários, Recuperação de Senhas & Cargos
              </h2>
            </div>
            <span className="text-[11px] text-slate-400">
              Recupere e redefina senhas esquecidas de jogadores, consulte credenciais e configure permissões de Editor.
            </span>
          </div>

          {/* Feedback de Senha Redefinida com Copiar para WhatsApp */}
          {lastResetFeedback && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    <Check className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-bold text-white text-sm">
                      Senha de {lastResetFeedback.userName} redefinida com sucesso!
                    </p>
                    <p className="text-slate-300 mt-0.5">
                      Login: <strong className="text-white font-mono">{lastResetFeedback.login}</strong> • Nova Senha:{" "}
                      <span className="font-mono bg-black/70 border border-amber-500/40 px-2 py-0.5 rounded text-amber-300 font-bold">
                        {lastResetFeedback.newPass}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        `Olá ${lastResetFeedback.userName}! Sua senha no Diplomacia Motorsport foi redefinida para:\n\nLogin: ${lastResetFeedback.login}\nSenha: ${lastResetFeedback.newPass}\n\nAcesse: https://diplomaciamotorsport.up.railway.app/login`,
                        "whatsapp-msg"
                      )
                    }
                    className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 font-bold uppercase text-white hover:bg-emerald-500 transition shadow-sm"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedKey === "whatsapp-msg" ? "Mensagem Copiada!" : "Copiar Msg para Jogador"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLastResetFeedback(null)}
                    className="rounded-lg border border-slate-700 px-2.5 py-2 text-slate-400 hover:text-white text-xs"
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Grid: Criar Editor (coluna 5) + Instruções Rápidas (coluna 7) */}
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Criar / Configurar Conta de Editor */}
            <div className="lg:col-span-5 rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
              <h3 className="mb-2 font-display text-xs font-bold uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
                <Shield className="h-4 w-4" />
                Criar ou Configurar Conta de Editor
              </h3>
              <p className="text-[11px] text-slate-400 mb-3">
                Cria uma credencial que tem acesso a fotos de pistas, patrocinadores e notícias em /admin.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  callAdminApi(
                    {
                      action: "CREATE_EDITOR_ACCOUNT",
                      name: editorNameInput,
                      login: editorLoginInput,
                      password: editorPasswordInput,
                    },
                    `Conta de Editor '${editorNameInput}' habilitada com sucesso!`
                  );
                  setEditorNameInput("");
                  setEditorLoginInput("");
                  setEditorPasswordInput("");
                }}
                className="space-y-3 text-xs"
              >
                <div>
                  <label className="mb-1 block font-semibold uppercase text-slate-300">
                    Nome do Editor
                  </label>
                  <input
                    type="text"
                    required
                    value={editorNameInput}
                    onChange={(e) => setEditorNameInput(e.target.value)}
                    placeholder="Ex: Comissário Visual / Editor Oficial"
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-slate-300">
                    Login de Acesso (para entrar em /admin)
                  </label>
                  <input
                    type="text"
                    required
                    value={editorLoginInput}
                    onChange={(e) => setEditorLoginInput(e.target.value)}
                    placeholder="Ex: editor@dpmotor.com"
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold uppercase text-slate-300">
                    Senha de Acesso
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={editorPasswordInput}
                    onChange={(e) => setEditorPasswordInput(e.target.value)}
                    placeholder="Mínimo de 4 caracteres"
                    className="w-full rounded-lg border border-motorsport-border bg-[#08090E] px-3 py-2 text-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-purple-600 py-2.5 font-bold uppercase text-white transition hover:bg-purple-500 disabled:opacity-50"
                >
                  Habilitar Conta de Editor
                </button>
              </form>
            </div>

            {/* Dica / Info Box sobre Segurança */}
            <div className="lg:col-span-7 flex flex-col justify-between rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
              <div>
                <h3 className="mb-2 font-display text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                  <Info className="h-4 w-4" />
                  Como Funciona a Recuperação de Senhas
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Pilotos ou chefes de equipe que esqueceram a senha podem solicitar uma redefinição diretamente a você.
                </p>
                <ul className="mt-3 space-y-2 text-xs text-slate-400">
                  <li className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><strong>Visualizar Senha Atual:</strong> Você pode clicar no ícone do olho na lista abaixo para conferir qual senha estava cadastrada para aquele usuário.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><strong>Redefinir Senha:</strong> Clique em <span className="text-amber-300 font-semibold">Redefinir Senha</span> para gerar uma senha aleatória instantânea (ou digitar uma customizada) e salvar no banco de dados.</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-amber-400 font-bold">•</span>
                    <span><strong>Histórico Auditado:</strong> Toda redefinição de senha gera um registro imutável no AuditLog para total transparência.</span>
                  </li>
                </ul>
              </div>

              <div className="mt-4 rounded-lg border border-slate-800 bg-[#08090E] p-3 text-[11px] text-slate-400">
                Total de jogadores cadastrados no banco: <strong className="text-white">{users.length}</strong>
              </div>
            </div>
          </div>

          {/* Painel Completo de Usuários Cadastrados */}
          <div className="rounded-xl border border-motorsport-border bg-[#0B0E17] p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-white flex items-center gap-2">
                  <Users className="h-4 w-4 text-emerald-400" />
                  Gerenciamento de Jogadores Cadastrados
                </h3>
                <p className="text-xs text-slate-400">
                  {users.length} contas registradas • Consulte logins, senhas e redefina acessos
                </p>
              </div>

              {/* Barra de Busca */}
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  placeholder="Filtrar por nome, login, equipe..."
                  className="w-full rounded-lg border border-motorsport-border bg-[#08090E] pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none"
                />
              </div>
            </div>

            {users.length === 0 ? (
              <p className="text-xs text-slate-400">Nenhum usuário cadastrado até o momento.</p>
            ) : (
              <div className="max-h-[500px] space-y-2.5 overflow-y-auto pr-1 text-xs">
                {users
                  .filter((u) => {
                    if (!userSearchQuery.trim()) return true;
                    const q = userSearchQuery.toLowerCase();
                    return (
                      u.name.toLowerCase().includes(q) ||
                      (u.email && u.email.toLowerCase().includes(q)) ||
                      (u.driverName && u.driverName.toLowerCase().includes(q)) ||
                      (u.teamName && u.teamName.toLowerCase().includes(q))
                    );
                  })
                  .map((u) => {
                    const isEditor = u.role === "EDITOR";
                    const isResetting = resettingUserId === u.id;
                    const isRevealed = Boolean(revealedPasswords[u.id]);

                    return (
                      <div
                        key={u.id}
                        className={`rounded-xl border transition p-3.5 ${
                          isResetting
                            ? "border-amber-500/60 bg-[#0E1017] shadow-lg shadow-amber-950/20"
                            : "border-motorsport-border bg-[#08090E] hover:border-slate-600"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          {/* Info Principal */}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-white">{u.name}</span>
                              <span
                                className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  isEditor
                                    ? "border border-purple-500/40 bg-purple-500/20 text-purple-300"
                                    : "bg-slate-800 text-slate-400"
                                }`}
                              >
                                {u.role}
                              </span>
                              {u.driverName && (
                                <span className="rounded bg-red-950/40 border border-red-500/30 px-2 py-0.5 text-[10px] font-bold text-red-300">
                                  🏎️ {u.driverName}
                                </span>
                              )}
                              {u.teamName && (
                                <span className="rounded bg-blue-950/40 border border-blue-500/30 px-2 py-0.5 text-[10px] font-bold text-blue-300">
                                  🏢 {u.teamName}
                                </span>
                              )}
                            </div>

                            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                              <span>
                                Login: <strong className="text-slate-200 font-mono">{u.email || "Sem email"}</strong>
                              </span>
                              <span>•</span>
                              <div className="flex items-center gap-1.5">
                                <span>Senha atual:</span>
                                {isRevealed ? (
                                  <span className="rounded bg-black/70 px-2 py-0.5 font-mono text-[11px] font-bold text-amber-300 border border-amber-500/30">
                                    {u.password || "Sem senha cadastrada"}
                                  </span>
                                ) : (
                                  <span className="tracking-widest font-mono text-slate-500 text-xs">••••••••</span>
                                )}
                                <button
                                  type="button"
                                  title={isRevealed ? "Ocultar senha" : "Ver senha atual"}
                                  onClick={() =>
                                    setRevealedPasswords((prev) => ({
                                      ...prev,
                                      [u.id]: !prev[u.id],
                                    }))
                                  }
                                  className="p-1 rounded text-slate-400 hover:text-white transition"
                                >
                                  {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                </button>
                                {u.password && (
                                  <button
                                    type="button"
                                    title="Copiar senha atual"
                                    onClick={() => copyText(u.password!, `pass-${u.id}`)}
                                    className="p-1 rounded text-slate-400 hover:text-amber-400 transition"
                                  >
                                    {copiedKey === `pass-${u.id}` ? (
                                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Botões de Ação */}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={loading}
                              onClick={() => handleStartPasswordReset(u)}
                              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold uppercase transition ${
                                isResetting
                                  ? "bg-amber-500 text-black font-extrabold"
                                  : "border border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25"
                              }`}
                            >
                              <KeyRound className="h-3.5 w-3.5" />
                              {isResetting ? "Fechar" : "Redefinir Senha"}
                            </button>

                            <button
                              type="button"
                              disabled={loading}
                              onClick={() =>
                                callAdminApi(
                                  {
                                    action: "SET_USER_ROLE",
                                    userId: u.id,
                                    role: isEditor ? "PLAYER" : "EDITOR",
                                  },
                                  isEditor
                                    ? `Permissão de Editor removida de ${u.name}.`
                                    : `${u.name} agora possui a rule de EDITOR!`
                                )
                              }
                              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold uppercase transition ${
                                isEditor
                                  ? "border border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25"
                                  : "border border-purple-500/40 bg-purple-500/15 text-purple-300 hover:bg-purple-500/25"
                              }`}
                            >
                              {isEditor ? "Remover Editor" : "Tornar Editor"}
                            </button>
                          </div>
                        </div>

                        {/* Formulário de Redefinição Inline */}
                        {isResetting && (
                          <form
                            onSubmit={(e) => handleConfirmPasswordReset(e, u)}
                            className="mt-3.5 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3.5 text-xs space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/20 pb-2">
                              <span className="font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                                <Lock className="h-3.5 w-3.5" />
                                Redefinir Senha de {u.name}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                Login do Jogador: <strong className="text-white font-mono">{u.email}</strong>
                              </span>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-12 items-end">
                              <div className="sm:col-span-6">
                                <label className="block mb-1 font-semibold text-slate-300">
                                  Nova Senha (mín. 4 caracteres)
                                </label>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    required
                                    minLength={4}
                                    value={resetPasswordInput}
                                    onChange={(e) => setResetPasswordInput(e.target.value)}
                                    placeholder="Digite ou gere uma senha..."
                                    className="flex-1 rounded-lg border border-amber-500/40 bg-[#08090E] px-3 py-1.5 font-mono text-xs text-white focus:border-amber-400 focus:outline-none"
                                  />
                                  <button
                                    type="button"
                                    title="Gerar nova senha aleatória"
                                    onClick={() => setResetPasswordInput(generateRandomPassword())}
                                    className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-slate-300 hover:text-white hover:bg-slate-700 text-[11px] font-semibold transition"
                                  >
                                    <RefreshCw className="h-3 w-3" />
                                    Gerar
                                  </button>
                                </div>
                              </div>

                              <div className="sm:col-span-6">
                                <label className="block mb-1 font-semibold text-slate-300">
                                  Motivo (para histórico do AuditLog)
                                </label>
                                <input
                                  type="text"
                                  value={resetPasswordReason}
                                  onChange={(e) => setResetPasswordReason(e.target.value)}
                                  placeholder="Ex: Jogador esqueceu a senha e solicitou reset..."
                                  className="w-full rounded-lg border border-slate-700 bg-[#08090E] px-3 py-1.5 text-xs text-white focus:border-slate-500 focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-amber-500/20">
                              <button
                                type="button"
                                onClick={() => setResettingUserId(null)}
                                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 transition"
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                disabled={loading}
                                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold uppercase text-black hover:bg-amber-400 transition disabled:opacity-50 shadow-sm"
                              >
                                {loading ? "Salvando..." : "Confirmar Nova Senha"}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 4. Log Imutável de Auditoria Administrativa (Exclusivo ADMIN) */}
      {isAdmin && (
      <section className="rounded-2xl border border-motorsport-border bg-motorsport-surface p-6">
        <div className="mb-4 flex items-center gap-2">
          <FileText className="h-5 w-5 text-blue-400" />
          <h2 className="font-display text-base font-bold uppercase text-white">
            Registro Oficial de Auditoria Imutável (AuditLog)
          </h2>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-400">
            Nenhuma operação administrativa registrada ainda.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-motorsport-border text-[10px] uppercase text-slate-400">
                  <th className="py-2.5 pl-2">Data / Hora</th>
                  <th className="py-2.5">Ação</th>
                  <th className="py-2.5">Resumo da Operação</th>
                  <th className="py-2.5">Justificativa / Motivo</th>
                  <th className="py-2.5 pr-2">Responsável</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-motorsport-border/60">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 pl-2 font-mono text-[11px] text-slate-400">
                      {new Date(log.createdAt).toLocaleString("pt-BR")}
                    </td>
                    <td className="py-2.5">
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                        {log.actionType}
                      </span>
                    </td>
                    <td className="py-2.5 font-semibold text-white">
                      {log.summary}
                    </td>
                    <td className="py-2.5 text-slate-300">{log.reason}</td>
                    <td className="py-2.5 pr-2 text-slate-400">
                      {log.adminName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      {/* Modal de Gerenciamento do Grid de Largada */}
      {gridModalRace && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-motorsport-border bg-[#0B0E17] p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-motorsport-border/70 pb-3">
              <div>
                <span className="font-mono text-xs uppercase text-cyan-400">
                  Etapa #{gridModalRace.roundNumber}
                </span>
                <h3 className="font-display text-lg font-bold uppercase text-white">
                  Gerenciar Grid de Largada: {gridModalRace.name}
                </h3>
              </div>
              <button
                onClick={() => setGridModalRace(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {gridLoading ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Carregando dados do grid...
              </div>
            ) : (
              <div className="space-y-6">
                {/* Seção 1: Pilotos no Grid Atual */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-amber-400">
                      Pilotos no Grid de Largada ({gridCurrentEntries.length})
                    </h4>
                    <span className="text-[11px] text-slate-400">
                      Clique em Remover para tirar um piloto indevido do grid
                    </span>
                  </div>

                  {gridCurrentEntries.length === 0 ? (
                    <div className="rounded-xl border border-motorsport-border/60 bg-[#08090E] p-4 text-center text-xs text-slate-400">
                      Nenhum piloto no grid de largada.
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto rounded-xl border border-motorsport-border/70 bg-[#08090E]">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-[#0D111D] text-[10px] font-bold uppercase text-slate-400">
                          <tr>
                            <th className="py-2 pl-3">Pos</th>
                            <th className="py-2">Piloto</th>
                            <th className="py-2">Escuderia</th>
                            <th className="py-2 text-right">Tempo Qualy</th>
                            <th className="py-2 pr-3 text-center">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-motorsport-border/50 font-mono">
                          {gridCurrentEntries.map((entry) => {
                            const candidateMatch = gridCandidates.find(
                              (c) => c.id === entry.driverId
                            );
                            const isOwnerCandidate = candidateMatch?.isOwner;
                            return (
                              <tr
                                key={entry.driverId}
                                className="hover:bg-slate-800/30"
                              >
                                <td className="py-2 pl-3 font-bold text-white">
                                  P{entry.position}
                                </td>
                                <td className="py-2 font-sans font-semibold text-white">
                                  #{entry.driverNumber} {entry.driverName}{" "}
                                  <span className="font-mono text-[10px] text-slate-400">
                                    ({entry.driverCode})
                                  </span>
                                </td>
                                <td className="py-2 font-sans">
                                  <span className="inline-flex items-center gap-1.5 text-slate-300">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{
                                        backgroundColor: entry.teamColor,
                                      }}
                                    />
                                    {entry.teamName}
                                  </span>
                                </td>
                                <td className="py-2 text-right text-slate-300">
                                  {entry.qualyTimeMs
                                    ? (entry.qualyTimeMs / 1000).toFixed(3) + "s"
                                    : "N/A"}
                                </td>
                                <td className="py-2 pr-3 text-center">
                                  <button
                                    onClick={() =>
                                      handleRemoveDriverFromModal(
                                        entry.driverId,
                                        entry.driverName,
                                        Boolean(isOwnerCandidate)
                                      )
                                    }
                                    title="Remover piloto do grid desta etapa"
                                    className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-300 hover:bg-red-500/30"
                                  >
                                    Remover
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Seção 2: Pilotos Fora do Grid (Candidatos) */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <h4 className="font-display text-xs font-bold uppercase tracking-wider text-emerald-400">
                        Pilotos Disponíveis Fora do Grid ({gridCandidates.length})
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Adicione novos inscritos ou pilotos de escuderias recém-criadas ao fim do grid
                      </p>
                    </div>
                    {gridCandidates.length > 0 && (
                      <button
                        onClick={handleAddAllEligibleToModal}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold uppercase text-white hover:bg-emerald-500"
                      >
                        + Adicionar Todos
                      </button>
                    )}
                  </div>

                  {gridCandidates.length === 0 ? (
                    <div className="rounded-xl border border-motorsport-border/60 bg-[#08090E] p-4 text-center text-xs text-slate-400">
                      Não há outros pilotos cadastrados fora do grid.
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto rounded-xl border border-motorsport-border/70 bg-[#08090E]">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-[#0D111D] text-[10px] font-bold uppercase text-slate-400">
                          <tr>
                            <th className="py-2 pl-3">Piloto</th>
                            <th className="py-2">Escuderia</th>
                            <th className="py-2">Papel / Status</th>
                            <th className="py-2 pr-3 text-center">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-motorsport-border/50 font-mono">
                          {gridCandidates.map((c) => (
                            <tr key={c.id} className="hover:bg-slate-800/30">
                              <td className="py-2 pl-3 font-sans font-semibold text-white">
                                #{c.number} {c.name}{" "}
                                <span className="font-mono text-[10px] text-slate-400">
                                  ({c.code})
                                </span>
                              </td>
                              <td className="py-2 font-sans">
                                <span className="inline-flex items-center gap-1.5 text-slate-300">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: c.teamColor }}
                                  />
                                  {c.teamName}
                                </span>
                              </td>
                              <td className="py-2 font-sans text-[11px]">
                                {c.isOwner && (
                                  <span className="mr-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                    Chefe da Escuderia
                                  </span>
                                )}
                                {c.isTitular ? (
                                  <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                    Titular
                                  </span>
                                ) : (
                                  <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300">
                                    Não-Titular
                                  </span>
                                )}
                                {c.teamStatus !== "APPROVED" && (
                                  <span className="ml-1 rounded bg-yellow-500/20 px-1.5 py-0.5 text-[10px] text-yellow-300">
                                    {c.teamStatus}
                                  </span>
                                )}
                              </td>
                              <td className="py-2 pr-3 text-center">
                                <button
                                  onClick={() =>
                                    handleAddDriverToModal(c.id, c.name)
                                  }
                                  title="Adicionar este piloto às últimas colocações do grid"
                                  className="rounded bg-emerald-600/30 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-600/50"
                                >
                                  + Adicionar ao Grid
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                onClick={() => setGridModalRace(null)}
                className="rounded-xl border border-motorsport-border px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
