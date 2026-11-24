import { LoadingContent } from '@/components/loading-content';

export default function Loading() {
  return <div className="mx-auto w-full max-w-[1600px] p-3 sm:p-5"><LoadingContent label="Carregando chamado…" shape="detail" /></div>;
}
