import { Loader2 } from 'lucide-react';
import { PresentationTourView } from '../components/presentation/PresentationTourView';
import { useTenant } from '../context/TenantContext';

export function DemoPresentationApp() {
  const { studio, servicos, loading } = useTenant();

  if (loading || !studio) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-4">
        <div className="flex items-center gap-2 text-sm text-zinc-600">
          <Loader2 className="h-5 w-5 animate-spin" />
          Carregando prévia...
        </div>
      </div>
    );
  }

  return <PresentationTourView studio={studio} servicos={servicos} />;
}
