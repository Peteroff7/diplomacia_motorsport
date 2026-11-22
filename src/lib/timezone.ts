/**
 * Utilitários de fuso horário oficiais da Diplomacia Motorsport.
 * Todas as corridas, cronogramas e eventos operam no horário oficial de Brasília (America/Sao_Paulo, UTC-3).
 */

export const BRAZIL_TIMEZONE = "America/Sao_Paulo";

/**
 * Formata data e hora garantindo exibição no horário de Brasília (UTC-3),
 * independentemente de o código estar executando no servidor (UTC) ou no cliente.
 */
export function formatBrazilDateTime(
  dateInput: Date | string | number | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return "";
  const date = typeof dateInput === "object" && dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(date.getTime())) return "";

  return date.toLocaleString("pt-BR", {
    timeZone: BRAZIL_TIMEZONE,
    ...options,
  });
}

/**
 * Formata apenas a data garantindo exibição no horário de Brasília (UTC-3).
 */
export function formatBrazilDate(
  dateInput: Date | string | number | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return "";
  const date = typeof dateInput === "object" && dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(date.getTime())) return "";

  return date.toLocaleDateString("pt-BR", {
    timeZone: BRAZIL_TIMEZONE,
    ...options,
  });
}

/**
 * Converte uma data/ISO para o formato aceito por inputs HTML datetime-local (YYYY-MM-DDTHH:mm),
 * representando o horário real de Brasília.
 */
export function toBrazilDatetimeLocal(
  dateInput: Date | string | number | null | undefined
): string {
  if (!dateInput) return "";
  const date = typeof dateInput === "object" && dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(date.getTime())) return "";

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: BRAZIL_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || "";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  let hour = get("hour");
  if (hour === "24") hour = "00";
  const minute = get("minute");

  return `${year}-${month}-${day}T${hour}:${minute}`;
}

/**
 * Interpreta uma string de data/hora vinda de input datetime-local ou payload JSON.
 * Se não houver especificação de timezone (ex: "2026-11-22T12:00"), assume o fuso de Brasília (-03:00).
 */
export function parseBrazilDatetimeLocal(
  value: string | Date | null | undefined
): Date | undefined {
  if (!value) return undefined;
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? undefined : value;
  }

  const s = String(value).trim();
  if (!s) return undefined;

  // Se já tiver timezone explícito (Z ou offset +/-HH:mm ou +/-HH)
  if (/(Z|[+-]\d{2}(:?\d{2})?)$/i.test(s)) {
    const d = new Date(s);
    return isNaN(d.getTime()) ? undefined : d;
  }

  // Se for formato YYYY-MM-DDTHH:mm ou YYYY-MM-DDTHH:mm:ss
  const withTimezone =
    s.length === 16 ? `${s}:00-03:00` : s.length === 19 ? `${s}-03:00` : s;

  const d = new Date(withTimezone);
  return isNaN(d.getTime()) ? undefined : d;
}

