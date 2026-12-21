const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { Timestamp } = require('firebase/firestore');
const { createWebServer } = require('../../script/serve_web.cjs');

const port = 4175;
const origin = 'http://127.0.0.1:' + port;
const project = 'demo-lumus-foundation';
const password = 'Synthetic-example-2026!';
const now = Date.now();

async function createUser(name, width) {
  const email = `links-${name}-${width}-${now}@lumus.test`;
  const response = await fetch('http://127.0.0.1:9098/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert(response.ok, 'Could not seed Auth emulator');
  return { name, email, id: (await response.json()).localId };
}

async function verify(browser, environment, width) {
  const people = await Promise.all(['Aline', 'Bruno', 'Clara'].map(name => createUser(name, width)));
  await environment.withSecurityRulesDisabled(async context => {
    const db = context.firestore(), batch = db.batch();
    const date = Timestamp.fromDate(new Date('2025-01-01T00:00:00Z'));
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const movementDate = Timestamp.fromDate(new Date(today + 'T00:00:00.000Z'));
    for (const [index, { id, name, email }] of people.entries()) {
      const root = 'financialContexts/personal:' + id;
      const account = 'browserLinkBank00001';
      const category = 'browserLinkCategory1';
      const amountCents = 1000 * 2 ** index;
      batch.set(db.doc('users/' + id), { name, email, createdAt: date, adminUser: false });
      batch.set(db.doc(root + '/bankAccounts/' + account), {
        schemaVersion: 1, scopeKind: 'personal', scopeId: id, revision: 0,
        name: 'Conta de ' + name, institutionKey: 'outro-banco', institutionName: 'Banco Teste',
        accountType: 'checking', colorHex: null, status: 'active', initialBalanceCents: 12500,
        balanceCents: 12500 + amountCents,
        createdBy: id, updatedBy: id, createdAt: date, updatedAt: date, openingDate: date,
      });
      batch.set(db.doc(root + '/accountOpenings/' + account), {
        schemaVersion: 1, scopeKind: 'personal', scopeId: id, accountId: account, type: 'opening',
        date, amountCents: 12500, createdBy: id, createdAt: date,
      });
      batch.set(db.doc(root + '/categories/' + category), {
        schemaVersion: 1, scopeKind: 'personal', scopeId: id, name: 'Gastos do dia a dia',
        status: 'active', usageType: 'both', revision: 0, iconFamily: null, iconName: null, iconStyle: null,
      });
      batch.set(db.doc(root + '/movements/browserLinkGain00001'), {
        schemaVersion: 1, scopeKind: 'personal', scopeId: id, type: 'gain', status: 'posted', revision: 0,
        name: 'Receita de ' + name, amountCents, accountId: account, categoryId: category,
        categorySource: 'new', isFromMandatory: false, date: movementDate, explanation: '',
        createdAt: movementDate, updatedAt: movementDate, createdBy: id, updatedBy: id, paymentFormats: [],
      });
    }
    const [owner, , partner] = people;
    const participants = [owner.id, partner.id].sort();
    const acceptedAt = Timestamp.now();
    batch.set(db.doc('financialUserLinks/' + participants.join(':')), {
      schemaVersion: 1, participants, status: 'linked', revision: 2,
      senderId: partner.id, senderName: partner.name, recipientName: owner.name,
      inviteId: 'oldLinkBrowser', createdAt: Timestamp.fromMillis(acceptedAt.toMillis() - 60000),
      updatedAt: acceptedAt, acceptedAt, lastActorId: owner.id, lastOperationId: 'oldLinkAccept',
    });
    await batch.commit();
  });
  const contexts = await Promise.all(people.map(() => browser.newContext({ viewport: { width, height: 900 } })));
  const errors = [];
  const open = async (context, index) => {
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.hostname === '127.0.0.1' || !url.protocol.startsWith('http') ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin + '/web');
    await page.getByLabel('Email', { exact: true }).fill(people[index].email);
    await page.getByLabel('Senha', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL('**/web/home**');
    return page;
  };
  const gotoProfile = async page => {
    if (new URL(page.url()).pathname === '/web/profile') return;
    // Use a route link to retain the client-side context selected in this browser session.
    const profileName = { name: 'Meu perfil', exact: true };
    const navigator = page.getByRole('link', profileName).or(page.getByRole('button', profileName)).first();
    if (await navigator.isVisible()) await navigator.click();
    else {
      const config = page.getByRole('button', { name: 'Config', exact: true }).first();
      if (await config.isVisible()) { await config.click(); await navigator.click(); }
      else await page.goto(origin + '/web/profile');
    }
    await page.getByRole('heading', { name: 'Contas vinculadas', exact: true }).first().waitFor();
  };
  const manage = async page => {
    await gotoProfile(page);
    const link = page.getByRole('link', { name: 'Gerenciar vínculos' });
    await link.click();
    await page.getByText('Vínculos ativos', { exact: true }).filter({ visible: true }).first().waitFor();
  };
  const choose = async (page, action) => {
    await page.getByRole('button', { name: action, exact: true }).click();
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
  };
  const invite = async (page, id, expectedName) => {
    await page.getByLabel('ID do usuário', { exact: true }).fill(id);
    const find = page.getByRole('button', { name: 'Buscar por ID' });
    await find.focus();
    await page.keyboard.press('Enter');
    if (expectedName) {
      await page.getByText(expectedName, { exact: true }).filter({ visible: true }).first().waitFor();
      await page.getByText(id, { exact: true }).filter({ visible: true }).first().waitFor();
    }
    await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await page.getByText('Solicitação enviada.', { exact: true }).first().waitFor();
  };
  try {
    const [a, b, c] = await Promise.all(contexts.map(open));
    const goHome = async page => {
      const homeName = { name: 'Início', exact: true };
      const home = page.getByRole('link', homeName).or(page.getByRole('button', homeName)).first();
      if (!(await home.isVisible())) await page.getByRole('button', { name: 'Home', exact: true }).first().click();
      await home.click();
      await page.waitForURL('**/web/home**');
    };
    await a.getByText('Conta de Clara · Clara', { exact: true }).first().waitFor({ state: 'attached' });
    await c.getByText('Conta de Aline · Aline', { exact: true }).first().waitFor({ state: 'attached' });
    await Promise.all([a, b, c].map(manage));
    await b.getByRole('button', { name: 'Mostrar meu nome na busca' }).click();
    await b.getByRole('button', { name: 'Ocultar meu nome da busca' }).waitFor();
    await invite(a, people[1].id, 'Bruno');
    await a.waitForURL('**/web/home**');
    await choose(b, 'Aceitar vínculo de Aline');
    await b.getByText('Vínculo aceito.', { exact: true }).waitFor();
    await a.getByText('Conta de Bruno · Bruno', { exact: true }).first().waitFor({ state: 'attached' });
    await goHome(b);
    await b.getByText('Conta de Aline · Aline', { exact: true }).first().waitFor({ state: 'attached' });
    await gotoProfile(b);
    const permissions = b.getByRole('button', { name: 'Permissões de Aline', exact: true });
    await permissions.click();
    const drawer = b.getByRole('dialog', { name: 'Permissões de Aline' });
    const expensePermission = drawer.getByRole('checkbox', { name: 'Registrar gastos avulsos', exact: true });
    const paymentPermission = drawer.getByRole('checkbox', { name: 'Registrar pagamentos de gastos obrigatórios', exact: true });
    assert.equal(await expensePermission.isChecked(), false);
    await expensePermission.check();
    await drawer.getByRole('checkbox', { name: 'Registrar e estornar transferências', exact: true }).check();
    await drawer.getByRole('button', { name: 'Salvar permissões', exact: true }).click();
    await b.getByRole('status').filter({ hasText: 'Permissões salvas.' }).waitFor();
    await drawer.waitFor({ state: 'hidden' });
    await permissions.click();
    assert.equal(await expensePermission.isChecked(), true);
    assert.equal(await paymentPermission.isChecked(), false);
    await b.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });
    await gotoProfile(a);
    assert.equal(await a.getByRole('button', { name: /Contexto atual|Ver minhas contas|Gerenciar contas de/ }).count(), 0);
    const expenseRoute = { name: 'Registrar despesa', exact: true };
    const expenseLink = a.getByRole('link', expenseRoute).or(a.getByRole('button', expenseRoute)).first();
    if (!(await expenseLink.isVisible())) await a.getByRole('button', { name: 'Controle', exact: true }).first().click();
    await expenseLink.click();
    const expenseName = 'Compra lançada por Aline';
    await a.getByLabel('Nome da despesa', { exact: true }).last().fill(expenseName);
    await a.getByLabel('Valor da despesa', { exact: true }).last().fill('725');
    await a.getByLabel('Selecionar banco da despesa').last().click();
    await a.getByText('Conta de Bruno · Bruno', { exact: true }).filter({ visible: true }).last().click();
    await a.getByLabel('Escolher categoria de despesa').last().click();
    await a.getByText('Gastos do dia a dia', { exact: true }).filter({ visible: true }).last().click();
    await a.getByRole('button', expenseRoute).last().click();
    await a.getByText('Despesa cadastrada.', { exact: true }).waitFor();
    await environment.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const root = (index) => 'financialContexts/personal:' + people[index].id;
      const movement = await db.collection(root(1) + '/movements').where('name', '==', expenseName).get();
      assert.equal(movement.size, 1);
      assert.equal(movement.docs[0].data().createdBy, people[0].id);
      assert.equal(movement.docs[0].data().scopeId, people[1].id);
      assert.equal((await db.doc(root(1) + '/bankAccounts/browserLinkBank00001').get()).data().balanceCents, 13775);
      assert.equal((await db.doc(root(0) + '/bankAccounts/browserLinkBank00001').get()).data().balanceCents, 13500);
    });
    // A fresh route load also reconstructs the automatic workspace.
    await a.goto(origin + '/web/transfer-screen');
    await a.getByLabel('Selecionar banco de origem da transferência').last().click();
    await a.getByText('Conta de Aline · Você', { exact: true }).filter({ visible: true }).last().click();
    await a.getByLabel('Selecionar banco de destino da transferência').last().click();
    await a.getByText('Conta de Bruno · Bruno', { exact: true }).filter({ visible: true }).last().click();
    await a.getByPlaceholder('R$ 0,00', { exact: true }).last().fill('300');
    await a.getByRole('button', { name: 'Confirmar transferência', exact: true }).last().click();
    await a.getByText('Transferência registrada.', { exact: true }).waitFor();
    await environment.withSecurityRulesDisabled(async context => {
      const db = context.firestore();
      const readBalance = async index => (await db.doc('financialContexts/personal:' + people[index].id + '/bankAccounts/browserLinkBank00001').get()).data().balanceCents;
      assert.equal(await readBalance(0), 13200);
      assert.equal(await readBalance(1), 14075);
    });
    await a.waitForURL('**/web/home**');
    await a.getByText('Conta de Bruno · Bruno', { exact: true }).first().waitFor({ state: 'attached' });
    await a.getByText('Conta de Aline · Você', { exact: true }).first().waitFor({ state: 'attached' });
    await a.getByText('Conta de Clara · Clara', { exact: true }).first().waitFor({ state: 'attached' });
    await a.getByText('R$ 70,00', { exact: true }).filter({ visible: true }).first().waitFor();
    await a.getByRole('button', { name: 'Go to slide 3' }).click();
    await manage(b);
    await choose(b, 'Desvincular de Aline');
    await b.getByText('Vínculo removido.', { exact: true }).waitFor();
    await a.getByText('Conta de Bruno · Bruno', { exact: true }).first().waitFor({ state: 'detached' });
    await a.getByText('Conta de Clara · Clara', { exact: true }).first().waitFor({ state: 'attached' });
    await a.getByText('R$ 50,00', { exact: true }).filter({ visible: true }).first().waitFor();
    assert(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
    assert.deepEqual(errors, []);
    if (process.env.LUMUS_LINK_BROWSER_SHOTS) await a.screenshot({ path: process.env.LUMUS_LINK_BROWSER_SHOTS + '/links-' + width + '.png' });
    console.log(`OK ${width}px · contas vinculadas automáticas nas duas sessões, lançamento, transferência entre titulares, consolidação e revogação`);
  } catch (error) {
    if (process.env.LUMUS_LINK_BROWSER_SHOTS) {
      await Promise.all(contexts.flatMap((context, index) => context.pages().map(page =>
        page.screenshot({ path: process.env.LUMUS_LINK_BROWSER_SHOTS + '/links-failure-' + width + '-' + index + '.png' }))));
    }
    throw error;
  } finally {
    await Promise.all(contexts.map(context => context.close()));
  }
}

(async () => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8089');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9098');
  const environment = await initializeTestEnvironment({ projectId: project, firestore: { host: '127.0.0.1', port: 8089, rules: readFileSync('firestore.rules', 'utf8') } });
  const server = createWebServer(process.env.LUMUS_WEB_DIR || 'dist');
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    for (const width of [1440, 390]) await verify(browser, environment, width);
  } finally {
    await browser.close();
    await environment.cleanup();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
