'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Pagination, PaginationContent, PaginationItem } from '@/components/ui/pagination';

type PaginationFooterProps = {
  label: string;
  page: number;
  total: number;
  size?: number;
  busy?: boolean;
  onChange: (page: number) => void;
};

export function PaginationFooter({ label, page, total, size = 20, busy = false, onChange }: PaginationFooterProps) {
  const pages = Math.max(1, Math.ceil(total / size));
  return (
    <Pagination aria-label={label} aria-busy={busy} className="flex-wrap items-center justify-between gap-2 pt-2">
      <span className="text-sm text-muted-foreground">{total} {total === 1 ? 'registro' : 'registros'}</span>
      <PaginationContent className="ml-auto gap-0 rounded-full border bg-muted/50 p-0.5">
        <PaginationItem>
          <Button type="button" variant="ghost" size="icon" className="size-10 cursor-pointer rounded-full" aria-label="Anterior" disabled={busy || page <= 1} onClick={() => onChange(page - 1)}>
            <ChevronLeft aria-hidden="true" />
          </Button>
        </PaginationItem>
        <PaginationItem aria-current="page" className="px-2 text-sm font-medium tabular-nums">Página {page} de {pages}</PaginationItem>
        <PaginationItem>
          <Button type="button" variant="ghost" size="icon" className="size-10 cursor-pointer rounded-full" aria-label="Próxima" disabled={busy || page * size >= total} onClick={() => onChange(page + 1)}>
            <ChevronRight aria-hidden="true" />
          </Button>
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}
