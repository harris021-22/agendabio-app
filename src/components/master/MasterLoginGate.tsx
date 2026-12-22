import { useState } from 'react';
import { Loader2, LogOut, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { isSuperAdminEmail } from '../../lib/adminAccess';

export function MasterLoginGate() {
  const { user, loading, signInWithGoogle, signInWithEmail, logout } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#FAF8F6] px-4">
        <div className="flex items-center gap-2 text-sm text-zinc-600">
          <Loader2 className="h-5 w-5 animate-spin" />
          Verificando acesso Master...
        </div>
      </div>
    );
  }

  if (user && !isSuperAdminEmail(user.email)) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#FAF8F6] px-4 py-8">
        <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-lg font-bold text-zinc-900">Acesso exclusivo Super Admin</h1>
          <p className="mt-2 text-sm text-zinc-600">
            A conta <strong>{user.email || user.nome}</strong> não tem permissão para acessar o
            painel Master.
          </p>
          <button
            type="button"
            onClick={logout}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-4 py-3 text-sm font-semibold text-white hover:bg-zinc-800"
          >
            <LogOut className="h-4 w-4" />
            Sair e trocar de conta
          </button>
        </div>
      </div>
    );
  }

  const handleGoogle = async () => {
    setError(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar com Google.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signInWithEmail(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'E-mail ou senha inválidos.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-[#FAF8F6] px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-900 text-white">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold text-zinc-900">Agenda na Bio · Master</h1>
          <p className="mt-1 text-sm text-zinc-600">
            Controle de clientes, bloqueios automáticos e pagamentos InfinitePay.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogle}
          disabled={busy}
          className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 disabled:opacity-60"
        >
          Entrar com Google
        </button>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-zinc-200" />
          <span className="text-xs text-zinc-400">ou com e-mail</span>
          <div className="h-px flex-1 bg-zinc-200" />
        </div>

        <form onSubmit={handleEmail} className="space-y-3">
          <div>
            <label htmlFor="master-email" className="mb-1 block text-xs font-semibold text-zinc-700">
              E-mail Super Admin
            </label>
            <input
              id="master-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
            />
          </div>
          <div>
            <label htmlFor="master-password" className="mb-1 block text-xs font-semibold text-zinc-700">
              Senha
            </label>
            <input
              id="master-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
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
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-zinc-900 py-3.5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            Entrar no painel Master
          </button>
        </form>
      </div>
    </div>
  );
}
