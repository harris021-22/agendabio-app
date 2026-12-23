export type PublicSurface = 'bio' | 'app';
export type BookingAppTab = 'home' | 'book' | 'mine';
export type BookingStep = 'services' | 'datetime' | 'confirm' | 'success';
export type AdminTab = 'agenda' | 'servicos' | 'caixa' | 'horarios' | 'config';

const BOOKING_TAB_SET = new Set<BookingAppTab>(['home', 'book', 'mine']);
const ADMIN_TAB_SET = new Set<AdminTab>(['agenda', 'servicos', 'caixa', 'horarios', 'config']);

const STEP_TO_PARAM: Record<BookingStep, string | null> = {
  services: null,
  datetime: 'data',
  confirm: 'confirmar',
  success: 'confirmado',
};

const PARAM_TO_STEP: Record<string, BookingStep> = {
  data: 'datetime',
  confirmar: 'confirm',
  confirmado: 'success',
};

export interface PublicNavState {
  surface: PublicSurface;
  appTab: BookingAppTab;
  bookingStep: BookingStep;
}

export function parsePublicNavState(search: string, standalone: boolean): PublicNavState {
  const params = new URLSearchParams(search);
  const aba = params.get('aba');
  const rawTab = params.get('tab') as BookingAppTab | null;
  const rawPasso = params.get('passo') || '';

  const surface: PublicSurface =
    aba === 'agendar'
      ? 'app'
      : aba === 'bio'
        ? 'bio'
        : standalone
          ? 'app'
          : 'bio';

  const appTab: BookingAppTab =
    rawTab && BOOKING_TAB_SET.has(rawTab) ? rawTab : 'home';

  const bookingStep: BookingStep =
    appTab === 'book' && PARAM_TO_STEP[rawPasso] ? PARAM_TO_STEP[rawPasso] : 'services';

  return { surface, appTab, bookingStep };
}

export function buildPublicSearch(
  currentSearch: string,
  next: {
    surface: PublicSurface;
    appTab?: BookingAppTab;
    bookingStep?: BookingStep;
  }
): string {
  const params = new URLSearchParams(currentSearch);

  if (next.surface === 'bio') {
    params.set('aba', 'bio');
    params.delete('tab');
    params.delete('passo');
  } else {
    params.set('aba', 'agendar');
    const tab = next.appTab || 'home';
    if (tab === 'home') {
      params.delete('tab');
      params.delete('passo');
    } else if (tab === 'mine') {
      params.set('tab', 'mine');
      params.delete('passo');
    } else {
      params.set('tab', 'book');
      const passoParam = next.bookingStep ? STEP_TO_PARAM[next.bookingStep] : null;
      if (passoParam) {
        params.set('passo', passoParam);
      } else {
        params.delete('passo');
      }
    }
  }

  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function parseAdminTab(search: string): AdminTab {
  const rawTab = new URLSearchParams(search).get('tab') as AdminTab | null;
  return rawTab && ADMIN_TAB_SET.has(rawTab) ? rawTab : 'agenda';
}

export function buildAdminSearch(currentSearch: string, tab: AdminTab): string {
  const params = new URLSearchParams(currentSearch);
  params.delete('aba');
  params.delete('passo');
  if (tab === 'agenda') {
    params.delete('tab');
  } else {
    params.set('tab', tab);
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function canHistoryGoBack(): boolean {
  if (typeof window === 'undefined') return false;
  const state = window.history.state as { idx?: number } | null;
  return typeof state?.idx === 'number' && state.idx > 0;
}
