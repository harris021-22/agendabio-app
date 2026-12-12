import { Calendar, LayoutGrid, Shield, SlidersHorizontal } from 'lucide-react';

export type SwitcherActiveView = 'bio' | 'book' | 'admin';

interface TopModeSwitcherProps {
  activeView: SwitcherActiveView;
  onSelectBio: () => void;
  onSelectBook: () => void;
  onSelectAdmin: () => void;
  onCustomizeDemo?: () => void;
}

export function TopModeSwitcher({
  activeView,
  onSelectBio,
  onSelectBook,
  onSelectAdmin,
  onCustomizeDemo,
}: TopModeSwitcherProps) {
  const items: Array<{
    id: SwitcherActiveView;
    label: string;
    icon: typeof LayoutGrid;
    onClick: () => void;
  }> = [
    { id: 'bio', label: 'Link na Bio', icon: LayoutGrid, onClick: onSelectBio },
    { id: 'book', label: 'Agendamentos', icon: Calendar, onClick: onSelectBook },
    { id: 'admin', label: 'Admin', icon: Shield, onClick: onSelectAdmin },
  ];

  return (
    <div className="sticky top-0 z-50 border-b border-black/8 bg-white/85 px-3 py-2 backdrop-blur-md">
      <div
        role="tablist"
        aria-label="Alternar visualização"
        className="mx-auto flex max-w-md items-center gap-1 rounded-2xl bg-zinc-100/90 p-1"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={item.onClick}
              className={`transition-surface flex flex-auto items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-semibold sm:px-3.5 ${
                active ? 'shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
              style={
                active
                  ? {
                      backgroundColor: 'var(--studio-primary)',
                      color: 'var(--studio-primary-fg)',
                    }
                  : undefined
              }
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {onCustomizeDemo && (
        <div className="mx-auto mt-1.5 flex max-w-md items-center justify-between px-1">
          <span className="text-[11px] font-medium text-zinc-500">
            Prévia personalizada
          </span>
          <button
            type="button"
            onClick={onCustomizeDemo}
            className="transition-surface inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:border-zinc-300 hover:text-zinc-900"
          >
            <SlidersHorizontal className="h-3 w-3 shrink-0" />
            Trocar modelo / cores
          </button>
        </div>
      )}
    </div>
  );
}
