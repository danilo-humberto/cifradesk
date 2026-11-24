import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

function repeat(count: number, render: (index: number) => ReactNode) {
  return Array.from({ length: count }, (_, index) => render(index));
}

function Field({ height = 'h-4 w-2/3' }: { height?: string }) {
  return <div className="space-y-2"><Skeleton className="h-3 w-24 max-w-full" /><Skeleton className={height} /></div>;
}

function TableRows() {
  const cells = ['h-4 w-32', 'h-5 w-12', 'h-3 w-20', 'h-5 w-16', 'size-6 rounded-full', 'size-6 rounded-full', 'h-3 w-24', 'h-3 w-16', 'h-4 w-16'];
  return <div className="overflow-hidden border-y"><Table className="min-w-[1050px]">
    <TableHeader><TableRow>{cells.map((_, i) => <TableHead key={i} className="h-8"><Skeleton className="h-3 w-14" /></TableHead>)}</TableRow></TableHeader>
    <TableBody>{repeat(5, row => <TableRow key={row} className="h-10">{cells.map((size, i) => <TableCell className="py-1" key={i}><div className="flex items-center gap-2">{i === 0 && <Skeleton className="size-3.5 rounded-full" />}<Skeleton className={size} /></div></TableCell>)}</TableRow>)}</TableBody>
  </Table></div>;
}

function TicketList({ cards }: { cards: boolean }) {
  return <div className={cards ? 'grid gap-4 lg:grid-cols-2 2xl:grid-cols-3' : 'divide-y border-y'}>{repeat(3, i =>
    <div key={i} className={cards ? 'space-y-5 rounded-xl border px-5 py-6' : 'space-y-4 py-6'}>
      <div className="flex justify-between"><Skeleton className="h-6 w-1/2" /><Skeleton className="h-5 w-16" /></div><Skeleton className="h-4 w-16" />
      <div className={cards ? 'grid gap-4 sm:grid-cols-2' : 'grid gap-4 sm:grid-cols-2 xl:grid-cols-3'}>{repeat(6, j => <Field key={j} />)}</div>
    </div>)}</div>;
}

function Messages() {
  return <div className="space-y-4">{repeat(2, i => <div key={i} className="space-y-3 rounded-lg border p-4">
    <div className="flex items-center gap-2"><Skeleton className="size-8 rounded-full" /><Skeleton className="h-4 w-1/4" /><Skeleton className="h-5 w-16 rounded-full" /></div>
    <Skeleton className="h-4 w-5/6" /><Skeleton className="h-4 w-1/2" />
  </div>)}</div>;
}

function Detail() {
  return <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(22rem,1fr)]">
    <div className="space-y-5 p-1 sm:p-3"><div className="flex justify-between"><Skeleton className="h-8 w-1/2" /><Skeleton className="size-9" /></div><Skeleton className="h-6 w-16" />
      <div className="grid gap-4 border-t py-5 sm:grid-cols-2">{repeat(8, i => <Field key={i} height={i === 3 ? 'size-8 rounded-full' : 'h-5 w-24'} />)}</div>
      {['Solicitação', 'Anexos privados', 'Histórico operacional'].map(title => <div className="space-y-4 border-t py-5" key={title}><Skeleton className="h-6 w-32" /><Skeleton className="h-4 w-2/3" /></div>)}
    </div><div className="h-fit space-y-5 rounded-xl border p-3 sm:p-4"><Skeleton className="h-6 w-32" /><Skeleton className="h-4 w-5/6" /><Messages /></div>
  </div>;
}

function Opening() {
  return <div className="space-y-5 rounded-xl border p-5 sm:p-7"><Field height="h-12 w-full" /><Field height="h-36 w-full" />
    <Skeleton className="h-4 w-36" /><div className="grid grid-cols-2 gap-3"><Skeleton className="h-12" /><Skeleton className="h-12" /></div>
    {repeat(3, i => <Field key={i} height="h-12 w-full" />)}<Field height="h-40 w-full" /><Skeleton className="h-12 w-36" />
  </div>;
}

type Shape = 'queueKanban' | 'kanban' | 'table' | 'list' | 'cards' | 'detail' | 'opening' | 'messages' | 'history' | 'revisions' | 'attachments' | 'members' | 'choices' | 'directory' | 'adminList' | 'userDetail' | 'departmentDetail';

function Content({ shape }: { shape: Shape }) {
  switch (shape) {
    case 'table': return <TableRows />;
    case 'queueKanban': case 'kanban': return <div className="flex gap-3 overflow-hidden">{repeat(6, i => <div key={i} style={shape === 'queueKanban' ? { width: 'min(24rem, 92%)' } : undefined} className={`shrink-0 space-y-3 rounded-xl border p-3 ${shape === 'queueKanban' ? '' : 'w-72 max-w-[85%]'}`}><Skeleton className="h-5 w-24" /><Skeleton className="h-36 w-full" /></div>)}</div>;
    case 'list': case 'cards': return <TicketList cards={shape === 'cards'} />;
    case 'detail': return <Detail />;
    case 'opening': return <Opening />;
    case 'messages': return <Messages />;
    case 'userDetail': case 'departmentDetail': return <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3"><Skeleton className={shape === 'userDetail' ? 'size-12 rounded-full' : 'size-12 rounded-xl'} /><div className="flex-1 space-y-2"><Skeleton className="h-5 w-1/2" /><Skeleton className="h-3 w-2/3" /></div><Skeleton className="h-5 w-14 rounded-full" /></div>
      <Field height="h-9 w-full" />{shape === 'userDetail' && <Field height="h-9 w-full" />}<div className="flex gap-2"><Skeleton className="h-9 w-28" />{shape === 'departmentDetail' && <Skeleton className="ml-auto h-9 w-28" />}</div>
      {shape === 'userDetail' && <div className="space-y-3 border-t pt-5"><Skeleton className="h-4 w-24" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-9 w-36" /></div>}
    </div>;
    case 'attachments': return <div className="space-y-3">{repeat(2, i => <Skeleton key={i} className="h-4 w-48 max-w-full" />)}</div>;
    case 'history': case 'revisions': return <div className="space-y-5">{repeat(2, i => <div key={i} className="space-y-3 border-b pb-4"><div className="flex items-center gap-2">{shape === 'history' && <Skeleton className="size-8 rounded-full" />}<Skeleton className="h-4 w-24" /><Skeleton className="h-3 w-20" /></div><Skeleton className="h-4 w-2/3" /></div>)}</div>;
    case 'members': return <div className="space-y-4">{repeat(3, i => <div key={i} className="flex items-center justify-between gap-3 border-t pt-3"><Skeleton className="h-4 w-1/2" /><Skeleton className="h-9 w-28" /></div>)}</div>;
    case 'choices': case 'directory': case 'adminList': return <div className="space-y-2">{repeat(3, i => <div key={i} className="flex items-center gap-3 rounded-md p-2">
      {shape !== 'adminList' && <Skeleton className="size-4" />}<div className="flex-1 space-y-2"><Skeleton className="h-4 w-1/2" />{shape !== 'choices' && <Skeleton className="h-3 w-2/3" />}</div>
    </div>)}</div>;
  }
}

export function LoadingContent({ label, shape }: { label: string; shape: Shape }) {
  return <div role="status" className="min-w-0"><span className="sr-only">{label}</span><div aria-hidden="true"><Content shape={shape} /></div></div>;
}
