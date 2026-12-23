const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { Timestamp } = require('firebase/firestore');
const { createWebServer } = require('../../script/serve_web.cjs');

const project = 'demo-lumus-foundation';
const port = 4188, origin = 'http://127.0.0.1:' + port;
const password = 'Permission-layout-synthetic!123';

async function createUser(name) {
  const email = 'permission-layout-' + name + '-' + Date.now() + '@lumus.test';
  const response = await fetch('http://127.0.0.1:9098/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert(response.ok);
  return { name, email, id: (await response.json()).localId };
}

async function assertSection(page, dialog, title, description) {
  const group = dialog.getByRole('group', { name: title, exact: true });
  await group.waitFor();
  const heading = group.getByRole('heading', { name: title, exact: true });
  const tooltip = group.getByRole('button', { name: 'Informações sobre ' + title.toLowerCase(), exact: true });
  await heading.scrollIntoViewIfNeeded();
  const [headBox, tooltipBox, groupBox] = await Promise.all([heading.boundingBox(), tooltip.boundingBox(), group.boundingBox()]);
  assert(headBox && tooltipBox && groupBox);
  assert(tooltipBox.x >= headBox.x + headBox.width - 1, 'tooltip must be beside its section title');
  assert(Math.abs(tooltipBox.y + tooltipBox.height / 2 - headBox.y - headBox.height / 2) < 3, 'tooltip must be vertically aligned');
  assert(tooltipBox.x + tooltipBox.width <= groupBox.x + groupBox.width, 'tooltip overflow');
  assert.equal(await group.getByText(description, { exact: true }).count(), 0, 'section help must not be inline');
  assert.equal(await group.evaluate(node => parseFloat(getComputedStyle(node).borderLeftWidth) > 0), true, 'section must have card border');
  await tooltip.click();
  const explanation = page.getByText(description, { exact: true });
  await explanation.waitFor();
  assert(await explanation.isVisible(), 'section description must be visible when tooltip opens');
  await tooltip.click();
  await explanation.waitFor({ state: 'hidden' });
  assert.equal(await dialog.getByRole('button', { name: 'Salvar permissões', exact: true }).isEnabled(), false, 'opening help must not change permissions');
}

(async () => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8089');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9098');
  const env = await initializeTestEnvironment({ projectId: project, firestore: { host: '127.0.0.1', port: 8089, rules: readFileSync('firestore.rules', 'utf8') } });
  const server = createWebServer(process.env.LUMUS_WEB_DIR || 'dist/rev7-permission-ui');
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  const [owner, guest] = await Promise.all(['Titular', 'Convidado'].map(createUser));
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore(), batch = db.batch(), acceptedAt = Timestamp.now();
    for (const person of [owner, guest]) batch.set(db.doc('users/' + person.id), { name: person.name, email: person.email, createdAt: acceptedAt, adminUser: false });
    const participants = [owner.id, guest.id].sort();
    batch.set(db.doc('financialUserLinks/' + participants.join(':')), {
      schemaVersion: 1, participants, status: 'linked', revision: 2, senderId: owner.id,
      senderName: owner.name, recipientName: guest.name, inviteId: 'rev7PermissionInvite1',
      createdAt: Timestamp.fromMillis(acceptedAt.toMillis() - 60000), updatedAt: acceptedAt,
      acceptedAt, lastActorId: guest.id, lastOperationId: 'rev7PermissionAccept1',
    });
    await batch.commit();
  });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] });
  try {
    for (const width of [320, 390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const errors = [];
      page.setDefaultTimeout(15000);
      page.on('pageerror', error => errors.push(error.message));
      await page.route('**/*', route => { const url = new URL(route.request().url()); return url.hostname === '127.0.0.1' || !url.protocol.startsWith('http') ? route.continue() : route.abort(); });
      try {
        await page.goto(origin + '/web');
        await page.getByLabel('Email', { exact: true }).fill(owner.email);
        await page.getByLabel('Senha', { exact: true }).fill(password);
        await page.getByRole('button', { name: 'Entrar', exact: true }).click();
        await page.waitForURL('**/web/home**');
        await page.goto(origin + '/web/profile');
        await page.getByRole('button', { name: 'Permissões da conta principal' }).click();
        const own = page.getByRole('dialog', { name: 'Permissões da conta principal' });
        await assertSection(page, own, 'Permissões especiais', 'Controle operações especiais na sua própria conta. Você pode ativar ou desativar cada recurso individualmente.');
        assert.equal(await own.getByRole('checkbox').count(), 3);
        await own.getByRole('button', { name: 'Fechar permissões' }).click();
        await own.waitFor({ state: 'hidden' });
        await page.getByRole('button', { name: 'Permissões de Convidado' }).click();
        const linked = page.getByRole('dialog', { name: 'Permissões de Convidado' });
        await assertSection(page, linked, 'Lançamentos nas minhas contas', 'Permita que esta pessoa selecione suas contas bancárias para registrar cada tipo de lançamento. Não concede edição, estorno ou cadastro de compromissos.');
        assert.equal(await linked.getByRole('group', { name: 'Lançamentos nas minhas contas' }).getByRole('checkbox').count(), 4);
        await assertSection(page, linked, 'Operações bancárias', 'Controle movimentações entre contas e ajustes do saldo.');
        assert.deepEqual(errors, []);
        console.log('Cards e tooltips aprovados na largura ' + width + 'px');
      } finally { await page.close(); }
    }
  } finally { await browser.close(); await env.cleanup(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
