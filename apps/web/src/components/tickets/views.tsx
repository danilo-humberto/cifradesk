import { useState, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { feedback } from '@/lib/feedback';
import { postTicket, ticketKeys } from '@/lib/tickets';
import Link from 'next/link';
import { Flag, GripVertical } from 'lucide-react';
import { StatusDot, FieldForm, statusRequirement } from './operations';
import type { TicketResponse } from '@cifradesk/contracts/tickets';
import { formatTicketNumber } from '@cifradesk/contracts/tickets';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption } from '@/components/ui/table';
import { badgeColors, dateOnly, dateTime, statusLabels, priorityLabels } from '@/lib/tickets';
import { PersonAvatar } from './shared';

export type TicketView = 'table' | 'kanban';

function Assignees({ ticket }: { ticket: TicketResponse }) {
  return <div className="space-y-2">
    {ticket.assignees.length ? <div className="flex flex-wrap gap-1">{ticket.assignees.map(person => <PersonAvatar key={person.id} person={person} />)}</div> : <span className="text-muted-foreground">Sem responsável</span>}
    {ticket.needsReassignment && <p className="text-sm font-medium">Reatribuição necessária</p>}
  </div>;
}


const flagColors = { URGENT: 'text-red-500', HIGH: 'text-amber-500', NORMAL: 'text-blue-500', LOW: 'text-muted-foreground' };

function TicketTitle({ ticket, compact = false }: { ticket: TicketResponse; compact?: boolean }) {
  return <Link aria-label={compact ? `${formatTicketNumber(ticket.number)} ${ticket.title}` : undefined} onNavigate={event => {
    event.preventDefault();
    const url = new URL(window.location.href);
    url.searchParams.set('chamado', ticket.id);
    window.history.pushState({ ticketPanel: true }, '', url);
  }} className="cursor-pointer rounded-sm font-semibold text-foreground hover:text-primary hover:underline underline-offset-4 [overflow-wrap:anywhere] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring" href={`/requests/${ticket.id}`}>
    {!compact && <span className="mr-2 text-sm font-normal text-muted-foreground">{formatTicketNumber(ticket.number)} </span>}{ticket.title}
  </Link>;
}

export function TicketViews({ items, view, statusFilter, queue, userId }: { items: TicketResponse[]; view: TicketView; statusFilter: string[]; queue: boolean; userId: string }) {
  type TicketStatus = TicketResponse['status'];
  const cache = useQueryClient();
  const [dragged, setDragged] = useState<TicketResponse | null>(null);
  const [over, setOver] = useState<TicketStatus | null>(null);
  const [editing, setEditing] = useState<{ ticket: TicketResponse; destination?: TicketStatus } | null>(null);
  const saving = useRef(false);
  const refresh = () => cache.invalidateQueries({ queryKey: ticketKeys.all(userId) });
  async function drop(destination: TicketStatus) {
    const ticket = dragged;
    setDragged(null); setOver(null);
    if (!queue || !ticket || ticket.status === destination || saving.current) return;
    if (statusRequirement(ticket.status, destination)) {
      setEditing({ ticket, destination });
      return;
    }
    saving.current = true;
    try {
      await postTicket('/api/tickets/' + ticket.id + '/operations/status', { expectedVersion: ticket.version, status: destination });
      feedback.success('Status atualizado.');
    } catch (cause) {
      feedback.error(cause instanceof Error ? cause.message : 'Falha ao mover chamado.');
    } finally {
      try { await refresh(); } finally { saving.current = false; }
    }
  }
  if (view === 'table') return <div className="border-y">
    <div role="region" aria-label="Tabela de chamados" tabIndex={0} className="overflow-x-auto rounded-lg focus-visible:outline-2 focus-visible:outline-ring [&_[data-slot=table-container]]:overflow-visible">
      <Table className="min-w-[1050px]">
        <TableCaption className="sr-only">Chamados · datas em America/Sao_Paulo</TableCaption>
        <TableHeader><TableRow>{['Título', 'Setor', 'Nome informado', 'Status', 'Responsáveis', 'Criado por', 'Data criada', 'Vencimento', 'Prioridade'].map(label => <TableHead className="h-8 text-xs text-muted-foreground" key={label} scope="col">{label}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{items.map(ticket => <TableRow key={ticket.id} className="h-10 [&>td]:py-1 [&_[data-slot=avatar]]:size-6">
          <TableCell><div className="flex items-center gap-2"><StatusDot status={ticket.status} /><div title={ticket.title} className="min-w-0 max-w-72 [&>a]:block [&>a]:truncate"><TicketTitle ticket={ticket} compact /></div></div></TableCell>
          <TableCell><Badge variant="secondary" className="max-w-36 rounded-md bg-primary/15 text-primary"><span title={ticket.department.name} className="truncate">{ticket.department.name}</span></Badge></TableCell>
          <TableCell className="max-w-40 truncate" title={ticket.requesterName}>{ticket.requesterName}</TableCell>
          <TableCell><Badge className={`rounded-md ${badgeColors[ticket.status]}`}>{statusLabels[ticket.status]}</Badge></TableCell>
          <TableCell><Assignees ticket={ticket} /></TableCell>
          <TableCell><PersonAvatar person={ticket.createdBy} /></TableCell>
          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{dateTime(ticket.createdAt)}</TableCell>
          <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{dateOnly(ticket.dueDate)}</TableCell>
          <TableCell><span className="inline-flex items-center gap-1.5 whitespace-nowrap"><Flag aria-hidden="true" className={`size-4 fill-current ${flagColors[ticket.priority]}`} />{priorityLabels[ticket.priority]}</span></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </div>
  </div>;


    const statuses = (['OPEN', 'PENDING', 'IN_PROGRESS', 'BLOCKED', 'REVIEW', 'DONE', 'CLOSED'] as const)
      .filter(status => queue || !statusFilter.length || statusFilter.includes(status));
    return <><div role="region" aria-label="Kanban de chamados" tabIndex={0} className="flex min-w-0 gap-3 overflow-x-auto rounded-lg pb-3 focus-visible:outline-ring">
      {statuses.map(status => {
        const tickets = items.filter(ticket => ticket.status === status);
        return <section key={status}
          onDragOver={event => { if (dragged && dragged.status !== status) { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; setOver(status); } }}
          onDrop={event => { event.preventDefault(); void drop(status); }}
          data-active={over === status} aria-label={statusLabels[status]} style={queue ? { width: 'min(24rem, 92%)' } : undefined} className={`data-[active=true]:border-primary data-[active=true]:bg-primary/10 shrink-0 rounded-xl border bg-muted/25 p-3 ${queue ? '' : 'w-72 max-w-[85%]'}`}>
          <header className="mb-3 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold"><StatusDot status={status} />{statusLabels[status]}</h2>
            <Badge variant="secondary" aria-label={tickets.length + ' chamados nesta página'}>{tickets.length}</Badge>
          </header>
          {tickets.length ? <ul className="space-y-2">{tickets.map(ticket => <li key={ticket.id}>
            <Card draggable={queue} onDragStart={event => {
              if (!queue || saving.current) { event.preventDefault(); return; }
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', ticket.id);
              setDragged(ticket);
            }} onDragEnd={() => { setDragged(null); setOver(null); }} className="gap-3 py-3 shadow-none">
              <CardHeader className="gap-1 px-3">
                <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{formatTicketNumber(ticket.number)}</span>
                  {queue && <Button variant="ghost" size="icon" className="size-7 cursor-grab" aria-label={'Mover ' + formatTicketNumber(ticket.number)} onClick={() => setEditing({ ticket })}><GripVertical /></Button>}
                </div>
                <h3 className="text-sm"><TicketTitle ticket={ticket} compact /></h3>
                <span className="break-words text-xs text-muted-foreground">{ticket.department.name}</span>
              </CardHeader>
              <CardContent className="space-y-2 px-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1"><Flag aria-hidden="true" className={'size-3 fill-current ' + flagColors[ticket.priority]} />{priorityLabels[ticket.priority]}</span>
                  <span>{dateOnly(ticket.dueDate)}</span>
                </div>
                <div className="flex items-center justify-between gap-2 border-t pt-2"><Assignees ticket={ticket} /><PersonAvatar person={ticket.createdBy} /></div>
              </CardContent>
            </Card>
          </li>)}</ul> : <p className="py-4 text-center text-xs text-muted-foreground">Sem chamados nesta página</p>}
        </section>;
      })}
    </div>
    {editing && <Dialog open onOpenChange={open => { if (!open) setEditing(null); }}>
      <DialogContent><DialogTitle>{editing.destination ? 'Mover para ' + statusLabels[editing.destination] : 'Mover chamado'}</DialogTitle>
        <p className="text-sm text-muted-foreground">{editing.ticket.title}</p>
        <FieldForm field="status" ticket={editing.ticket} userId={userId} destination={editing.destination} refresh={refresh} close={() => setEditing(null)} />
      </DialogContent>
    </Dialog>}</>;
}