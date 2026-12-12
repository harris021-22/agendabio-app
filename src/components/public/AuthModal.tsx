import { useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { formatWhatsappMask, normalizeWhatsappDigits } from '../../lib/formatters';
import type { UsuarioProfile } from '../../types/domain';

interface AuthModalProps {
  open: boolean;
  isDemo: boolean;
  onClose: () => void;
  onAuthenticated: (profile: UsuarioProfile) => void;
  subtitle?: string;
}

export function AuthModal({
  open,
  isDemo,
  onClose,
  onAuthenticated,
  subtitle = 'Entre em segundos para confirmar e receber seus lembretes.',
}: AuthModalProps) {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, signInDemoUser } = useAuth();

  const [tab, setTab] = useState<'register' | 'login'>('register');
  const [nome, setNome] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [googleWhatsapp, setGoogleWhatsapp] = useState('');
  const [needsWhatsappAfterGoogle, setNeedsWhatsappAfterGoogle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogleClick = async () => {
    setError(null);
    if (isDemo) {
      const profile = signInDemoUser({
        uid: 'demo-cliente-uid',
        nome: nome.trim() || 'Visitante Demonstração',
        email: 'visitante@demo.agendanabio.app.br',
        whatsapp: normalizeWhatsappDigits(googleWhatsapp || whatsapp) || '11999990000',
      });
      onAuthenticated(profile);
      return;
    }

    setBusy(true);
    try {
      const profile = await signInWithGoogle(normalizeWhatsappDigits(googleWhatsapp));
      if (!profile.whatsapp && !needsWhatsappAfterGoogle) {
        setNeedsWhatsappAfterGoogle(true);
        setBusy(false);
        return;
      }
      onAuthenticated(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar com o Google.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (isDemo) {
      const cleanPhone = normalizeWhatsappDigits(whatsapp);
      if (tab === 'register' && (!nome.trim() || cleanPhone.length < 10)) {
        setError('Informe seu nome e um WhatsApp com DDD válido.');
        return;
      }
      const profile = signInDemoUser({
        uid: 'demo-cliente-uid',
        nome: nome.trim() || 'Visitante Demonstração',
        email: email.trim() || 'visitante@demo.agendanabio.app.br',
        whatsapp: cleanPhone || '11999990000',
      });
      onAuthenticated(profile);
      return;
    }

    setBusy(true);
    try {
      if (tab === 'login') {
        const profile = await signInWithEmail(email, password);
        onAuthenticated(profile);
      } else {
        const cleanPhone = normalizeWhatsappDigits(whatsapp);
        if (!nome.trim()) throw new Error('Informe seu nome completo.');
        if (cleanPhone.length < 10) throw new Error('Informe seu WhatsApp com DDD.');
        if (password.length < 6) throw new Error('A senha deve ter pelo menos 6 caracteres.');

        const profile = await registerWithEmail({
          nome,
          email,
          password,
          whatsapp: cleanPhone,
        });
        onAuthenticated(profile);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao autenticar. Verifique os dados.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
      <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-zinc-900">Identifique-se para confirmar</h2>
            <p className="mt-1 text-sm text-zinc-600">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {isDemo && (
          <div className="mb-4 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600">
            Modo demonstração ativo: o acesso simula o login sem criar conta real.
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogleClick}
          disabled={busy}
          className="transition-surface flex w-full items-center justify-center gap-2.5 rounded-2xl border border-zinc-300 bg-white px-4 py-3 text-sm font-semibold text-zinc-900 hover:bg-zinc-50 disabled:opacity-60"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          Entrar com Google (1 clique)
        </button>

        {needsWhatsappAfterGoogle && (
          <div className="mt-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
            <label className="block text-xs font-semibold text-zinc-700">
              Para finalizar, informe seu WhatsApp com DDD
            </label>
            <div className="mt-2 flex gap-2">
              <input
                type="tel"
                value={googleWhatsapp}
                onChange={(e) => setGoogleWhatsapp(formatWhatsappMask(e.target.value))}
                placeholder="(11) 99999-9999"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900"
              />
              <button
                type="button"
                onClick={handleGoogleClick}
                className="rounded-xl px-4 py-2 text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--studio-primary)',
                  color: 'var(--studio-primary-fg)',
                }}
              >
                Continuar
              </button>
            </div>
          </div>
        )}

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-zinc-200" />
          <span className="text-xs text-zinc-400">ou com e-mail e senha</span>
          <div className="h-px flex-1 bg-zinc-200" />
        </div>

        <div className="mb-4 grid grid-cols-2 rounded-xl bg-zinc-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold ${
              tab === 'register' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
            }`}
          >
            Criar conta
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`rounded-lg py-2 text-xs font-semibold ${
              tab === 'login' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600'
            }`}
          >
            Já tenho conta
          </button>
        </div>

        <form onSubmit={handleSubmitForm} className="space-y-3">
          {tab === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  Seu nome
                </label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex: Ana Paula Silva"
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-zinc-700">
                  WhatsApp (para contato se necessário)
                </label>
                <input
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(formatWhatsappMask(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">E-mail</label>
            <input
              type="email"
              required={!isDemo}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seuemail@exemplo.com"
              className="w-full rounded-xl border border-zinc-300 px-3.5 py-2.5 text-sm outline-none focus:border-zinc-900"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-zinc-700">Senha</label>
            <input
              type="password"
              required={!isDemo}
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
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
            className="transition-surface flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-sm font-semibold disabled:opacity-60"
            style={{
              backgroundColor: 'var(--studio-primary)',
              color: 'var(--studio-primary-fg)',
            }}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {tab === 'register' ? 'Criar conta e continuar' : 'Entrar e continuar'}
          </button>
        </form>
      </div>
    </div>
  );
}
