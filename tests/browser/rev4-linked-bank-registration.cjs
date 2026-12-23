const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { chromium } = require('playwright');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { Timestamp } = require('firebase/firestore');
const { createWebServer } = require('../../script/serve_web.cjs');
const { createBank, readBank } = require('../../firebase/banks.ts');
const { createCategory } = require('../../firebase/categories.ts');
const { saveMandatoryTemplate } = require('../../firebase/mandatory.ts');
const { getDocsFromServer, collection, query, limit } = require('firebase/firestore');

const project = 'demo-lumus-foundation', password = 'Synthetic-rev4-test!123';
const port = 4178, origin = 'http://127.0.0.1:' + port;
const bankId = 'rev4BrowserBank00001', categoryId = 'rev4BrowserTag000001';
const name = { expense: 'Despesa recorrente', gain: 'Ganho recorrente' };
const templateId = { expense: 'rev4BrowserExp000001', gain: 'rev4BrowserGain00001' };
const caseFlags = [
  ['expense', false, 'Registrar gastos avulsos'],
  ['gain', false, 'Registrar ganhos avulsos'],
  ['expense', true, 'Registrar pagamentos de gastos obrigatórios'],
  ['gain', true, 'Registrar recebimentos de ganhos obrigatórios'],
];

async function createUser(name) {
  const email = `rev4-${name}-${Date.now()}@lumus.test`;
  const response = await fetch('http://127.0.0.1:9098/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert(response.ok);
  return { name, email, id: (await response.json()).localId };
}

(async () => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8089');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9098');
  const env = await initializeTestEnvironment({ projectId: project, firestore: { host: '127.0.0.1', port: 8089, rules: readFileSync('firestore.rules','utf8') } });
  const server = createWebServer(process.env.LUMUS_WEB_DIR || 'dist/rev4-permission-local');
  await new Promise(resolve => server.listen(port, '127.0.0.1', resolve));
  const [owner, guest] = await Promise.all(['Titular', 'Convidado'].map(createUser));
  const own = uid => ({ kind: 'personal', uid, id: uid });
  const client = user => ({ auth: { currentUser: { uid: user.id } }, db: env.authenticatedContext(user.id).firestore() });
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore(), batch = db.batch();
    for (const person of [owner, guest]) batch.set(db.doc('users/' + person.id), { name: person.name, email: person.email, createdAt: Timestamp.now(), adminUser: false });
    const participants = [owner.id, guest.id].sort(), acceptedAt = Timestamp.now();
    batch.set(db.doc('financialUserLinks/' + participants.join(':')), {
      schemaVersion: 1, participants, status: 'linked', revision: 2, senderId: owner.id,
      senderName: owner.name, recipientName: guest.name, inviteId: 'rev4BrowserInvite01',
      createdAt: Timestamp.fromMillis(acceptedAt.toMillis() - 60000), updatedAt: acceptedAt,
      acceptedAt, lastActorId: guest.id, lastOperationId: 'rev4BrowserAccept01',
    });
    await batch.commit();
  });
  const ownerClient = client(owner), guestClient = client(guest);
  for (const [person, actor] of [[owner, ownerClient], [guest, guestClient]]) {
    await createBank(actor, own(person.id), bankId, { name: 'Banco de ' + person.name, institutionName: 'Banco', institutionKey: 'outro-banco', accountType: 'checking',
      colorHex: null, initialBalanceCents: 10000, openingDate: '2025-01-01', reason: '' });
    await createCategory(actor, own(person.id), categoryId, { name: 'Categoria', usageType: 'both', isMandatoryExpense: true, isMandatoryGain: true, showInBothLists: true,
      iconFamily: null, iconName: null, iconStyle: null });
  }
  for (const type of ['expense','gain']) await saveMandatoryTemplate(ownerClient, own(owner.id), templateId[type], {
    type, name: name[type], categoryId, categorySource: 'new', description: '', dueDay: 1, valueInCents: 100, usesBusinessDays: false,
    installmentTotal: null, installmentTotalValueInCents: null, installmentStartDate: null,
  }, null);
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] });
  const errors = [];
  const open = async person => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(15000);
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => { const url = new URL(route.request().url()); return url.hostname === '127.0.0.1' || !url.protocol.startsWith('http') ? route.continue() : route.abort(); });
    await page.goto(origin + '/web');
    await page.getByLabel('Email', { exact: true }).fill(person.email);
    await page.getByLabel('Senha', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Entrar', exact: true }).click();
    await page.waitForURL('**/web/home**');
    return page;
  };
  const a = await open(owner), b = await open(guest);
  const label = (page, value) => page.getByLabel(value, { exact: true }).last();
  const button = (page, value) => page.getByRole('button', { name: value, exact: true }).last();
  const text = (page, value) => page.getByText(value, { exact: true }).filter({ visible: true }).last();
  const bankLabel = type => type === 'gain' ? 'Selecionar banco do ganho' : 'Selecionar banco da despesa';
  const regularRoute = type => type === 'gain' ? 'add-register-gain' : 'add-register-expenses';
  const mandatoryRoute = type => type === 'gain' ? 'mandatory-gains' : 'mandatory-expenses';
  const registeredLabel = type => type === 'gain' ? 'Registrar ganho' : 'Registrar despesa';
  const registerCycleLabel = type => `Registrar ${type === 'gain' ? 'recebimento' : 'pagamento'} de ${name[type]} · Titular`;
  const ownerBank = 'Banco de Titular · Titular', guestBank = 'Banco de Convidado · Você';
  const go = (page, path) => page.goto(origin + '/web/' + path);
  const balance = async () => (await readBank(ownerClient, own(owner.id), { id: bankId, source: 'new' })).balanceInCents;
  async function grant(selected, initial = false) {
    await go(a, 'profile');
    await button(a, 'Permissões de Convidado').click();
    const drawer = a.getByRole('dialog', { name: 'Permissões de Convidado' });
    const group = drawer.getByRole('group', { name: 'Lançamentos nas minhas contas' });
    await group.waitFor();
    assert.equal(await group.getByRole('checkbox').count(), 4);
    if (initial && process.env.LUMUS_LINK_BROWSER_SHOTS) { await a.waitForTimeout(400); await a.screenshot({ path: process.env.LUMUS_LINK_BROWSER_SHOTS + '/rev4-permission-drawer.png' }); }
    let changed = false;
    for (const [,,flag] of caseFlags) {
      const box = group.getByRole('checkbox', { name: flag, exact: true });
      if (initial) assert.equal(await box.isChecked(), false);
      const target = flag === selected;
      if ((await box.isChecked()) !== target) { await box.setChecked(target); changed = true; }
    }
    const transfer = drawer.getByRole('checkbox', { name: 'Registrar e estornar transferências', exact: true });
    assert.equal(await transfer.isChecked(), false);
    if (changed) {
      await drawer.getByRole('button', { name: 'Salvar permissões', exact: true }).click();
      await a.getByRole('status').filter({ hasText: 'Permissões salvas.' }).waitFor();
    } else await a.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });
  }
  async function regularBankOptions(type, allowed) {
    await go(b, regularRoute(type));
    await label(b, type === 'gain' ? 'Nome do ganho' : 'Nome da despesa').fill('Registro avulso ' + type);
    await label(b, type === 'gain' ? 'Valor do ganho' : 'Valor da despesa').fill('100');
    if (type === 'gain') await text(b, 'Renda variável').click();
    await label(b, bankLabel(type)).click();
    await text(b, guestBank).waitFor();
    if (allowed) await text(b, ownerBank).waitFor();
    else assert.equal(await text(b, ownerBank).count(), 0);
  }
  async function cycleOptions(type, allowed) {
    await go(b, mandatoryRoute(type));
    await label(b, `Expandir detalhes de ${name[type]} · Titular`).click();
    const control = label(b, registerCycleLabel(type));
    if (allowed) {
      await control.click();
      await button(b, 'Registrar').click();
      await b.waitForURL('**/' + regularRoute(type) + '?**');
      await label(b, bankLabel(type)).click();
      await text(b, ownerBank).waitFor();
      assert.equal(await text(b, guestBank).count(), 0);
    } else if (await control.count()) assert.equal(await control.isEnabled(), false);
  }
  try {
    await grant(null, true);
    await regularBankOptions('expense', false);
    await regularBankOptions('gain', false);
    await cycleOptions('expense', false);
    await cycleOptions('gain', false);
    let expectedBalance = 10000;
    for (const [type, mandatory, flag] of caseFlags) {
      await grant(flag);
      if (mandatory) {
        await cycleOptions(type, true);
        await text(b, ownerBank).click();
      } else {
        await regularBankOptions(type, true);
        await text(b, ownerBank).click();
        await label(b, type === 'gain' ? 'Escolher categoria de ganho' : 'Escolher categoria de despesa').click();
        await text(b, 'Categoria').click();
      }
      await button(b, registeredLabel(type)).click();
      expectedBalance += type === 'gain' ? 100 : -100;
      for (let i = 0; i < 80 && await balance() !== expectedBalance; i++) await new Promise(resolve => setTimeout(resolve, 100));
      assert.equal(await balance(), expectedBalance);
      assert.equal((await readBank(guestClient, own(guest.id), { id: bankId, source: 'new' })).balanceInCents, 10000);
      console.log(flag + ' OK pelo formulário Web no banco da titular');
      await grant(null);
      await regularBankOptions('expense', false);
      await regularBankOptions('gain', false);
    }
    const movements = await getDocsFromServer(query(collection(ownerClient.db, 'financialContexts', 'personal:' + owner.id, 'movements'), limit(20)));
    assert.equal(movements.size, 4);
    for (const movement of movements.docs) {
      assert.equal(movement.data().createdBy, guest.id);
      assert.equal(movement.data().scopeId, owner.id);
      assert.equal(movement.data().accountId, bankId);
    }
    assert.deepEqual(errors, []);
  } catch (error) {
    console.error('Titular:', (await a.locator('body').innerText()).slice(0, 3000));
    console.error('Convidado:', (await b.locator('body').innerText()).slice(0, 3000));
    if (process.env.LUMUS_LINK_BROWSER_SHOTS) {
      await a.screenshot({ path: process.env.LUMUS_LINK_BROWSER_SHOTS + '/rev4-permission-owner.png' });
      await b.screenshot({ path: process.env.LUMUS_LINK_BROWSER_SHOTS + '/rev4-permission-guest.png' });
    }
    throw error;
  } finally {
    await browser.close();
    await env.cleanup();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
