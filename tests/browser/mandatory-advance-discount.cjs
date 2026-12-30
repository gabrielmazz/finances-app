const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase/app');
const { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } = require('firebase/auth');
const { connectFirestoreEmulator, collection, doc, getDoc, getDocs, getFirestore, limit, query, Timestamp, setDoc } = require('firebase/firestore');
const { initializeTestEnvironment } = require('@firebase/rules-unit-testing');

const projectId = 'demo-lumus-foundation';
const origin = 'http://127.0.0.1:4173';
const email = `advance-web-${Date.now()}@lumus.test`;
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
  const bank = 'advanceWebBank000001', category = 'advanceWebTag0000001', template = 'advanceWebPlan000001';
  try {
    await fixtures.withSecurityRulesDisabled(async context => {
      const store = context.firestore(), now = Timestamp.now(), opening = Timestamp.fromDate(new Date('2025-01-01'));
      const common = { schemaVersion: 1, scopeKind: 'personal', scopeId: uid, revision: 0, createdBy: uid, updatedBy: uid, createdAt: now, updatedAt: now };
      await setDoc(doc(store, 'users', uid), { name: 'Teste adiantamento', email, adminUser: false, createdAt: now });
      await setDoc(doc(store, 'financialUserSelfCyclePermissions', uid), { permissions: ['expense-cycle-adjust'], updatedAt: now });
      await setDoc(doc(store, 'financialContexts', key, 'bankAccounts', bank), { ...common, status: 'active', name: 'Banco teste', institutionKey: 'outro-banco', institutionName: 'Banco', accountType: 'checking', colorHex: null, initialBalanceCents: 100000, balanceCents: 100000, balanceRevision: 0, openingDate: opening });
      await setDoc(doc(store, 'financialContexts', key, 'accountOpenings', bank), { schemaVersion: 1, scopeKind: 'personal', scopeId: uid, accountId: bank, type: 'opening', amountCents: 100000, date: opening, reason: '', createdBy: uid, createdAt: now });
      await setDoc(doc(store, 'financialContexts', key, 'categories', category), { ...common, status: 'active', name: 'Categoria teste', usageType: 'expense', isMandatoryExpense: true, isMandatoryGain: false, showInBothLists: false, iconFamily: null, iconName: null, iconStyle: null });
      await setDoc(doc(store, 'financialContexts', key, 'mandatoryTemplates', template), { ...common, type: 'expense', name: 'Seguro teste', valueInCents: 36000, categoryId: category, categorySource: 'new', description: '', dueDay: 15, usesBusinessDays: false, installmentTotal: 3, installmentTotalValueInCents: 108000, installmentStartDate: Timestamp.fromDate(new Date('2026-12-01')), installmentsCompleted: 0, isActive: true, lastCycle: null, lastMovementDate: null, lastAmountCents: null, lastInstallments: 0, lastMovementId: null, lastCycleAmountCents: null, lastCycleInstallments: 0 });
    });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const button = name => page.getByRole('button', { name, exact: true });
    await page.goto(`${origin}/web`);
    await page.getByLabel('Email', { exact: true }).last().fill(email);
    await page.getByLabel('Senha', { exact: true }).last().fill(password);
    await button('Entrar').click();
    await page.waitForURL('**/web/home**');
    await page.goto(`${origin}/web/mandatory-expenses`);
    await button('Expandir detalhes de Seguro teste').click();
    await button('Adiantar parcelas restantes de Seguro teste').click();
    await page.getByLabel('Quantidade de parcelas a adiantar').fill('2');
    await button('Continuar').click();
    await page.waitForURL('**/web/add-register-expenses?**');
    const value = page.getByLabel('Valor da despesa', { exact: true });
    await value.waitFor();
    await page.waitForFunction(() => {
      const input = document.querySelector('input[aria-label="Valor da despesa"]');
      return input && !input.readOnly && !input.disabled && input.value.includes('720');
    });
    await value.fill('69000');
    assert.match(await value.inputValue(), /690,00/);
    await page.getByText(/Valor previsto:.*720,00.*Diferença:.*30,00/).waitFor();
    const selector = button('Selecionar banco da despesa');
    if (await selector.isVisible() && !(await selector.innerText()).includes('Banco teste')) {
      await selector.click();
      await page.getByText('Banco teste', { exact: true }).last().click();
    }
    await button('Registrar despesa').click();
    await page.waitForURL(url => !url.pathname.includes('add-register-expenses'), { timeout: 20000 });
    const plan = (await getDoc(doc(db, 'financialContexts', key, 'mandatoryTemplates', template))).data();
    assert.equal(plan.installmentsCompleted, 2);
    assert.equal(plan.lastAmountCents, 69000);
    assert.equal(plan.installmentTotalValueInCents, 108000);
    const account = (await getDoc(doc(db, 'financialContexts', key, 'bankAccounts', bank))).data();
    assert.equal(account.balanceCents, 31000);
    const ledger = await getDocs(query(collection(db, 'financialContexts', key, 'movements'), limit(20)));
    assert.equal(ledger.size, 1);
    assert.equal(ledger.docs[0].data().plannedInstallmentCents, 72000);
    assert.equal(ledger.docs[0].data().amountCents, 69000);
    assert.deepEqual(errors, []);
    console.log('Web: adiantamento de duas parcelas com desconto, saldo efetivo e previsão preservada.');
  } finally {
    await browser.close();
    await fixtures.cleanup();
    await deleteApp(app);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
