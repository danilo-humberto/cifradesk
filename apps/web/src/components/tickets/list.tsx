'use client';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadingContent } from '@/components/loading-content';
import { PaginationFooter } from '@/components/pagination-footer';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { TicketDetail } from './detail';
import { useTicketOpeningHref } from '@/lib/ticket-opening-navigation';
import { useState } from 'react';
import { RefreshCw, Table2, Columns3, Inbox, X, ChevronDown, SlidersHorizontal } from 'lucide-react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { z } from 'zod';
import type { ticketListResponse } from '@cifradesk/contracts/tickets';
import { TicketViews, type TicketView } from './views';
import { Button } from '@/components/ui/button';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } from '@/components/ui/empty';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { QueryError } from './shared';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem, DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { ticketStatus, type TicketStatus } from '@cifradesk/contracts/tickets';
import { badgeColors, statusLabels, ticketApi, ticketKeys, type OptionPage } from '@/lib/tickets';

export function TicketList({ userId, scope }: { userId: string; scope: 'mine' | 'queue' }) {
  const selected = useSearchParams().get('chamado');
  function closeDetail() {
    if (window.history.state?.ticketPanel) { window.history.back(); return; }
    const url = new URL(window.location.href);
    url.searchParams.delete('chamado');
    window.history.replaceState(null, '', url);
  }
  const openingHref = useTicketOpeningHref();
  const [page, setPage] = useState(1);
  const [view, setView] = useState<TicketView>('table');
  const [status, setStatus] = useState<TicketStatus[]>([]);
  const [departments, setDepartments] = useState<FilterOption<string>[]>([]);
  const optionScope = scope === 'mine' ? 'destinations' : 'memberships';
  const sectors = useInfiniteQuery({
    queryKey: ['tickets', userId, 'department-filter', optionScope],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => ticketApi<OptionPage>('/api/tickets/options?scope=' + optionScope + '&page=' + pageParam, { signal }),
    getNextPageParam: last => last.page * last.pageSize < last.total ? last.page + 1 : undefined
  });
  const [assignees, setAssignees] = useState<FilterOption<string>[]>([]);
  const people = useInfiniteQuery({
    queryKey: ['tickets', userId, 'queue-assignee-filter'],
    enabled: scope === 'queue',
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => ticketApi<OptionPage>('/api/tickets/options?scope=queueAssignees&page=' + pageParam, { signal }),
    getNextPageParam: last => last.page * last.pageSize < last.total ? last.page + 1 : undefined
  });
  const filters = { ...(scope === 'queue' && assignees.length ? { assigneeIds: JSON.stringify(assignees.map(person => person.id)) } : {}), page, pageSize: 20, status: (status.length ? status : ticketStatus.options).join(','), ...(departments.length ? { departmentId: departments.map(item => item.id).join(',') } : {}) };
  const params = new URLSearchParams(Object.entries(filters).map(([key, value]) => [key, String(value)]));
  const query = useQuery({ queryKey: ticketKeys.list(userId, scope, filters), queryFn: ({ signal }) => ticketApi<z.infer<typeof ticketListResponse>>(`/api/tickets/${scope}?${params}`, { signal }) });
  return <div className="min-w-0 space-y-6 p-4 md:p-8">
    <div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-2xl font-semibold">{scope === 'mine' ? 'Minhas solicitações' : 'Fila dos meus setores'}</h1><p className="text-muted-foreground">{scope === 'mine' ? 'Acompanhe os atendimentos que você solicitou.' : 'Organize e atenda as demandas da equipe.'}</p></div>
      <div className="flex flex-wrap items-center gap-2">
        <Tooltip><TooltipTrigger asChild><Button type="button" variant="outline" size="icon" aria-label="Atualizar lista" disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? <Skeleton aria-hidden="true" className="size-4 rounded-full" /> : <RefreshCw aria-hidden="true" />}</Button></TooltipTrigger><TooltipContent side="bottom">Atualizar lista</TooltipContent></Tooltip>
        <Select value={view} onValueChange={value => { if (value === 'table' || value === 'kanban') setView(value); }}>
          <SelectTrigger aria-label="Visualização dos chamados" className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="table"><Table2 aria-hidden="true" />Tabela</SelectItem>
            <SelectItem value="kanban"><Columns3 aria-hidden="true" />Kanban</SelectItem>
          </SelectContent>
        </Select>
        {scope === 'mine' && <Button asChild><Link href={openingHref}>Abrir chamado</Link></Button>}
      </div>
    </div>
    <search data-queue={scope === 'queue'} aria-label="Filtros dos chamados" className="ticket-list-filters grid min-w-0 grid-cols-1 gap-4 rounded-xl border bg-muted/20 p-4 sm:grid-cols-2 lg:data-[queue=true]:grid-cols-3 [&>div]:min-w-0 [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-trigger]]:bg-background">
      <span className="col-span-full flex items-center justify-center gap-2 text-sm font-medium text-muted-foreground"><SlidersHorizontal className="size-4" aria-hidden="true" />Filtros</span>
      <MultiFilter id="status-filter" label="Filtrar por status" clearLabel="Limpar filtro de status"
        options={statusOptions} selected={status.map(id => ({ id, name: statusLabels[id], color: badgeColors[id] }))}
        onChange={next => { setStatus(next.map(item => item.id)); setPage(1); }} />
      <MultiFilter id="department-filter" label="Filtrar por setor" clearLabel="Limpar filtro de setor"
        options={sectors.data?.pages.flatMap(batch => batch.items.map(item => ({ id: item.id, name: item.name + (item.active === false ? ' (desativado)' : '') }))) ?? []}
        selected={departments} onChange={next => { setDepartments(next); setPage(1); }}
        loading={sectors.isPending} more={sectors.hasNextPage} fetching={sectors.isFetching} loadMore={() => void sectors.fetchNextPage()} />
      {scope === 'queue' && <MultiFilter id="assignee-filter" label="Filtrar por responsáveis" clearLabel="Limpar filtro de responsáveis"
        options={people.data?.pages.flatMap(batch => batch.items) ?? []} selected={assignees}
        onChange={next => { setAssignees(next); setPage(1); }} loading={people.isPending} more={people.hasNextPage}
        fetching={people.isFetching} moreLabel="Mostrar mais responsáveis" loadMore={() => void people.fetchNextPage()} />}
      {scope === 'queue' && people.error && <QueryError error={people.error} reload={() => void people.refetch()} />}
      {sectors.error && <QueryError error={sectors.error} reload={() => void sectors.refetch()} />}
    </search>
    {query.isPending && <LoadingContent label="Carregando chamados…" shape={view === 'kanban' && scope === 'queue' ? 'queueKanban' : view} />}
    {query.error ? <QueryError error={query.error} reload={() => void query.refetch()} /> : query.data && <>
      {query.data.items.length === 0 ? <Empty className="min-h-72"><EmptyHeader><EmptyMedia variant="icon" className="size-14 rounded-2xl"><Inbox aria-hidden="true" className="size-7 text-muted-foreground" /></EmptyMedia><EmptyTitle>Nenhum chamado encontrado para estes filtros.</EmptyTitle><EmptyDescription>Altere os filtros ou abra um chamado para começar.</EmptyDescription></EmptyHeader></Empty> : <TicketViews items={query.data.items} view={view} statusFilter={status} queue={scope === 'queue'} userId={userId} />}
      <PaginationFooter label="Paginação dos chamados" page={page} total={query.data.total} busy={query.isFetching} onChange={setPage} />
    </>}
    {selected && <Dialog open onOpenChange={open => { if (!open) closeDetail(); }}>
      <DialogContent aria-describedby={undefined} onInteractOutside={event => {
        if (event.target instanceof Element && event.target.closest('[data-sonner-toast]')) event.preventDefault();
      }} className="block h-[96dvh] w-[96vw] max-w-none overflow-y-auto p-0 sm:max-w-[96vw] lg:overflow-hidden">
        <DialogTitle className="sr-only">Detalhe do chamado</DialogTitle>
        <TicketDetail key={selected} userId={userId} id={selected} />
      </DialogContent>
    </Dialog>}
  </div>;
}

type FilterOption<T extends string> = { id: T; name: string; color?: string };
const statusOptions = ticketStatus.options.map(id => ({ id, name: statusLabels[id], color: badgeColors[id] }));

function MultiFilter<T extends string>({ id, label, clearLabel, options, selected, onChange, loading, more, fetching, moreLabel = 'Mostrar mais setores', loadMore }: {
  id: string; label: string; clearLabel: string; options: FilterOption<T>[]; selected: FilterOption<T>[];
  onChange: (next: FilterOption<T>[]) => void; loading?: boolean; more?: boolean; fetching?: boolean; moreLabel?: string; loadMore?: () => void;
}) {
  const badge = (item: FilterOption<T>) => <Badge key={item.id} className={item.color ?? 'max-w-full bg-primary/15 text-primary'}><span className="truncate">{item.name}</span></Badge>;
  return <div className="space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <div className="ticket-status-field flex items-center rounded-md border border-input bg-background">
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button id={id} aria-label={label} aria-busy={loading} disabled={loading} variant="ghost" className="h-auto min-h-9 min-w-0 flex-1 cursor-pointer justify-start gap-1 px-3">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1">
            {loading ? <Skeleton className="h-3 w-24" /> : !selected.length && <span className="font-normal text-muted-foreground">Sem filtro</span>}
            {selected.slice(0, 3).map(badge)}
            {selected.length > 3 && <Badge variant="secondary">+{selected.length - 3}</Badge>}
          </span><ChevronDown aria-hidden="true" className="size-4 text-muted-foreground" />
        </Button></DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto">
          {options.map(item => <DropdownMenuCheckboxItem key={item.id} checked={selected.some(value => value.id === item.id)} className="cursor-pointer" onSelect={event => event.preventDefault()} onCheckedChange={checked => onChange(checked ? [...selected, item] : selected.filter(value => value.id !== item.id))}>
            {badge(item)}
          </DropdownMenuCheckboxItem>)}
          {!options.length && <DropdownMenuItem disabled>Nenhuma opção disponível</DropdownMenuItem>}
          {more && <DropdownMenuItem disabled={fetching} onSelect={event => { event.preventDefault(); loadMore?.(); }}>{moreLabel}</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      {!!selected.length && <Button type="button" variant="ghost" size="icon" aria-label={clearLabel} className="size-9 cursor-pointer" onClick={() => { onChange([]); document.getElementById(id)?.focus(); }}><X aria-hidden="true" /></Button>}
    </div>
  </div>;
}