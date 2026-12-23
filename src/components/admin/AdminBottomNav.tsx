import { Briefcase, Calendar, Clock, Settings, Wallet } from 'lucide-react';
import type { AdminTab } from '../../lib/navigationState';

interface AdminBottomNavProps {
  activeTab: AdminTab;
  onSelectTab: (tab: AdminTab) => void;
  ariaLabel?: string;
}

const SIDE_ITEMS: Array<{
  id: Exclude<AdminTab, 'agenda'>;
  label: string;
  icon: typeof Briefcase;
}> = [
  { id: 'servicos', label: 'Serviços', icon: Briefcase },
  { id: 'caixa', label: 'Caixa', icon: Wallet },
  { id: 'horarios', label: 'Horários', icon: Clock },
  { id: 'config', label: 'Ajustes', icon: Settings },
];

export function AdminBottomNav({
  activeTab,
  onSelectTab,
  ariaLabel = 'Navegação administrativa',
}: AdminBottomNavProps) {
  const isAgendaActive = activeTab === 'agenda';

  const renderSideButton = (item: (typeof SIDE_ITEMS)[number]) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onSelectTab(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 pb-0.5 text-[11px] transition-colors ${
          isActive ? 'font-bold' : 'font-medium text-zinc-500 hover:text-zinc-800'
        }`}
        style={isActive ? { color: 'var(--studio-primary)' } : undefined}
      >
        <Icon className="h-5 w-5" strokeWidth={isActive ? 2.25 : 1.9} />
        <span>{item.label}</span>
      </button>
    );
  };

  return (
    <nav
      aria-label={ariaLabel}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <div className="mx-auto grid h-16 max-w-2xl grid-cols-5 items-end pb-1.5">
        {renderSideButton(SIDE_ITEMS[0])}
        {renderSideButton(SIDE_ITEMS[1])}

        {/* Botão central elevado em círculo — Agenda */}
        <button
          type="button"
          onClick={() => onSelectTab('agenda')}
          aria-current={isAgendaActive ? 'page' : undefined}
          className="group flex flex-col items-center justify-end gap-0.5 pb-0.5 text-[11px]"
        >
          <span
            className={`-mt-6 flex h-13 w-13 items-center justify-center rounded-full shadow-lg ring-4 ring-white transition-transform active:scale-95 ${
              isAgendaActive ? 'scale-105' : 'opacity-92 group-hover:scale-105 group-hover:opacity-100'
            }`}
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            <Calendar className="h-5 w-5" strokeWidth={isAgendaActive ? 2.3 : 2} />
          </span>
          <span
            className={isAgendaActive ? 'font-bold' : 'font-medium text-zinc-500'}
            style={isAgendaActive ? { color: 'var(--studio-primary)' } : undefined}
          >
            Agenda
          </span>
        </button>

        {renderSideButton(SIDE_ITEMS[2])}
        {renderSideButton(SIDE_ITEMS[3])}
      </div>
    </nav>
  );
}
