'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { Check } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import type { TicketResponse, TicketStatus } from '@cifradesk/contracts/tickets';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DepartmentChoice } from './shared';
import { feedback } from '@/lib/feedback';
import { postTicket, ticketApi, TicketApiError, statusLabels, type OptionPage } from '@/lib/tickets';

const statusColors: Record<TicketStatus, string> = {
  OPEN: 'text-muted-foreground', PENDING: 'text-amber-500', IN_PROGRESS: 'text-violet-500',
  DONE: 'text-emerald-500', REVIEW: 'text-orange-500', BLOCKED: 'text-rose-500', CLOSED: 'text-green-600'
};
const groups: { label: string; states: TicketStatus[] }[] = [
  { label: 'Não iniciado', states: ['OPEN'] },
  { label: 'Ativo', states: ['PENDING', 'IN_PROGRESS', 'DONE', 'REVIEW', 'BLOCKED'] },
  { label: 'Fechado', states: ['CLOSED'] }
];

export function StatusDot({ status }: { status: TicketStatus }) {
  return <span aria-hidden="true" className={`inline-flex size-3.5 shrink-0 items-center justify-center rounded-full border-2 ${statusColors[status]} ${status === 'OPEN' ? 'border-dashed' : ''}`}>
    {status !== 'OPEN' && <span className="size-1.5 rounded-full bg-current" />}
  </span>;
}
type Field = 'status' | 'department' | 'title' | 'description' | 'dueDate';
const labels = { status: 'Status', department: 'Setor', title: 'Título', description: 'Solicitação', dueDate: 'Vencimento' };
type Props = { field: Field; ticket: TicketResponse; userId: string; refresh: () => Promise<void> };

export function TicketFieldEditor({ children, ...props }: Props & { children: ReactNode }) {
  const { field, ticket, userId } = props;
  const [baseline, setBaseline] = useState<TicketResponse | null>(null);
  const members = useQuery({ queryKey: ['tickets', userId, 'members', ticket.department.id, 1],
    queryFn: ({ signal }) => ticketApi<OptionPage>(`/api/tickets/options?scope=members&departmentId=${ticket.department.id}&page=1`, { signal }), retry: false });
  const readOnly = !members.data || !!members.error || (field === 'department' && ['CLOSED', 'DONE'].includes(ticket.status));
  if (readOnly) return <span>{children}</span>;
  return <Popover open={!!baseline} onOpenChange={next => setBaseline(next ? ticket : null)}>
    <PopoverTrigger asChild><Button variant="ghost" aria-label={`Editar ${labels[field]}`} className="h-auto max-w-full justify-start whitespace-pre-wrap px-1 py-1 text-left text-[inherit] font-[inherit] wrap-anywhere">{children}</Button></PopoverTrigger>
    <PopoverContent aria-label={labels[field]} className="w-80 space-y-3 p-4">
      {baseline && <FieldForm {...props} ticket={baseline} close={() => setBaseline(null)} />}
    </PopoverContent>
  </Popover>;
}

export function statusRequirement(current: TicketStatus, next: TicketStatus) {
    if (current === 'CLOSED' || next === 'BLOCKED' || (next === 'CLOSED' && ['OPEN', 'PENDING'].includes(current))) return 'reason';
    if (next === 'REVIEW') return 'reviewGuidance';
    if (next === 'DONE') return 'solution';
    return null;
  }
export function FieldForm({ field, ticket, userId, refresh, close, destination }: Props & { close: () => void; destination?: TicketStatus }) {
  const [status, setStatus] = useState<TicketStatus>(destination ?? ticket.status);
  const [search, setSearch] = useState('');
  const visibleGroups = groups.map(group => ({ ...group, states: group.states.filter(id => statusLabels[id].normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().includes(search.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase())) })).filter(group => group.states.length);
  const [departmentId, setDepartment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [reopen, setReopen] = useState(false);
  const requiredText = field === 'department' ? 'reason' : field === 'status' && status !== ticket.status ? statusRequirement(ticket.status, status) : null;
  const operation = field === 'department' ? 'transfer' : field === 'status' ? (reopen ? 'reopen' : 'status') : 'update';
  async function save(change: Record<string, unknown>) {
    if (busy || conflict) return;
    setBusy(true); setError('');
    try {
      await postTicket(`/api/tickets/${ticket.id}/operations/${operation}`, { expectedVersion: ticket.version, ...change });
      await refresh(); close();
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : 'Falha ao salvar.';
      setError(text); feedback.error(text); setConflict(cause instanceof TicketApiError && cause.status === 409);
    } finally { setBusy(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const change: Record<string, unknown> = field === 'department' ? { departmentId } : field === 'status' ? (reopen ? {} : { status }) : { [field]: form.get(field) || null };
    if (requiredText) change[requiredText] = form.get(requiredText);
    for (const key of ['solution', 'reviewGuidance']) if (form.has(key)) change[key] = form.get(key);
    void save(change);
  }
  return <form onSubmit={submit} className="space-y-3">
    {error && <p role="alert">{error}</p>}
    {conflict && <Button type="button" onClick={async () => { await refresh(); close(); }}>Recarregar chamado</Button>}
    <fieldset disabled={busy || conflict} className="space-y-3"><legend className="mb-2 font-semibold">{labels[field]}</legend>
      {field === 'status' && !destination && <>
        <Input type="search" aria-label="Pesquisar status" placeholder="Pesquisar…" value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') event.preventDefault(); }} />
        <div className="max-h-72 overflow-y-auto">
          {visibleGroups.map(group => <div key={group.label} role="group" aria-label={group.label} className="space-y-1 border-b py-2 last:border-b-0">
            <p className="px-2 text-xs text-muted-foreground">{group.label}</p>
            {group.states.map(next => <Button key={next} type="button" variant="ghost" aria-pressed={next === status}
              className="w-full justify-start gap-2 aria-pressed:bg-muted disabled:opacity-100" disabled={next === ticket.status}
              onClick={() => { setReopen(false); setStatus(next); if (!statusRequirement(ticket.status, next)) void save({ status: next }); }}>
              <StatusDot status={next} />{statusLabels[next]}{next === status && <Check aria-hidden="true" className="ml-auto size-4" />}
            </Button>)}
          </div>)}
          {!visibleGroups.length && <p className="p-2 text-sm text-muted-foreground">Nenhum status encontrado.</p>}
        </div>
      </>}
      {field === 'status' && !destination && ticket.status === 'CLOSED' && <Button type="button" variant="outline" onClick={() => { setReopen(true); setStatus('PENDING'); }}>Reabrir chamado</Button>}
      {field === 'department' && <DepartmentChoice userId={userId} scope="destinations" id="transfer-department" label="Novo setor" value={departmentId} onChange={setDepartment} exclude={ticket.department.id} />}
      {field === 'title' && <Input name={field} aria-label="Título" defaultValue={ticket.title} required minLength={5} maxLength={150} />}
      {field === 'description' && <Textarea name={field} aria-label="Solicitação" defaultValue={ticket.description} required minLength={10} maxLength={10000} />}
      {field === 'dueDate' && <Input name={field} aria-label="Vencimento" type="date" defaultValue={ticket.dueDate ?? ''} />}
      {requiredText && <Label className="grid gap-2">{requiredText === 'reason' ? 'Motivo (interno, obrigatório)' : requiredText === 'reviewGuidance' ? 'O que precisa ser revisto? (interno, obrigatório)' : 'Resumo da solução (compartilhado, obrigatório)'}<Textarea name={requiredText} required maxLength={10000} /></Label>}
      {field === 'status' && requiredText === 'reason' && ['DONE', 'REVIEW'].includes(status) && <Label>{status === 'DONE' ? 'Resumo da solução' : 'O que precisa ser revisto?'}<Textarea name={status === 'DONE' ? 'solution' : 'reviewGuidance'} required maxLength={10000} /></Label>}
      {(field !== 'status' || requiredText) && <Button type="submit" disabled={field === 'department' && !departmentId}>Salvar alteração</Button>}
    </fieldset>
  </form>;
}
