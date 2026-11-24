import { Skeleton } from '@/components/ui/skeleton';
import { LoadingContent } from '@/components/loading-content';

export default function Loading() {
  return <><div className="page-heading"><h1>Administração</h1><Skeleton className="h-4 w-64" /></div><div className="mb-5 flex justify-between border-b pb-3"><Skeleton className="h-9 w-44" /><Skeleton className="h-9 w-32" /></div><div className="grid items-start gap-5 lg:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.6fr)]"><div className="space-y-4 rounded-xl border p-4"><Skeleton className="h-9 w-full" /><LoadingContent label="Carregando pessoas…" shape="adminList" /></div><div className="min-h-80 rounded-xl border p-6"><LoadingContent label="Carregando detalhes…" shape="userDetail" /></div></div></>;
}
