import { LoadingContent } from '@/components/loading-content';

export default function Loading() {
  return <div className="mx-auto w-full max-w-3xl space-y-6"><h1 className="text-2xl font-semibold">Abrir chamado</h1><LoadingContent label="Carregando formulário…" shape="opening" /></div>;
}
