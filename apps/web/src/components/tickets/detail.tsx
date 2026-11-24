'use client';
import { LoadingContent } from '@/components/loading-content';
import { PaginationFooter } from '@/components/pagination-footer';
import { RefreshCw } from 'lucide-react';
import { TicketFields } from './ticket-fields';
import { useState } from 'react';
import { feedback } from '@/lib/feedback';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { formatTicketNumber, type TicketResponse, type ticketActivityListResponse } from '@cifradesk/contracts/tickets';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { StatusDot, TicketFieldEditor } from './operations';
import { AttachmentUpload } from './attachments';
import { TicketConversation } from './conversation';
import { PersonAvatar, QueryError } from './shared';
import { dateOnly, dateTime, statusLabels, priorityLabels, ticketApi, ticketKeys, TicketApiError } from '@/lib/tickets';

type Attachments = { items: { id: string; originalName: string; size: number; status: string }[]; total: number; canUpload: boolean };
const actions: Record<string, string> = { 'ticket.created': 'Chamado aberto', 'ticket.updated': 'Dados atualizados', 'ticket.status_changed': 'Status alterado', 'ticket.assigned': 'Responsáveis alterados', 'ticket.transferred': 'Setor alterado', 'ticket.assignees_removed': 'Atribuição removida', 'ticket.message_created': 'Mensagem enviada', 'ticket.message_edited': 'Mensagem editada', 'ticket.message_deleted': 'Mensagem excluída' };
const fields: Record<string, string> = { title: 'Título', description: 'Descrição', priority: 'Prioridade', dueDate: 'Vencimento', status: 'Status', from: 'Status anterior', previousStatus: 'Status anterior', solution: 'Solução', needsReassignment: 'Reatribuição necessária', assigneeNames: 'Responsáveis', previousAssigneeNames: 'Responsáveis anteriores', departmentName: 'Setor', previousDepartmentName: 'Setor anterior', removedUserName: 'Responsável removido' };
function changeValue(key: string, value: unknown) {
  if (value === null) return 'Removido';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'Nenhum';
  if (typeof value !== 'string') return '';
  if (key === 'dueDate') return dateOnly(value);
  if (['status', 'from', 'previousStatus'].includes(key)) return statusLabels[value as keyof typeof statusLabels] ?? value;
  if (key === 'priority') return priorityLabels[value as keyof typeof priorityLabels] ?? value;
  return value;
}
export function TicketDetail({ userId, id }: { userId: string; id: string }) {
  const cache = useQueryClient();
  const [historyPage, setHistoryPage] = useState(1);
  const [attachmentPage, setAttachmentPage] = useState(1);

  const detail = useQuery({ queryKey: ticketKeys.detail(userId, id), queryFn: ({ signal }) => ticketApi<TicketResponse>(`/api/tickets/${id}`, { signal }), retry: false });
  const history = useQuery({ queryKey: ['tickets', userId, 'history', id, historyPage], queryFn: ({ signal }) => ticketApi<z.infer<typeof ticketActivityListResponse>>(`/api/tickets/${id}/activities?page=${historyPage}&pageSize=20`, { signal }), enabled: !!detail.data && !detail.error });
  const attachments = useQuery({ queryKey: ['tickets', userId, 'attachments', id, attachmentPage], queryFn: ({ signal }) => ticketApi<Attachments>(`/api/tickets/${id}/attachments?page=${attachmentPage}&pageSize=20`, { signal }), enabled: !!detail.data && !detail.error });
  async function refresh() {
    await cache.invalidateQueries({ queryKey: ticketKeys.all(userId) });
    feedback.success('Dados atualizados.');
  }
  const denied = detail.error instanceof TicketApiError && [401, 403, 404].includes(detail.error.status);
  const ticket = denied ? undefined : detail.data;
  return <div className="mx-auto w-full max-w-[1600px] space-y-4 p-3 sm:p-5">
    {detail.isPending && <LoadingContent label="Carregando chamado…" shape="detail" />}
    {detail.error && <QueryError error={detail.error} reload={() => void detail.refetch()} />}
    {ticket && <div className="grid min-w-0 gap-4 lg:h-[calc(96dvh-2.5rem)] lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.65fr)_minmax(22rem,1fr)]"><div className="min-w-0 space-y-5 p-1 sm:p-3 lg:overflow-y-auto lg:overscroll-contain">
      <div className="space-y-3"><div className="flex items-start justify-between gap-2 pr-8 lg:pr-0"><h1 className="min-w-0 break-words text-2xl font-semibold">{formatTicketNumber(ticket.number)} · <TicketFieldEditor field="title" ticket={ticket} userId={userId} refresh={refresh}>{ticket.title}</TicketFieldEditor></h1><Button variant="ghost" size="icon" aria-label="Atualizar chamado" title="Atualizar chamado" disabled={detail.isFetching} onClick={() => void refresh()}><RefreshCw aria-hidden="true" /></Button></div><div className="flex flex-wrap gap-2"><TicketFieldEditor field="department" ticket={ticket} userId={userId} refresh={refresh}>{ticket.department.name}</TicketFieldEditor></div></div>
      <Card className="gap-4 rounded-none border-0 border-t bg-transparent px-0 py-5 shadow-none"><dl className="grid gap-4 sm:grid-cols-2"><div><dt className="text-muted-foreground">Status</dt><dd><TicketFieldEditor field="status" ticket={ticket} userId={userId} refresh={refresh}><span className="inline-flex items-center gap-2 rounded-md bg-muted px-2 py-1 text-xs font-semibold"><StatusDot status={ticket.status} />{statusLabels[ticket.status]}</span></TicketFieldEditor></dd></div><div><dt className="text-muted-foreground">Nome informado</dt><dd>{ticket.requesterName}</dd></div><div><dt className="text-muted-foreground">Departamento de origem</dt><dd>{ticket.originDepartmentName}</dd></div><div><dt className="text-muted-foreground">Criado por</dt><dd><PersonAvatar person={ticket.createdBy} /></dd></div><div><dt className="text-muted-foreground">Data criada</dt><dd>{dateTime(ticket.createdAt)}</dd></div><div><dt className="text-muted-foreground">Vencimento</dt><dd><TicketFieldEditor field="dueDate" ticket={ticket} userId={userId} refresh={refresh}>{dateOnly(ticket.dueDate)}</TicketFieldEditor></dd></div><TicketFields userId={userId} ticket={ticket} refresh={refresh} /></dl><h2 className="border-t pt-5 text-lg font-semibold">Solicitação</h2><p className="whitespace-pre-wrap break-words"><TicketFieldEditor field="description" ticket={ticket} userId={userId} refresh={refresh}>{ticket.description}</TicketFieldEditor></p>{ticket.needsReassignment && <p role="status">Reatribuição necessária: defina um responsável para continuar o atendimento.</p>}</Card>


      <Card className="gap-4 rounded-none border-0 border-t bg-transparent px-0 py-5 shadow-none"><h2 className="text-lg font-semibold">Anexos privados</h2>{attachments.isPending && <LoadingContent label="Carregando anexos…" shape="attachments" />}{attachments.error ? <QueryError error={attachments.error} reload={() => void attachments.refetch()} /> : attachments.data && <>{attachments.data.items.length === 0 && <p>Nenhum anexo.</p>}<ul className="space-y-3">{attachments.data.items.map(file => <li key={file.id} className="break-words">{file.status === 'AVAILABLE' ? <a className="underline underline-offset-4" href={`/api/tickets/${id}/attachments/${file.id}`}>{file.originalName}</a> : <span>{file.originalName} · {file.status === 'PENDING_UPLOAD' ? 'Envio em processamento' : 'Envio não concluído'}</span>} <span className="text-muted-foreground">({Math.ceil(file.size / 1024)} KB)</span></li>)}</ul><PaginationFooter label="Paginação dos anexos" page={attachmentPage} total={attachments.data.total} busy={attachments.isFetching} onChange={setAttachmentPage} />{attachments.data.canUpload && <AttachmentUpload id={id} refresh={async () => { await cache.invalidateQueries({ queryKey: ['tickets', userId, 'attachments', id] }); }} />}</>}</Card>
      <Card className="gap-4 rounded-none border-0 border-t bg-transparent px-0 py-5 shadow-none"><h2 className="text-lg font-semibold">Histórico operacional</h2>{history.isPending && <LoadingContent label="Carregando histórico…" shape="history" />}{history.error ? <QueryError error={history.error} reload={() => void history.refetch()} /> : history.data && <>{history.data.items.length === 0 && <p>Nenhuma atividade disponível.</p>}<ol className="space-y-5">{history.data.items.map(activity => <li key={activity.id} className="space-y-2 border-b pb-4 last:border-b-0"><div className="flex flex-wrap items-center gap-2"><PersonAvatar person={activity.author} /><h3 className="font-medium">{actions[activity.action.replace(/\.reason$/, '')] ?? 'Chamado atualizado'}</h3><Badge variant="outline">{activity.visibility === 'INTERNAL' ? 'Interno' : 'Compartilhado'}</Badge><time dateTime={activity.createdAt}>{dateTime(activity.createdAt)}</time></div>{activity.reason && <p className="whitespace-pre-wrap break-words">{activity.reason}</p>}{Object.entries(activity.changes).filter(([key]) => key in fields).map(([key, value]) => <p key={key} className="whitespace-pre-wrap break-words"><strong>{fields[key]}:</strong> {changeValue(key, value)}</p>)}</li>)}</ol><PaginationFooter label="Paginação do histórico" page={historyPage} total={history.data.total} busy={history.isFetching} onChange={setHistoryPage} /></>}</Card>

    </div><aside className="min-w-0 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain"><TicketConversation userId={userId} ticketId={id} /></aside></div>}
  </div>;
}
