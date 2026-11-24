'use client';

import { LoadingContent } from '@/components/loading-content';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Flag } from 'lucide-react';
import type { TicketPriority, TicketResponse } from '@cifradesk/contracts/tickets';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { PaginationFooter } from '@/components/pagination-footer';
import { feedback } from '@/lib/feedback';
import { priorityLabels, postTicket, ticketApi, TicketApiError, type OptionPage } from '@/lib/tickets';

const colors = { URGENT: 'text-red-500', HIGH: 'text-amber-500', NORMAL: 'text-blue-500', LOW: 'text-muted-foreground' };
const priorities: TicketPriority[] = ['URGENT', 'HIGH', 'NORMAL', 'LOW'];

export function TicketFields({ userId, ticket, refresh }: { userId: string; ticket: TicketResponse; refresh: () => Promise<void> }) {
  const [open, setOpen] = useState<'assign' | 'update' | null>(null);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(ticket.version);
  const [assigned, setAssigned] = useState<string[]>([]);
  const activeSearch = open === 'assign' ? search.trim() : '';
  const activePage = open === 'assign' ? page : 1;
  const members = useQuery({
    queryKey: activeSearch ? ['tickets', userId, 'members', ticket.department.id, activePage, activeSearch] : ['tickets', userId, 'members', ticket.department.id, activePage],
    queryFn: ({ signal }) => ticketApi<OptionPage>(`/api/tickets/options?scope=members&departmentId=${ticket.department.id}&page=${activePage}&search=${encodeURIComponent(activeSearch)}`, { signal }), retry: false
  });
  const denied = members.error instanceof TicketApiError && [401, 403, 404].includes(members.error.status);
  const options = members.error ? undefined : members.data;
  function toggle(field: 'assign' | 'update', next: boolean) {
    if (busy && next) return;
    setOpen(next ? field : null);
    setSearch(''); setPage(1); setVersion(ticket.version);
    setAssigned(ticket.assignees.map(person => person.id));
  }
  async function save(field: 'assign' | 'update', change: { priority: TicketPriority } | { userIds: string[] }) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await postTicket<{ version: number }>(`/api/tickets/${ticket.id}/operations/${field}`, { expectedVersion: version, ...change });
      if ('userIds' in change) { setAssigned(change.userIds); setVersion(result.version); }
      else setOpen(null);
      await refresh();
    } catch (error) { feedback.error(error instanceof Error ? error.message : 'Falha ao salvar.'); }
    finally { setBusy(false); }
  }
  return <>{(['assign', 'update'] as const).map(field => {
    const people = field === 'assign';
    const label = people ? 'Responsáveis' : 'Prioridade';
    const value = people ? ticket.assignees.map(person => person.name).join(', ') || 'Sem responsável' : priorityLabels[ticket.priority];
    return <div key={field}><dt className="text-muted-foreground">{label}</dt><dd>
      <Popover open={open === field && !denied} onOpenChange={next => toggle(field, next)}>
        <PopoverTrigger asChild><Button variant="ghost" aria-label={`Editar ${label.toLowerCase()}: ${value}`} disabled={denied || (open !== field && (busy || !options))} className="h-auto max-w-full justify-start px-1 py-1 text-left whitespace-normal disabled:opacity-100">
          {!people && <Flag className={colors[ticket.priority]} fill="currentColor" />}{value}
        </Button></PopoverTrigger>
        <PopoverContent aria-label={label} tabIndex={-1} className="w-[22rem] p-4" onOpenAutoFocus={event => { if (people) { event.preventDefault(); (event.currentTarget as HTMLElement).focus(); } }}>
          <Input aria-label={`Pesquisar ${label.toLowerCase()}`} placeholder={people ? 'Buscar nome ou e-mail…' : 'Pesquisar prioridade…'} value={search} maxLength={150} onChange={event => { setSearch(event.target.value); setPage(1); }} />
          <div className="my-2 max-h-60 space-y-1 overflow-y-auto">
            {people ? <>
              {members.isPending && <LoadingContent label="Carregando pessoas…" shape="choices" />}
              {members.error && <Button variant="ghost" onClick={() => void members.refetch()}>Tentar novamente</Button>}
              {options?.total === 0 && <p className="p-2 text-sm">Nenhuma pessoa encontrada.</p>}
              {options?.items.map(person => <Button key={person.id} variant="ghost" disabled={busy} aria-pressed={assigned.includes(person.id)} className="w-full justify-start" onClick={() => void save('assign', { userIds: assigned.includes(person.id) ? assigned.filter(id => id !== person.id) : [...assigned, person.id] })}><span className="w-4">{assigned.includes(person.id) && <Check aria-hidden="true" />}</span>{person.name}</Button>)}
            </> : priorities.filter(id => priorityLabels[id].toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map(id => <Button key={id} variant="ghost" className="w-full justify-start" aria-pressed={ticket.priority === id} disabled={busy} onClick={() => void save('update', { priority: id })}><Flag className={colors[id]} fill="currentColor" />{priorityLabels[id]}{ticket.priority === id && <Check className="ml-auto" />}</Button>)}
          </div>
          {people && options && options.total > 20 && <PaginationFooter label="Resultados da pesquisa" page={page} total={options.total} onChange={setPage} />}

        </PopoverContent>
      </Popover>
    </dd></div>;
  })}</>;
}
