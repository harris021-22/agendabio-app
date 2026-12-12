export function formatCurrencyBRL(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatDurationPt(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}

export function formatDatePtLong(dateStr: string): string {
  const dt = new Date(`${dateStr}T12:00:00-03:00`);
  return dt.toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    timeZone: 'America/Sao_Paulo',
  });
}

export function formatDatePtShort(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d}/${m}/${y}`;
}

export function normalizeWhatsappDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export function formatWhatsappMask(raw: string): string {
  const digits = normalizeWhatsappDigits(raw).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function buildWhatsappChatUrl(phone: string, message?: string): string {
  const digits = normalizeWhatsappDigits(phone);
  const full = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  const base = `https://wa.me/${full}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}
