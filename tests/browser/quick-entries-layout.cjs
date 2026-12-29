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
    const button = (name) => page.getByRole('button', { name, exact: true });
    await page.goto(`${origin}/web`);
    await page.getByLabel('Email', { exact: true }).last().fill(email);
    await page.getByLabel('Senha', { exact: true }).last().fill(password);
    await button('Entrar').click();
    await page.waitForURL('**/web/home**');
    // Seed only this test browser's local receipt history; never write a real transaction.
    await page.evaluate(({ uid, projectId }) => {
      const base = { date: '2026-12-29', accountId: 'quickWebBank00000001', destinationId: '', category: '', itemId: '', installments: '1', advance: '', fees: '', explanation: '', payment: '', gainFormat: '', reference: '', destinationReference: '', saved: true };
      localStorage.setItem(`lumus:quick-entries:v1:${projectId}:${uid}:personal:${uid}`, JSON.stringify([
        { ...base, id: 'registeredExpense001', type: 'expense', name: 'Mercado registrado', amount: 'R$ 123,45', category: 'quickWebCost00000001' },
        { ...base, id: 'registeredIncome0001', type: 'gain', name: 'Pagamento registrado', amount: 'R$ 500,00', category: 'quickWebGain00000001' },
      ]));
    }, { uid, projectId });
    await page.goto(`${origin}/web/quick-entries`);
    const heading = page.getByRole('img', { name: 'Central de Lançamentos Rápidos' }).first();
    await heading.waitFor();
    const bannerTitle = await heading.boundingBox();
    assert.ok(bannerTitle && bannerTitle.width > 0 && bannerTitle.height > 0 && bannerTitle.x >= 0 && bannerTitle.x + bannerTitle.width <= width + 1);
    await page.screenshot({ path: `/tmp/lumus-quick-banner-${width}.png` });

    await button('Adicionar').waitFor();
    await page.waitForFunction(() => [...document.querySelectorAll('button,[role=button]')].some(el => el.textContent.trim() === 'Adicionar' && el.getAttribute('aria-disabled') !== 'true' && !el.disabled));
    await button('Adicionar').click();
    await page.getByLabel('Nome do lançamento 1').fill('Mercado teste');
    await page.getByLabel('Valor do lançamento 1').fill('12,50');
    const status = page.getByText('Pendente', { exact: true }).first();
    const statusRect = await status.boundingBox();
    assert.ok(statusRect && statusRect.width > 35 && statusRect.height < 45, 'O status deve permanecer legível, sem empilhar letras.');
    if (width < 390) {
      const date = await page.getByLabel('Data do lançamento 1').boundingBox();
      const amount = await page.getByLabel('Valor do lançamento 1').boundingBox();
      assert.ok(date && amount && amount.y >= date.y + date.height, 'Data e valor empilhados não podem se sobrepor.');
    }
    const frame = page.getByTestId('quick-entries-content-frame');
    await frame.waitFor();
    const rect = await frame.boundingBox();
    assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= width + 1, 'Central deve caber no viewport.');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Não deve haver overflow horizontal.');
    await page.getByLabel('Nome do lançamento 1').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `/tmp/lumus-quick-layout-${width}${process.env.LUMUS_TEST_DARK_MODE === '1' ? '-dark' : ''}.png` });
    await button('Duplicar lançamento 1').click();
    assert.equal(await page.getByLabel('Nome do lançamento 2').inputValue(), 'Mercado teste');
    await button('Remover lançamento 2').click();
    assert.equal(await page.getByLabel('Nome do lançamento 2').count(), 0);
    await page.getByRole('button', { name: 'Ver 2 registros concluídos' }).click();
    const openReceipt = page.getByRole('button', { name: 'Expandir detalhes de Mercado registrado' });
    await openReceipt.waitFor();
    await openReceipt.click();
    await page.getByRole('button', { name: 'Duplicar lançamento registrado 1' }).waitFor();
    const receipt = page.getByRole('button', { name: 'Recolher detalhes de Mercado registrado' });
    const bounds = await receipt.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width + 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Drawer não deve causar overflow horizontal.');
    await page.screenshot({ path: `/tmp/lumus-qe-rev5-receipts-${width}.png` });
    await page.getByRole('button', { name: 'Expandir detalhes de Pagamento registrado' }).click();
    await page.getByRole('button', { name: 'Remover lançamento da lista 2' }).click();
    await page.getByRole('button', { name: 'Fechar lançamentos registrados' }).click();
    await page.getByRole('button', { name: 'Ver 1 registros concluídos' }).waitFor();
    // The shared centred modal footer must not paint a separator, including logout.
    const logout = page.getByRole('button', { name: 'Sair', exact: true });
    if (!(await logout.first().isVisible())) {
      const menu = page.getByRole('button', { name: 'Abrir menu', exact: true });
      if (await menu.isVisible()) await menu.click();
      else await page.getByRole('button', { name: 'Config', exact: true }).click();
    }
    await logout.first().click();
    const logoutModal = page.getByTestId('logout-confirmation');
    await logoutModal.waitFor();
    await logoutModal.getByRole('button', { name: 'Cancelar', exact: true }).waitFor();
    await page.waitForTimeout(500); // wait for the entrance animation before capturing the modal
    const footerBorder = await logoutModal.getByRole('button', { name: 'Cancelar', exact: true }).evaluate(el => {
      const footer = el.parentElement;
      return { width: getComputedStyle(footer).borderTopWidth, containsBoth: footer.textContent.includes('Cancelar') && footer.textContent.includes('Sair') };
    });
    assert.equal(footerBorder.containsBoth, true, 'A borda inspecionada deve pertencer ao rodapé, não ao botão.');
    assert.equal(footerBorder.width, '0px', 'Rodapé do modal não deve possuir linha de separação.');
    await page.screenshot({ path: `/tmp/lumus-qe-rev5-logout-${width}.png` });
    await logoutModal.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await logoutModal.waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    console.log(`Central Web ${width}px: banner, formulário, duplicação, drawer de registros, modal sem divisória e ausência de overflow global.`);
  } finally {
    await browser.close();
    await fixtures.cleanup();
    await deleteApp(app);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
