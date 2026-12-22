import { Bell, CheckCircle2 } from 'lucide-react';
import type { Servico, Studio } from '../../types/domain';

interface DemoPushNotificationCardProps {
  studio: Studio;
  firstService?: Servico;
  compact?: boolean;
}

export function DemoPushNotificationCard({
  studio,
  firstService,
  compact = false,
}: DemoPushNotificationCardProps) {
  const serviceLabel = firstService?.nome || 'Atendimento';

  if (compact) {
    return (
      <div className="flex items-start gap-2.5 rounded-2xl border border-zinc-200/90 bg-white/95 p-3 shadow-md backdrop-blur-md">
        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
          style={{
            backgroundColor: 'var(--studio-primary)',
            color: 'var(--studio-primary-fg)',
          }}
        >
          <Bell className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-[11px] font-bold text-zinc-900">
              Novo agendamento · {studio.nome}
            </p>
            <span className="shrink-0 text-[10px] text-zinc-400">agora</span>
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-zinc-600">
            Mariana Souza reservou <strong>{serviceLabel}</strong> para amanhã às 10:00.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-start gap-3 rounded-2xl border border-zinc-200/90 bg-white p-3.5 shadow-sm">
        <div
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-2xs"
          style={{
            backgroundColor: 'var(--studio-primary)',
            color: 'var(--studio-primary-fg)',
          }}
        >
          <Bell className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 text-left">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs font-bold text-zinc-900">
              Novo agendamento: Mariana Souza
            </p>
            <span className="shrink-0 text-[10px] font-medium text-zinc-400">agora</span>
          </div>
          <p className="mt-0.5 text-xs leading-snug text-zinc-600">
            Amanhã às 10:00 · <strong>{serviceLabel}</strong>. O horário já ficou bloqueado na sua agenda.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/80 p-3 text-left">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        <p className="text-xs leading-snug text-emerald-900">
          <strong>Lembrete automático 30 min antes:</strong> sua cliente recebe um aviso no celular para evitar faltas e esquecimentos.
        </p>
      </div>
    </div>
  );
}
