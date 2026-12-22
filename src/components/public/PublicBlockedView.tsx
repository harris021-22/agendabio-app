import { ArrowLeft, CalendarX2, MessageCircle } from 'lucide-react';
import { StudioAvatar } from '../StudioAvatar';
import type { Studio } from '../../types/domain';

interface PublicBlockedViewProps {
  studio: Studio;
  mode: 'booking_only' | 'full';
  onBackToBio?: () => void;
}

export function PublicBlockedView({ studio, mode, onBackToBio }: PublicBlockedViewProps) {
  const whatsappLink = studio.linksBio.find((l) => l.tipo === 'whatsapp')?.url;

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-xs">
        <div className="flex justify-center">
          <StudioAvatar name={studio.nome} logoUrl={studio.logoUrl} size="md" />
        </div>

        <div className="mx-auto mt-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-600">
          <CalendarX2 className="h-5 w-5" />
        </div>

        <h1 className="mt-3 text-lg font-bold text-zinc-900">
          {mode === 'full'
            ? 'Página temporariamente indisponível'
            : 'Agendamento online temporariamente indisponível'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-zinc-600">
          {mode === 'full'
            ? `No momento a página de ${studio.nome} está em manutenção. Tente novamente em breve.`
            : `Para verificar disponibilidade ou marcar seu horário em ${studio.nome}, entre em contato diretamente pelo WhatsApp.`}
        </p>

        <div className="mt-5 space-y-2.5">
          {whatsappLink && (
            <a
              href={whatsappLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3.5 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--studio-primary)',
                color: 'var(--studio-primary-fg)',
              }}
            >
              <MessageCircle className="h-4 w-4" />
              Falar pelo WhatsApp
            </a>
          )}

          {mode === 'booking_only' && onBackToBio && (
            <button
              type="button"
              onClick={onBackToBio}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar para o Link na Bio
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
