const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase/app');
const { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } = require('firebase/auth');
const { connectFirestoreEmulator, collection, doc, getDoc, getDocs, getFirestore, limit, query, Timestamp, setDoc, updateDoc } = require('firebase/firestore');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');

const projectId = 'demo-lumus-foundation';
const origin = 'http://127.0.0.1:4173';
const width = Number(process.env.LUMUS_TEST_WIDTH || 1440);
const email = `quick-web-${width}-${process.pid}-${Date.now()}@lumus.test`;
const password = 'Lumus-local-2026!';

(async () => {
  const app = initializeApp({ projectId, apiKey: 'demo-api-key' }, email);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8089);
  const { user: { uid } } = await createUserWithEmailAndPassword(auth, email, password);
  const key = `personal:${uid}`;
  const fixtures = await initializeTestEnvironment({ projectId, firestore: { host: '127.0.0.1', port: 8089 } });
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] });
  try {
    await fixtures.withSecurityRulesDisabled(async context => {
      const store = context.firestore(), now = Timestamp.now(), opening = Timestamp.fromDate(new Date('2025-01-01'));
      await setDoc(doc(store, 'users', uid), { name: 'Teste Central', email, adminUser: false, createdAt: now });
      const common = { schemaVersion: 1, scopeKind: 'personal', scopeId: uid, status: 'active',
        revision: 0, createdBy: uid, updatedBy: uid, createdAt: now, updatedAt: now };
      for (const [id, name, balance] of [['quickWebBank00000001', 'Banco da Central', 10_000], ['quickWebBank00000002', 'Segunda conta', 2_000]]) {
        await setDoc(doc(store, 'financialContexts', key, 'bankAccounts', id), { ...common, name,
          institutionKey: 'outro-banco', institutionName: 'Banco', accountType: 'checking', colorHex: null,
          initialBalanceCents: balance, balanceCents: balance, balanceRevision: 0, openingDate: opening });
        await setDoc(doc(store, 'financialContexts', key, 'accountOpenings', id), { schemaVersion: 1, scopeKind: 'personal',
          scopeId: uid, accountId: id, type: 'opening', amountCents: balance, date: opening, reason: '', createdBy: uid, createdAt: now });
      }
      for (const [id, name, type] of [['quickWebCost00000001', 'Compras Central', 'expense'], ['quickWebGain00000001', 'Receitas Central', 'gain']]) {
        await setDoc(doc(store, 'financialContexts', key, 'categories', id), { ...common, name, usageType: type,
          isMandatoryExpense: false, isMandatoryGain: false, showInBothLists: false, iconFamily: null, iconName: null, iconStyle: null });
      }
    });
    const page = await browser.newPage({ viewport: { width, height: width >= 1000 ? 1000 : 844 } });
    const errors = [];
    if (process.env.LUMUS_TEST_DARK_MODE === '1') await page.addInitScript(() => localStorage.setItem('@finances/theme-mode', 'dark'));
    page.on('pageerror', error => errors.push(error.message));
    const select = async (field, label) => {
      await page.getByRole('combobox', { name: field, exact: true }).click();
      await page.getByRole('option', { name: label, exact: true }).click();
    };
    const button = (name) => page.getByRole('button', { name, exact: true });
    await page.goto(`${origin}/web`);
    await page.getByLabel('Email', { exact: true }).last().fill(email);
    await page.getByLabel('Senha', { exact: true }).last().fill(password);
    await button('Entrar').click();
    await button('Lançamentos rápidos').click();
    const heading = page.getByRole('heading', { name: 'Central de Lançamentos Rápidos' });
    await heading.waitFor();
    assert.ok(await heading.evaluate(element => {
      const bounds = element.getBoundingClientRect();
      return element.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2));
    }), 'O título deve ficar na frente do fundo amarelo.');

    await button('Adicionar').waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('button,[role=button]')].some(el => el.textContent.trim() === 'Adicionar' && el.getAttribute('aria-disabled') !== 'true' && !el.disabled));
    await page.keyboard.press('Alt+n');
    await page.getByLabel('Nome do lançamento 1').fill('Mercado teste');
    await page.getByLabel('Valor do lançamento 1').fill('12,50');
    await select('Conta do lançamento 1', 'Banco da Central');
    await select('Categoria do lançamento 1', 'Compras Central');

    await button('Duplicar lançamento 1').click();
    assert.equal(await page.getByLabel('Nome do lançamento 2').inputValue(), 'Mercado teste');
    await button('Remover lançamento 2').click();

    await select('Tipo de lançamento', 'Ganho');
    await button('Adicionar').click();
    await page.getByLabel('Nome do lançamento 2').fill('Venda teste');
    await page.getByLabel('Valor do lançamento 2').fill('50,00');
    await select('Conta do lançamento 2', 'Banco da Central');
    await select('Categoria do lançamento 2', 'Receitas Central');

    await select('Tipo de lançamento', 'Transferência');
    await button('Adicionar').click();
    await page.getByLabel('Valor do lançamento 3').fill('15,00');
    await select('Conta de origem do lançamento 3', 'Banco da Central');
    await button('Registrar lista (3)').click();
    await page.getByText('Selecione a conta de destino.', { exact: true }).waitFor();
    assert.equal((await getDocs(query(collection(db, 'financialContexts', key, 'movements'), limit(20)))).size, 0);
    await select('Conta de destino do lançamento 3', 'Segunda conta');
    await page.getByLabel('Data do lançamento 3').fill('15/06/2025');
    await button('Mover lançamento 3 para cima').click();
    assert.equal(await page.getByLabel('Valor do lançamento 2').inputValue(), '15,00');
    await page.getByText(/^3 lançamentos · 0 pendências$/).waitFor();
    await page.reload();
    await page.getByText('Rascunho recuperado deste dispositivo.', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Data do lançamento 2').inputValue(), '15/06/2025');
    await page.getByText(/^3 lançamentos · 0 pendências$/).waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('button,[role=button]')].some(el => el.textContent.trim() === 'Registrar lista (3)' && el.getAttribute('aria-disabled') !== 'true' && !el.disabled));
    await page.screenshot({ path: `/tmp/lumus-quick-${width}.png`, fullPage: false });
    await page.keyboard.press('Control+Enter');
    try {
      await page.getByText('Registrado', { exact: true }).nth(2).waitFor({ timeout: 15000 });
    } catch (error) {
      await page.screenshot({ path: `/tmp/lumus-quick-failure-${width}.png` });
      error.message += '\n' + (await page.getByRole('alert').allTextContents()).join('\n');
      throw error;
    }
    assert.equal((await getDoc(doc(db, 'financialContexts', key, 'bankAccounts', 'quickWebBank00000001'))).data().balanceCents, 12_250);
    assert.equal((await getDoc(doc(db, 'financialContexts', key, 'bankAccounts', 'quickWebBank00000002'))).data().balanceCents, 3_500);
    assert.equal((await getDocs(query(collection(db, 'financialContexts', key, 'movements'), limit(20)))).size, 4);
    await page.reload();
    await page.getByText('Registrado', { exact: true }).nth(2).waitFor();
    assert.equal(await button('Registrar lista (3)').count(), 0);
    await button('Limpar registrados').click();
    await button('Adicionar').click();
    await page.getByLabel('Nome do lançamento 1').fill('Despesa já válida');
    await page.getByLabel('Valor do lançamento 1').fill('5,00');
    await select('Conta do lançamento 1', 'Banco da Central');
    await select('Categoria do lançamento 1', 'Compras Central');
    await select('Tipo de lançamento', 'Ganho');
    await button('Adicionar').click();
    await page.getByLabel('Nome do lançamento 2').fill('Ganho para reenvio');
    await page.getByLabel('Valor do lançamento 2').fill('9,00');
    await select('Conta do lançamento 2', 'Banco da Central');
    await select('Categoria do lançamento 2', 'Receitas Central');
    const setGainCategoryStatus = status => fixtures.withSecurityRulesDisabled(context =>
      updateDoc(doc(context.firestore(), 'financialContexts', key, 'categories', 'quickWebGain00000001'), { status }));
    await setGainCategoryStatus('archived');
    await button('Registrar lista (2)').click();
    await page.getByText('Falhou', { exact: true }).waitFor();
    await page.getByText('Registrado', { exact: true }).waitFor();
    await setGainCategoryStatus('active');
    await button('Atualizar dados').click();
    await page.waitForFunction(() => [...document.querySelectorAll('input')].some(input =>
      input.getAttribute('aria-label') === 'Categoria do lançamento 2' && input.value === 'Receitas Central'));
    await button('Tentar novamente (1)').click();
    await page.getByText('Registrado', { exact: true }).nth(1).waitFor();
    assert.equal((await getDoc(doc(db, 'financialContexts', key, 'bankAccounts', 'quickWebBank00000001'))).data().balanceCents, 12_650);
    assert.equal((await getDocs(query(collection(db, 'financialContexts', key, 'movements'), limit(20)))).size, 6);
    assert.deepEqual(errors, []);
    console.log(`Central web ${width}px: rascunho recuperado, lote misto, nova tentativa isolada e saldos verificados.`);
  } finally {
    await browser.close();
    await fixtures.cleanup();
    await deleteApp(app);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
