import { createHash, randomUUID } from 'node:crypto';
import { test, expect, syntheticPassword, selectDepartmentOption } from './fixtures';
import { database } from '../../packages/database/src';
import { createTicket } from '../../packages/infrastructure/src/tickets';
import { acceptInvitation } from '../../packages/infrastructure/src/identity';

// These journeys include several authenticated writes on the synthetic server.
test.setTimeout(90000);

async function department(userId?: string) {
  return database().department.create({ data: { name: 'Setor ' + randomUUID().slice(0, 8), ...(userId ? { memberships: { create: { userId } } } : {}) } });
}
test('skeleton da tabela reserva as nove colunas até os chamados chegarem', async ({ page, identity }) => {
  await department(identity.id);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/tickets/mine?**', async route => {
    await pending;
    await route.continue();
  });
  try {
    await page.goto('/requests', { waitUntil: 'domcontentloaded' });
    const placeholder = page.getByRole('status').filter({ hasText: 'Carregando chamados…' });
    await expect(placeholder.locator('thead th')).toHaveCount(9);
    await expect(placeholder.locator('tbody tr').first().locator('td')).toHaveCount(9);
  } finally {
    release();
  }
  await expect(page.getByText('Nenhum chamado encontrado para estes filtros.')).toBeVisible();
});

test('abertura para outra pessoa, departamento único, detalhe e lista', async ({ page, identity }, testInfo) => {
  const origin = await department(identity.id);
  const beneficiaryDepartment = await department();
  await page.goto('/requests?origem=teste');
  await page.getByRole('main').getByRole('link', { name: 'Abrir chamado' }).click();
  await expect(page.getByLabel('Qual seu departamento?')).toHaveValue(origin.name);
  await expect(page.getByLabel('Qual seu departamento?')).toBeDisabled();
  await expect(page.getByLabel('Informe seu nome completo')).toBeDisabled();
  await page.getByLabel('Informe o que deseja?').fill('Atendimento de teste');
  await expect(page.locator('#title-count')).toContainText('20/150');
  await expect(page.getByRole('main').getByRole('link', { name: 'Minhas solicitações', exact: true })).toHaveCount(0);
  await page.getByLabel('Descreva sua requisição').fill('Descrição sintética do atendimento');
  await expect(page.getByRole('navigation', { name: 'Caminho da página' })).toHaveText('Espaço de trabalhoMinhas solicitaçõesAbrir chamado');
  await page.getByRole('button', { name: 'Para outra pessoa' }).click();
  await expect(page.getByRole('button', { name: 'Para outra pessoa' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'É para mim' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByLabel('Informe seu nome completo')).toBeEditable();
  await selectDepartmentOption(page, 'Qual o departamento da pessoa atendida?', beneficiaryDepartment.name);
  await page.getByLabel('Informe seu nome completo').fill('Ágata de Sá');
  await selectDepartmentOption(page, 'De qual setor deseja o atendimento?', origin.name);
  await page.getByRole('button', { name: 'Abrir Chamado', exact: true }).click();
  await expect(page).toHaveURL(/\/requests\?origem=teste$/);
  await expect(page.getByRole('region', { name: /Notificações/ })).toContainText(/Chamado CH-\d+ criado/);
  await page.getByRole('link', { name: /CH-.*Atendimento de teste/ }).click();
  const panel = page.getByRole('dialog', { name: 'Detalhe do chamado' });
  await panel.getByRole('button', { name: 'Atualizar chamado' }).click();
  const notification = page.locator('[data-sonner-toast]').filter({ hasText: 'Dados atualizados.' });
  await notification.getByRole('button', { name: 'Fechar notificação' }).click();
  await expect(notification).toHaveCount(0);
  await expect(panel).toBeVisible();
  await expect(panel.getByText('Ágata de Sá', { exact: true })).toBeVisible();
  await expect(panel.getByText(beneficiaryDepartment.name, { exact: true })).toBeVisible();
  await page.getByRole('dialog', { name: 'Detalhe do chamado' }).getByRole('button', { name: 'Fechar', exact: true }).click();
  await expect(page.getByRole('link', { name: /CH-.*Atendimento de teste/ })).toBeVisible();
  await page.screenshot({ path: `.local/tickets-list-${testInfo.project.name}.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
test('sem vínculo orienta procurar administrador; múltiplos exigem escolha', async ({ page, identity }) => {
  await page.goto('/requests/new');
  await expect(page.getByRole('alert').filter({ hasText: 'Procure o administrador' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Abrir Chamado' })).toHaveCount(0);
  const first = await department(identity.id); const second = await department(identity.id);
  await page.reload();
  const select = page.getByRole('combobox', { name: 'Qual seu departamento?' });
  await expect(select).toBeEnabled();
  await expect(select).toContainText('Escolha uma opção');
  await select.focus(); await page.keyboard.press('Space');
  await expect(page.getByRole('option', { name: first.name })).toBeVisible();
  await expect(page.getByRole('option', { name: second.name })).toBeVisible();
  await page.keyboard.press('Escape'); await expect(select).toBeFocused();
});
test('responsáveis múltiplos, fechamento, filtro e conflito sem reenvio', async ({ page, request, identity, baseURL }) => {
  const sector = await department(identity.id);
  const other = await database().user.create({ data: { id: randomUUID(), name: 'Ágata de Sá', email: randomUUID() + '@example.test', status: 'ACTIVE', memberships: { create: { departmentId: sector.id } } } });
  const actor = await database().user.findUniqueOrThrow({ where: { id: identity.id } });
  const ticket = await createTicket(actor, { title: 'Conflito sintético', description: 'Descrição sintética do conflito', requestedFor: 'SELF', originDepartmentId: sector.id, departmentId: sector.id });
  await page.goto(`/requests/${ticket.id}`);
  await page.getByRole('button', { name: /Editar responsáveis/ }).click();
  const picker = page.getByRole('dialog', { name: 'Responsáveis', exact: true });
  await expect(picker.getByRole('textbox')).not.toBeFocused();
  await picker.getByRole('button', { name: 'E2E Admin', exact: true }).click();
  await expect(picker.getByRole('button', { name: 'E2E Admin', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await picker.getByRole('button', { name: other.name }).click();
  await expect(picker.getByRole('button', { name: other.name })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  // Another session changes the version after this editor has loaded.
  const response = await request.post(`/api/tickets/${ticket.id}/operations/update`, { headers: { Origin: baseURL! }, data: { expectedVersion: 3, priority: 'HIGH' } });
  expect(response.status()).toBe(200);
  await page.getByRole('button', { name: 'Editar Status', exact: true }).click();
  const statusMenu = page.getByRole('dialog', { name: 'Status', exact: true });
  await expect(statusMenu.getByRole('button', { name: 'ABERTA' })).toHaveAttribute('aria-pressed', 'true');
  await statusMenu.getByRole('searchbox', { name: 'Pesquisar status' }).fill('fecha');
  await expect(statusMenu.getByRole('group', { name: 'Ativo', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'FECHADA', exact: true }).click();
  await page.getByLabel('Motivo (interno, obrigatório)').fill('Encerrado pelo teste');
  await page.getByRole('button', { name: 'Salvar alteração' }).click();
  await expect(page.getByRole('dialog', { name: 'Status' }).getByText('O chamado mudou. Recarregue antes de editar.', { exact: true })).toBeVisible();
  expect((await database().ticket.findUniqueOrThrow({ where: { id: ticket.id } })).status).toBe('OPEN');
  await page.getByRole('button', { name: 'Recarregar chamado', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Status', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Editar Status', exact: true }).click();
  await page.getByRole('button', { name: 'FECHADA', exact: true }).click();
  await page.getByLabel('Motivo (interno, obrigatório)').fill('Encerrado após revisar');
  const closed = page.waitForResponse(response => response.url().endsWith(`/api/tickets/${ticket.id}/operations/status`) && response.status() === 200);
  await page.getByRole('button', { name: 'Salvar alteração' }).click();
  await closed;
  await expect.poll(async () => (await database().ticket.findUniqueOrThrow({ where: { id: ticket.id } })).status).toBe('CLOSED');
  await expect(page.getByText('FECHADA', { exact: true }).first()).toBeVisible();
  await page.goto('/requests');
  await expect(page.getByRole('button', { name: 'Filtrar por status', exact: true })).toContainText('Sem filtro');
  await expect(page.getByRole('link', { name: /Conflito sintético/ })).toBeVisible();
  await page.getByRole('button', { name: 'Filtrar por status', exact: true }).click();
  await page.getByRole('menuitemcheckbox', { name: 'FECHADA', exact: true }).click();
    await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: /Conflito sintético/ })).toBeVisible();
});
test('criador acompanha outro setor sem ações; terceiro não lê o detalhe', async ({ page, identity }) => {
  const origin = await department(identity.id); const destination = await department();
  const actor = await database().user.findUniqueOrThrow({ where: { id: identity.id } });
  const ticket = await createTicket(actor, { title: 'Solicitação externa', description: 'Atendimento em outro setor', requestedFor: 'SELF', originDepartmentId: origin.id, departmentId: destination.id });
  await page.goto(`/requests/${ticket.id}`);
  await expect(page.getByRole('button', { name: 'Editar Status', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Salvar alteração' })).toHaveCount(0);
  await page.goto('/departments');
  await expect(page.getByRole('link', { name: /Solicitação externa/ })).toHaveCount(0);
  await database().ticket.update({ where: { id: ticket.id }, data: { createdById: (await database().user.create({ data: { id: randomUUID(), email: randomUUID() + '@example.test', name: 'Terceiro', status: 'ACTIVE' } })).id } });
  await page.goto(`/requests/${ticket.id}`);
  await expect(page.getByRole('alert').filter({ hasText: 'acesso não permitido' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Solicitação externa/ })).toHaveCount(0);
});
test('erro de anexos permite recuperação sem duplicar abertura', async ({ page, identity }) => {
  const sector = await department(identity.id);
  let attempts = 0;
  await page.route('**/api/tickets/*/attachments', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    attempts++;
    if (attempts === 1) return route.fulfill({ status: 500, json: { error: 'Falha sintética de upload.' } });
    const ticketId = new URL(route.request().url()).pathname.split('/')[3]!;
    await database().ticketAttachment.create({ data: { ticketId, uploadedById: identity.id, originalName: 'teste.txt', mimeType: 'text/plain', size: 20, status: 'AVAILABLE', objectKey: randomUUID() } });
    return route.fulfill({ status: 201, json: { items: [] } });
  });
  await page.goto('/requests/new');
  await page.getByLabel('Informe o que deseja?').fill('Teste com anexo');
  await page.getByLabel('Descreva sua requisição').fill('Descrição sintética do anexo');
  await selectDepartmentOption(page, 'De qual setor deseja o atendimento?', sector.name);
  await page.getByLabel('Anexe algum arquivo').setInputFiles({ name: 'teste.txt', mimeType: 'text/plain', buffer: Buffer.from('conteúdo sintético') });
  await expect(page.getByRole('list', { name: 'Arquivos selecionados' })).toContainText('teste.txt');
  await page.getByRole('button', { name: 'Remover teste.txt' }).click();
  await expect(page.getByRole('list', { name: 'Arquivos selecionados' })).toHaveCount(0);
  await page.getByLabel('Anexe algum arquivo').setInputFiles({ name: 'teste.txt', mimeType: 'text/plain', buffer: Buffer.from('conteúdo sintético') });
  await page.getByRole('button', { name: 'Abrir Chamado', exact: true }).click();
  await expect(page.getByRole('form', { name: 'Abertura de chamado' }).getByText(/já foi criado/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Conferir chamado e anexos' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Arquivos selecionados' })).toContainText('Envio não confirmado');
  await expect(page.getByRole('button', { name: 'Abrir Chamado' })).toHaveCount(0);
  expect(await database().ticket.count({ where: { createdById: identity.id } })).toBe(1);
  await page.getByRole('link', { name: 'Conferir chamado e anexos' }).click();
  await page.getByLabel('Adicionar ou reenviar anexos').setInputFiles({ name: 'teste.txt', mimeType: 'text/plain', buffer: Buffer.from('conteúdo sintético') });
  await page.getByRole('button', { name: 'Enviar anexos', exact: true }).click();
  await expect(page.getByRole('link', { name: 'teste.txt', exact: true })).toBeVisible();
  expect(attempts).toBe(2);
  expect(await database().ticket.count({ where: { createdById: identity.id } })).toBe(1);
});
test('jornada respeita temas e encerra sessão sem conteúdo antigo', async ({ page, identity }, testInfo) => {
  await department(identity.id);
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  for (const [label, theme] of [['Claro', 'light'], ['Escuro', 'dark'], ['Automático', 'dark']] as const) {
    await page.goto('/settings');
    await page.getByRole('combobox', { name: 'Tema da interface' }).click();
    await page.getByRole('option', { name: new RegExp('^' + label) }).click();
    await expect(page.locator('html')).toHaveClass(theme);
    await page.goto('/requests/new');
    await expect(page.getByLabel('Informe o que deseja?')).toBeVisible();
    await expect(page.locator('html')).toHaveClass(theme);
  }
  await page.screenshot({ path: `.local/tickets-opening-${testInfo.project.name}.png`, fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/requests');
  await expect(page).toHaveURL(/\/login$/);
});

test('duas sessões de navegador preservam a primeira edição e exigem recarga', async ({ page, browser, identity, baseURL }) => {
  const sector = await department(identity.id);
  const actor = await database().user.findUniqueOrThrow({ where: { id: identity.id } });
  const ticket = await createTicket(actor, { title: 'Duas sessões reais', description: 'Concorrência entre navegadores', requestedFor: 'SELF', originDepartmentId: sector.id, departmentId: sector.id });
  const second = await browser.newContext({ baseURL });
  try {
    expect((await second.request.post('/api/auth/sign-in/email', { headers: { Origin: baseURL! }, data: { email: identity.email, password: syntheticPassword } })).status()).toBe(200);
    const other = await second.newPage();
    for (const editor of [page, other]) {
      await editor.goto(`/requests/${ticket.id}`);
      await editor.getByRole('button', { name: 'Editar Status', exact: true }).click();

    }
    await page.getByRole('button', { name: 'PENDENTE', exact: true }).click();
    await expect(page.getByRole('region', { name: /Notificações/ }).getByText('Dados atualizados.', { exact: true })).toBeVisible();
    const conflict = other.waitForResponse(response => response.url().endsWith(`/api/tickets/${ticket.id}/operations/status`) && response.status() === 409);
    await other.getByRole('button', { name: 'PENDENTE', exact: true }).click();
    await conflict;
    await expect(other.getByRole('dialog', { name: 'Status' }).getByText('O chamado mudou. Recarregue antes de editar.', { exact: true })).toBeVisible();
    await expect(other.getByRole('button', { name: 'PENDENTE', exact: true })).toBeDisabled();
    const saved = await database().ticket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(saved.version).toBe(2);
    expect(saved.status).toBe('PENDING');
    expect(await database().ticketActivity.count({ where: { ticketId: ticket.id } })).toBe(2);
    expect(await database().outboxEvent.count({ where: { ticketId: ticket.id } })).toBe(2);
    await other.getByRole('button', { name: 'Recarregar chamado', exact: true }).click();
    await expect(other.getByRole('button', { name: 'Editar Status', exact: true })).toContainText('PENDENTE');
  } finally { await second.close(); }
});

test('terceiro é negado; vínculo permite operar; desativação revoga a sessão aberta', async ({ browser, request, identity, baseURL }) => {
  const sector = await department(identity.id);
  const actor = await database().user.findUniqueOrThrow({ where: { id: identity.id } });
  const ticket = await createTicket(actor, { title: 'Revogação em navegador', description: 'Acesso reavaliado pelo servidor', requestedFor: 'SELF', originDepartmentId: sector.id, departmentId: sector.id });
  const user = await database().user.create({ data: { id: randomUUID(), name: 'Integrante sintético', email: randomUUID() + '@example.test' } });
  const token = randomUUID() + randomUUID();
  await database().invitation.create({ data: { userId: user.id, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 60000) } });
  await acceptInvitation(token, syntheticPassword);
  const member = await browser.newContext({ baseURL });
  try {
    expect((await member.request.post('/api/auth/sign-in/email', { headers: { Origin: baseURL! }, data: { email: user.email, password: syntheticPassword } })).status()).toBe(200);
    const viewer = await member.newPage();
    await viewer.goto(`/requests/${ticket.id}`);
    await expect(viewer.getByRole('alert').filter({ hasText: 'acesso não permitido' })).toBeVisible();
    await expect(viewer.getByRole('heading', { name: /Revogação em navegador/ })).toHaveCount(0);
    expect((await request.post(`/api/admin/departments/${sector.id}/members`, { headers: { Origin: baseURL! }, data: { userId: user.id } })).status()).toBe(200);
    await viewer.reload();
    await viewer.getByRole('button', { name: 'Editar Status', exact: true }).click();

    await viewer.getByRole('button', { name: 'PENDENTE', exact: true }).click();
    await expect(viewer.getByRole('region', { name: /Notificações/ }).getByText('Dados atualizados.', { exact: true })).toBeVisible();
    expect((await request.patch(`/api/admin/users/${user.id}`, { headers: { Origin: baseURL! }, data: { status: 'DISABLED' } })).status()).toBe(200);
    expect((await member.request.get(`/api/tickets/${ticket.id}`)).status()).toBe(401);
    expect((await member.request.post(`/api/tickets/${ticket.id}/operations/status`, { headers: { Origin: baseURL! }, data: { expectedVersion: 2, status: 'OPEN' } })).status()).toBe(401);
    await viewer.reload();
    await expect(viewer).toHaveURL(/\/login$/);
    expect((await database().ticket.findUniqueOrThrow({ where: { id: ticket.id } })).version).toBe(2);
  } finally { await member.close(); }
});

test('edita responsáveis e prioridade no painel do chamado', async ({ page, identity }) => {
  const sector = await department(identity.id);
  const actor = await database().user.findUniqueOrThrow({ where: { id: identity.id } });
  const ticket = await createTicket(actor, { title: 'Seletores no detalhe', description: 'Verificar edição no painel', requestedFor: 'SELF', originDepartmentId: sector.id, departmentId: sector.id });
  await page.goto('/requests');
  await page.getByRole('link', { name: /Seletores no detalhe/ }).click();
  const panel = page.getByRole('dialog', { name: 'Detalhe do chamado' });
  await panel.getByRole('button', { name: /Editar responsáveis/ }).click();
  await page.getByRole('textbox', { name: 'Pesquisar responsáveis' }).fill(actor.email);
  await page.getByRole('button', { name: actor.name, exact: true }).click();
  await expect(page.getByRole('button', { name: actor.name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(panel.getByRole('button', { name: /Editar responsáveis/ })).toContainText(actor.name);
  await panel.getByRole('button', { name: /Editar prioridade/ }).click();
  await page.getByRole('textbox', { name: 'Pesquisar prioridade' }).fill('urg');
  await page.getByRole('button', { name: 'Urgente', exact: true }).click();
  await expect(panel.getByRole('button', { name: /Editar prioridade/ })).toContainText('Urgente');
  await panel.getByRole('button', { name: 'Atualizar chamado' }).click();
  await expect(panel.getByRole('button', { name: /Editar prioridade/ })).toContainText('Urgente');
  expect((await database().ticket.findUniqueOrThrow({ where: { id: ticket.id } })).priority).toBe('URGENT');
  await panel.getByRole('button', { name: 'Editar Solicitação', exact: true }).click();
  const description = page.getByRole('dialog', { name: 'Solicitação', exact: true });
  await description.getByRole('textbox').fill('Descrição ajustada no próprio campo.');
  await description.getByRole('button', { name: 'Salvar alteração' }).click();
  await expect(panel.getByRole('button', { name: 'Editar Solicitação' })).toContainText('Descrição ajustada');
  if (await page.evaluate(() => matchMedia('(min-width: 1024px)').matches)) {
    const left = panel.locator('h1').locator('xpath=ancestor::div[contains(@class,"lg:overflow-y-auto")][1]');
    const chat = panel.getByRole('complementary');
    const before = await chat.boundingBox();
    await left.evaluate(element => { element.scrollTop = element.scrollHeight; });
    expect(await left.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    expect((await chat.boundingBox())?.y).toBe(before?.y);
  }
});
