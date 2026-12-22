import { Loader2 } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PresentationTourView } from '../components/presentation/PresentationTourView';
import { useTenant } from '../context/TenantContext';
import { normalizeNicho } from '../lib/demoPresets';
import type { StudioNicho } from '../types/domain';

const NICHO_CHIPS: Array<{ id: StudioNicho; label: string }> = [
  { id: 'cilios', label: 'Cílios' },
  { id: 'unhas', label: 'Unhas' },
  { id: 'barbearia', label: 'Barbearia' },
  { id: 'estetica', label: 'Estética' },
];

export function LandingPage() {
  const { studio, servicos, loading } = useTenant();
  const location = useLocation();
  const navigate = useNavigate();

  const activeNicho = normalizeNicho(new URLSearchParams(location.search).get('nicho'));

  const handleSelectNicho = (nextNicho: StudioNicho) => {
    const params = new URLSearchParams(location.search);
    params.set('nicho', nextNicho);
    navigate({ pathname: location.pathname, search: `?${params.toString()}` }, { replace: true });
  };

  if (loading || !studio) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="flex items-center gap-2 text-sm text-zinc-600">
          <Loader2 className="h-5 w-5 animate-spin" />
          Carregando demonstração...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      {/* Faixa compacta para o lead testar o modelo do próprio segmento */}
      <div className="border-b border-black/8 bg-white/95 px-3 py-2">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2">
          <span className="shrink-0 text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
            Modelo:
          </span>
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto">
            {NICHO_CHIPS.map((item) => {
              const active = activeNicho === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNicho(item.id)}
                  className="transition-surface shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--studio-primary)',
                          borderColor: 'var(--studio-primary)',
                          color: 'var(--studio-primary-fg)',
                        }
                      : {
                          backgroundColor: '#ffffff',
                          borderColor: '#e4e4e7',
                          color: '#52525b',
                        }
                  }
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <PresentationTourView studio={studio} servicos={servicos} />
    </div>
  );
}
