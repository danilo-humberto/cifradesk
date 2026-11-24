'use client';
import { useState, type FormEvent } from 'react';
import { feedback } from '@/lib/feedback';
import { ticketUploadInput } from '@cifradesk/contracts/tickets';
import { Button } from '@/components/ui/button';
import { OpeningFiles } from './opening-files';

import { ticketApi } from '@/lib/tickets';

export function AttachmentUpload({ id, refresh }: { id: string; refresh: () => Promise<void> }) {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const body = new FormData();
    files.forEach(file => body.append('files', file));
    setBusy(true); setError('');
    try {
      if (!ticketUploadInput.safeParse({ files: files.map(file => ({ originalName: file.name, mimeType: file.type, size: file.size })) }).success) throw new Error('Selecione de um a cinco arquivos permitidos, com no máximo 20 MB cada.');
      await ticketApi(`/api/tickets/${id}/attachments`, { method: 'POST', body });
      setFiles([]); feedback.success('Anexos enviados.');
    } catch (error) {
      const text = (error instanceof Error ? error.message : 'Falha de conexão.') + ' Confira a lista atualizada antes de reenviar, pois o envio pode ter sido concluído.';
      setError(text); feedback.error(text);
    } finally { try { await refresh(); } catch { feedback.error('Atualize o chamado para conferir os anexos.'); } finally { setBusy(false); } }
  }
  return <form method="post" onSubmit={upload} className="space-y-3 border-t pt-4" aria-label="Enviar anexos" aria-describedby={error ? 'attachment-error' : undefined} aria-busy={busy}>
    {error && <p id="attachment-error" className="feedback-inline-error">{error}</p>}
    <OpeningFiles detail files={files} onChange={next => { setFiles(next); setError(''); }} disabled={busy} state={busy ? 'uploading' : 'idle'} progress={null} />
    <Button disabled={busy || !files.length} type="submit">{busy ? 'Enviando anexos…' : 'Enviar anexos'}</Button>
  </form>;
}
