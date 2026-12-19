import {
  Briefcase,
  Calendar,
  Clock,
  Loader2,
  LogOut,
  Settings,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TopModeSwitcher } from '../components/TopModeSwitcher';
import { PwaInstallBanner } from '../components/PwaInstallBanner';
import { PushNotificationBanner } from '../components/PushNotificationBanner';
import { AdminAgendaTab } from '../components/admin/AdminAgendaTab';
import { AdminConfigTab } from '../components/admin/AdminConfigTab';
import { AdminHorariosTab } from '../components/admin/AdminHorariosTab';
import { AdminLoginGate } from '../components/admin/AdminLoginGate';
import { AdminServicosTab } from '../components/admin/AdminServicosTab';
import { useAuth } from '../context/AuthContext';
import { useTenant } from '../context/TenantContext';
import { useDynamicPwaMeta } from '../hooks/useDynamicPwaMeta';
import { canManageStudio } from '../lib/adminAccess';
import {
  buildAdminSearch,
  parseAdminTab,
  type AdminTab,
} from '../lib/navigationState';

export function AdminStudioApp() {
  const { resolution, studio, servicos, loading, error, isDemo, basePath } = useTenant();
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const activeTab = parseAdminTab(location.search);

  const selectTab = (tab: AdminTab) => {
    const nextSearch = buildAdminSearch(location.search, tab);
    if (nextSearch === location.search) return;
    navigate({ pathname: location.pathname, search: nextSearch });
  };

  useDynamicPwaMeta(resolution, studio, 'admin');

  const buildPublicUrl = (aba?: 'bio' | 'agendar') => {
    const params = new URLSearchParams(location.search);
    params.delete('tab');
    params.delete('passo');
    if (aba) {
      params.set('aba', aba);
    } else {
      params.delete('aba');
    }
    const qs = params.toString();
    const root = basePath || '/';
    return `${root}${qs ? `?${qs}` : ''}`;
  };

  const buildCustomizeUrl = () => {
    const params = new URLSearchParams(location.search);
    params.delete('aba');
    params.delete('tab');
    params.delete('passo');
    const qs = params.toString();
    return `/${qs ? `?${qs}` : ''}`;
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="flex items-center gap-2 text-sm text-zinc-600">
          <Loader2 className="h-5 w-5 animate-spin" />
          Carregando painel administrativo...
        </div>
      </div>
    );
  }

  if (error || !studio) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-xs">
          <h1 className="text-lg font-bold text-zinc-900">Estúdio não encontrado</h1>
          <p className="mt-2 text-sm text-zinc-600">
            {error || 'Verifique o endereço digitado.'}
          </p>
        </div>
      </div>
    );
  }

  if (!canManageStudio(user, studio.ownerId)) {
    return (
      <div className="min-h-dvh">
        {isDemo && (
          <TopModeSwitcher
            activeView="admin"
            onSelectBio={() => navigate(buildPublicUrl('bio'))}
            onSelectBook={() => navigate(buildPublicUrl('agendar'))}
            onSelectAdmin={() => {}}
            onCustomizeDemo={() => navigate(buildCustomizeUrl())}
          />
        )}
        <AdminLoginGate studio={studio} isDemo={isDemo} />
      </div>
    );
  }

  return (
    <div className="min-h-dvh pb-20">
      {isDemo && (
        <TopModeSwitcher
          activeView="admin"
          onSelectBio={() => navigate(buildPublicUrl('bio'))}
          onSelectBook={() => navigate(buildPublicUrl('agendar'))}
          onSelectAdmin={() => {}}
          onCustomizeDemo={() => navigate(buildCustomizeUrl())}
        />
      )}

      <header className="border-b border-zinc-200 bg-white/90">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-zinc-900">{studio.nome}</p>
            <p className="text-xs text-zinc-500">Painel da administradora</p>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sair"
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sair
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-2xl space-y-4 px-4 pt-5">
        {activeTab !== 'config' && (
          <div className="space-y-2.5">
            <PwaInstallBanner studioName={studio.nome} mode="admin" compact />
            <PushNotificationBanner studio={studio} mode="admin" isDemo={isDemo} compact />
          </div>
        )}
        {activeTab === 'agenda' && (
          <AdminAgendaTab studio={studio} servicos={servicos} />
        )}
        {activeTab === 'servicos' && <AdminServicosTab servicos={servicos} />}
        {activeTab === 'horarios' && <AdminHorariosTab studio={studio} />}
        {activeTab === 'config' && (
          <AdminConfigTab studio={studio} isDemo={isDemo} />
        )}
      </main>

      <nav
        aria-label="Navegação administrativa"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200 bg-white/95 backdrop-blur-xs"
      >
        <div className="mx-auto grid h-16 max-w-2xl grid-cols-4">
          <button
            type="button"
            onClick={() => selectTab('agenda')}
            className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: activeTab === 'agenda' ? 'var(--studio-primary)' : '#71717a' }}
          >
            <Calendar className="h-5 w-5" />
            Agenda
          </button>
          <button
            type="button"
            onClick={() => selectTab('servicos')}
            className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: activeTab === 'servicos' ? 'var(--studio-primary)' : '#71717a' }}
          >
            <Briefcase className="h-5 w-5" />
            Serviços
          </button>
          <button
            type="button"
            onClick={() => selectTab('horarios')}
            className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: activeTab === 'horarios' ? 'var(--studio-primary)' : '#71717a' }}
          >
            <Clock className="h-5 w-5" />
            Horários
          </button>
          <button
            type="button"
            onClick={() => selectTab('config')}
            className="flex flex-col items-center justify-center gap-1 text-xs font-medium"
            style={{ color: activeTab === 'config' ? 'var(--studio-primary)' : '#71717a' }}
          >
            <Settings className="h-5 w-5" />
            Ajustes
          </button>
        </div>
      </nav>
    </div>
  );
}
