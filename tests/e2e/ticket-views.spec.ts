import { randomUUID } from 'node:crypto';
import { test, expect } from './fixtures';
import { database } from '../../packages/database/src';
import { createTicket } from '../../packages/infrastructure/src/tickets';

for (const path of ['/requests', '/departments']) {
  test(`visualizações preservam dados, filtros, página e atualização em ${path}`, async ({ page, identity }, testInfo) => {
    test.setTimeout(90000);
    const db = database();
    const sector = await db.department.create({ data: { name: `Visualizações ${randomUUID()}`, memberships: { create: { userId: identity.id } } } });
    const actor = await db.user.findUniqueOrThrow({ where: { id: identity.id } });
    for (let index = 0; index < 21; index++) {
      await createTicket(actor, { title: `Chamado visual ${index}`, description: 'Dados sintéticos para alternância de apresentação', requestedFor: 'SELF', originDepartmentId: sector.id, departmentId: sector.id });
    }
    await page.goto(path);
    await expect(page.getByRole('button', { name: 'Filtrar por responsáveis', exact: true })).toHaveCount(path === '/departments' ? 1 : 0);
    const view = page.getByRole('combobox', { name: 'Visualização dos chamados' });
    await expect(view).toContainText('Tabela');
    await expect(page.getByRole('button', { name: 'Atualizar lista', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Atualizar lista', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(view).toBeFocused();
    const opening = page.getByRole('main').getByRole('link', { name: 'Abrir chamado', exact: true });
    if (path === '/requests') {
      await page.keyboard.press('Tab');
      await expect(opening).toBeFocused();
    } else {
      await expect(opening).toHaveCount(0);
    }
    await page.getByRole('button', { name: 'Filtrar por status', exact: true }).click();
    await page.getByRole('menuitemcheckbox', { name: 'ABERTA', exact: true }).click();
    await page.keyboard.press('Escape');
    const sectorField = page.getByRole('button', { name: 'Filtrar por setor', exact: true });
    await sectorField.click();
    const option = page.getByRole('menuitemcheckbox', { name: sector.name, exact: true });
    while (!await option.count()) {
      const more = page.getByRole('menuitem', { name: 'Mostrar mais setores' });
      await more.click();
      await expect(more).not.toHaveAttribute('data-disabled', '');
    }
    await option.click();
    await page.keyboard.press('Escape');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
    const next = page.getByRole('navigation', { name: 'Paginação dos chamados' }).getByRole('button', { name: 'Próxima', exact: true });
    await next.scrollIntoViewIfNeeded();
    await expect(next).toBeInViewport();
    if (testInfo.project.name === 'mobile') await next.tap();
    else await next.click();
    await expect(page.getByRole('navigation', { name: 'Paginação dos chamados' })).toHaveText(/21 registros\s*Página 2 de 2/);
    const link = page.getByRole('link', { name: /CH-.*Chamado visual/ });
    const href = await link.getAttribute('href');
    const listRequests: string[] = [];
    page.on('request', request => { if (/\/api\/tickets\/(mine|queue)\?/.test(request.url())) listRequests.push(request.url()); });
    for (const mode of ['Kanban', 'Tabela']) {
      await view.focus();
      await page.keyboard.press('Space');
      await page.getByRole('option', { name: mode, exact: true }).click();
      await expect(view).toBeFocused();
      await expect(link).toHaveAttribute('href', href!);
      await expect(page.getByRole('navigation', { name: 'Paginação dos chamados' })).toHaveText(/21 registros\s*Página 2 de 2/);
      await expect(page.getByRole('button', { name: 'Filtrar por status', exact: true })).toContainText('ABERTA');
      await expect(page.getByRole('button', { name: 'Filtrar por setor', exact: true })).toContainText(sector.name);
      await expect(page.getByText('Sem responsável', { exact: true })).toBeVisible();
      await expect(page.getByRole('img', { name: 'E2E Admin' })).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
      await page.screenshot({ path: `.local/ticket-view-${path.slice(1)}-${mode}-${testInfo.project.name}.png`, fullPage: true });
    }
    expect(listRequests).toHaveLength(0);
    const response = page.waitForResponse(response => response.url().includes(`/api/tickets/${path === '/requests' ? 'mine' : 'queue'}?`) && response.status() === 200);
    await page.getByRole('button', { name: 'Atualizar lista', exact: true }).click();
    await response;
    await expect(link).toHaveAttribute('href', href!);
    await expect(page.getByRole('navigation', { name: 'Paginação dos chamados' })).toHaveText(/21 registros\s*Página 2 de 2/);
    await page.getByRole('navigation', { name: 'Paginação dos chamados' }).getByRole('button', { name: 'Anterior', exact: true }).click();
    await expect(page.getByRole('navigation', { name: 'Paginação dos chamados' })).toHaveText(/21 registros\s*Página 1 de 2/);
    if (path === '/requests') {
      for (const mode of ['Tabela', 'Kanban']) {
        await view.click();
        await page.getByRole('option', { name: mode, exact: true }).click();
        for (const theme of ['light', 'dark']) {
          await page.evaluate(theme => { document.documentElement.classList.remove('light', 'dark'); document.documentElement.classList.add(theme); }, theme);
          await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
          await page.screenshot({ path: `.local/ticket-view-full-${mode}-${theme}-${testInfo.project.name}.png`, fullPage: true });
        }
      }
    }
  });
}

test('visualização preserva estados vazio, erro e recuperação', async ({ page }) => {
  let fail = false;
  await page.route('**/api/tickets/mine?**', route => fail
    ? route.fulfill({ status: 403, json: { error: 'Acesso negado.' } })
    : route.fulfill({ status: 200, json: { items: [], total: 0, page: 1, pageSize: 20 } }));
  await page.goto('/requests');
  for (const mode of ['Kanban', 'Tabela']) {
    await page.getByRole('combobox', { name: 'Visualização dos chamados' }).click();
    await page.getByRole('option', { name: mode, exact: true }).click();
    await expect(page.getByText('Nenhum chamado encontrado para estes filtros.')).toBeVisible();
  }
  fail = true;
  await page.getByRole('button', { name: 'Atualizar lista', exact: true }).click();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('Conteúdo indisponível ou acesso não permitido.');
  fail = false;
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByText('Nenhum chamado encontrado para estes filtros.')).toBeVisible();
});

test('fila move cartão e valida o motivo de bloqueio', async ({ page, identity }, testInfo) => {
  const db = database();
  const sector = await db.department.create({ data: { name: 'Kanban ' + randomUUID(), memberships: { create: { userId: identity.id } } } });
  const actor = await db.user.findUniqueOrThrow({ where: { id: identity.id } });
  const title = 'Mover no quadro ' + randomUUID();
  await createTicket(actor, { title, description: 'Solicitação para testar o quadro', requestedFor: 'SELF', originDepartmentId: sector.id, departmentId: sector.id });
  await page.goto('/departments');
  await page.getByRole('combobox', { name: 'Visualização dos chamados' }).click();
  await expect(page.getByRole('option')).toHaveCount(2);
  await page.getByRole('option', { name: 'Kanban' }).click();
  const card = page.locator('[draggable=true]').filter({ hasText: title });
  const pending = page.getByRole('region', { name: 'PENDENTE', exact: true });
  if (testInfo.project.name === 'mobile') {
    await card.getByRole('button', { name: /Mover/ }).click();
    await page.getByRole('button', { name: 'PENDENTE', exact: true }).click();
  } else {
    await card.dragTo(pending.getByRole('heading'));
  }
  await expect(pending.getByRole('link', { name: new RegExp(title) })).toBeVisible();
  await card.getByRole('button', { name: /Mover/ }).click();
  await page.getByRole('button', { name: 'BLOCKED', exact: true }).click();
  await page.getByLabel('Motivo (interno, obrigatório)').fill('Aguardando equipamento');
  await page.getByRole('button', { name: 'Salvar alteração' }).click();
  await expect(page.getByRole('region', { name: 'BLOCKED', exact: true }).getByRole('link', { name: new RegExp(title) })).toBeVisible();
});

test('filtro de status resume a quarta seleção e limpa pelo teclado', async ({ page }) => {
  await page.goto('/requests');
  const field = page.getByRole('button', { name: 'Filtrar por status', exact: true });
  await expect(field).toContainText('Sem filtro');
  const statusHeight = await field.locator('..').evaluate(element => element.getBoundingClientRect().height);
  await expect(page.getByRole('button', { name: 'Filtrar por setor', exact: true }).locator('..')).toHaveCSS('height', statusHeight + 'px');
  await field.press('Enter');
  for (const name of ['ABERTA', 'PENDENTE', 'REVISÃO', 'FECHADA']) {
    await page.getByRole('menuitemcheckbox', { name, exact: true }).click();
  }
  await page.keyboard.press('Escape');
  await expect(field).toContainText('ABERTA');
  await expect(field).toContainText('PENDENTE');
  await expect(field).toContainText('REVISÃO');
  await expect(field).toContainText('+1');
  await expect(field).not.toContainText('FECHADA');
  await page.getByRole('button', { name: 'Limpar filtro de status' }).press('Enter');
  await expect(field).toContainText('Sem filtro');
  await expect(field).toBeFocused();
});

test('seleção de quatro setores resume e limpa as etiquetas', async ({ page, identity }) => {
  const names = Array.from({ length: 4 }, (_, i) => 'Setor ' + i + ' ' + randomUUID());
  for (const name of names) {
    await database().department.create({ data: { name, memberships: { create: { userId: identity.id } } } });
  }
  await page.goto('/departments');
  const field = page.getByRole('button', { name: 'Filtrar por setor', exact: true });
  await expect(field).toContainText('Sem filtro');
  await field.press('Enter');
  for (const name of names) await page.getByRole('menuitemcheckbox', { name, exact: true }).click();
  await page.keyboard.press('Escape');
  for (const name of names.slice(0, 3)) await expect(field).toContainText(name);
  await expect(field).toContainText('+1');
  await expect(field).not.toContainText(names[3]!);
  await page.getByRole('button', { name: 'Limpar filtro de setor' }).click();
  await expect(field).toContainText('Sem filtro');
  await expect(field).toBeFocused();
});

test('filtra a fila pela pessoa atribuída em tabela e kanban', async ({ page, identity }) => {
  const db = database();
  const department = await db.department.create({ data: { name: randomUUID(), memberships: { create: { userId: identity.id } } } });
  const actor = await db.user.findUniqueOrThrow({ where: { id: identity.id } });
  for (const title of ['Com responsável', 'Sem atribuição']) {
    const ticket = await createTicket(actor, { title, description: 'Validar filtro de responsáveis', requestedFor: 'SELF', originDepartmentId: department.id, departmentId: department.id });
    if (title === 'Com responsável') await db.ticketAssignee.create({ data: { ticketId: ticket.id, userId: actor.id, assignedById: actor.id } });
  }
  await page.goto('/departments');
  await page.getByRole('button', { name: 'Filtrar por responsáveis', exact: true }).click();
  await page.getByRole('menuitemcheckbox', { name: actor.name, exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: /Com responsável/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Sem atribuição/ })).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Visualização dos chamados' }).click();
  await page.getByRole('option', { name: 'Kanban' }).click();
  await expect(page.getByRole('link', { name: /Com responsável/ })).toBeVisible();
  await page.getByRole('button', { name: 'Limpar filtro de responsáveis' }).click();
  await expect(page.getByRole('link', { name: /Sem atribuição/ })).toBeVisible();
});
