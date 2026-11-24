import { Skeleton } from '@/components/ui/skeleton';
import { LoadingContent } from '@/components/loading-content';

export default function Loading() {
  return <div className="min-w-0 space-y-6 p-4 md:p-8">
    <div className="flex flex-wrap items-center justify-between gap-4"><div className="space-y-2"><h1 className="text-2xl font-semibold">Minhas solicitações</h1><Skeleton className="h-4 w-64" /></div><div className="flex gap-2"><Skeleton className="size-9" /><Skeleton className="h-9 w-32" /><Skeleton className="h-9 w-28" /></div></div>
    <div className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2"><Skeleton className="col-span-full mx-auto h-4 w-20" />{[0, 1].map(i => <div className="space-y-2" key={i}><Skeleton className="h-3 w-24" /><Skeleton className="h-9 w-full" /></div>)}</div>
    <LoadingContent label="Carregando chamados…" shape="table" />
  </div>;
}
