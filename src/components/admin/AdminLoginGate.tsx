import { useState } from 'react';
import { Loader2, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { canManageStudio } from '../../lib/adminAccess';
import { StudioAvatar } from '../StudioAvatar';
import type { Studio } from '../../types/domain';

interface AdminLoginGateProps {
  studio: Studio;
  isDemo: boolean;
}

export function AdminLoginGate({ studio, isDemo }: AdminLoginGateProps) {
  const { user, loading, signInWithGoogle, signInWithEmail, signInDemoUser, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="flex items-center gap-2 text-sm text-zinc-600">
          <Loader2 className="h-5 w-5 animate-spin" />
          Verificando acesso administrativo...
        </div>
      </div>
    );
  }

  // Já autenticada, mas o UID não corresponde ao ownerId do estúdio nem é super-admin
  if (user && !canManageStudio(user, studio.ownerId)) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-zinc-900">Acesso restrito</h1>
          <p className="mt-2 text-sm text-zinc-600">
            A conta <strong>{user.email || user.nome}</strong> não é a administradora de{' '}
            <strong>{studio.nome}</strong>.
          </p>
          <button
            type="button"
            onClick={logout}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-4 py-3 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            <LogOut className="h-4 w-4" />
            Sair e entrar com a conta da dona
          </button>
        </div>
      </div>
    );
  }

  const handleDemoAdmin = () => {
    signInDemoUser({
      uid: studio.ownerId,
      nome: `Admin (${studio.nome})`,
      email: 'admin@demo.agendanabio.app.br',
      whatsapp: '11999990000',
    });
  };

  const handleGoogle = async () => {
    setError(null);
    if (isDemo) {
      handleDemoAdmin();
      return;
    }
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar com Google.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isDemo) {
      handleDemoAdmin();
      return;
    }
    setBusy(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'E-mail ou senha inválidos.');
    } finally {
      setBusy(false);
    }
  };

  const adminLogoUrl = studio.logoUrl?.endsWith('/logo.png')
    ? studio.logoUrl.replace(/\/logo\.png$/, '/admin-logo.png')
    : studio.logoUrl;

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col items-center text-center">
          <StudioAvatar name={studio.nome} logoUrl={adminLogoUrl} size="md" />
          <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-500">
            <Lock className="h-3.5 w-3.5" />
            Painel Administrativo
          </div>
          <h1 className="mt-1 text-xl font-bold text-zinc-900">{studio.nome}</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Entre com a conta da proprietária para gerenciar agenda, serviços e horários.
          </p>
        </div>

        {isDemo && (
          <div className="mt-5 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-center">
            <p className="text-xs text-zinc-600">
              No modo demonstração você pode acessar o painel da dona instantaneamente:
            </p>
            <button
              type="button"
              onClick={handleDemoAdmin}
              className="mt-3 w-full rounded-xl px-4 py-3 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--studio-primary)',
                color: 'var(--studio-primary-fg)',
              }}
            >
              Entrar como Administradora (Demo)
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-2xl border border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 disabled:opacity-60"
        >
          Entrar com Google
        </button>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-zinc-200" />
          <span className="text-xs text-zinc-400">ou com e-mail</span>
          <div className="h-px flex-1 bg-zinc-200" />
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-3">
          <div>
            <label htmlFor="admin-email" className="mb-1 block text-xs font-semibold text-zinc-700">
              E-mail
            </label>
            <input
              id="admin-email"
              name="email"
              type="email"
              autoComplete="email"
              required={!isDemo}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@seuestudio.com.br"
              className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
            />
          </div>
          <div>
            <label htmlFor="admin-password" className="mb-1 block text-xs font-semibold text-zinc-700">
              Senha
            </label>
            <input
              id="admin-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required={!isDemo}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Sua senha"
              className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
            />
          </div>

          {error && (
            <p className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-60"
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Entrar no painel
          </button>
        </form>
      </div>
    </div>
  );
}
