const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase/app');
const { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } = require('firebase/auth');
const { connectFirestoreEmulator, collection, doc, getDoc, getDocs, getFirestore, limit, query, where, terminate, serverTimestamp, setDoc } = require('firebase/firestore');

const projectId = 'demo-lumus-foundation', origin = 'http://127.0.0.1:4173';
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, args: ['--no-sandbox'] });
  try {
    for (const width of [390, 1440]) {
      const email = `bank-color-${width}-${Date.now()}@lumus.test`, password = 'Lumus-local-2026!';
      const app = initializeApp({ projectId, apiKey: 'demo-api-key' }, email);
      const auth = getAuth(app); connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true });
      const db = getFirestore(app); connectFirestoreEmulator(db, '127.0.0.1', 8089);
      const { user: { uid } } = await createUserWithEmailAndPassword(auth, email, password);
      await setDoc(doc(db, 'users', uid), { name: 'Teste cor', email, adminUser: false, createdAt: serverTimestamp() });
      const key = `personal:${uid}`, page = await browser.newPage({ viewport: { width, height: 900 } }), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const button = name => page.getByRole('button', { name, exact: true });
      const color = name => page.getByText(name, { exact: true }).last();
      const colorField = () => button('Cor do banco');
      const bankSelection = () => button('Escolher ícone do banco');
      const chooseColor = async (label) => { await colorField().click(); await color(label).click(); };
      const chooseBank = async (label) => { await bankSelection().click(); await color(label).click(); };
      const hasBackground = async (locator, rgb) => locator.evaluate((el, expected) =>
        [...el.querySelectorAll('*')].some(child => getComputedStyle(child).backgroundColor === expected), rgb);
      await page.goto(`${origin}/web`);
      await page.getByLabel('Email', { exact: true }).last().fill(email);
      await page.getByLabel('Senha', { exact: true }).last().fill(password);
      await button('Entrar').click();
      await page.waitForURL('**/web/home**');
      await page.goto(`${origin}/web/add-register-bank`);
      await page.getByLabel('Nome da conta').last().fill('Conta colorida');
      await chooseBank('Nubank');
      await chooseColor('Azul');
      assert.match(await colorField().innerText(), /Azul/);
      assert(await hasBackground(bankSelection(), 'rgb(37, 99, 235)'));
      // Institution changes must preserve a deliberately chosen color.
      await chooseBank('Itaú');
      assert.match(await colorField().innerText(), /Azul/);
      assert(await hasBackground(bankSelection(), 'rgb(37, 99, 235)'));
      await page.getByLabel('Saldo inicial disponível').last().fill('100,00');
      await page.getByRole('button', { name: /Registrar banco/i }).click();
      await page.waitForURL('**/web/home**');
      const accounts = collection(db, 'financialContexts', key, 'bankAccounts');
      const rows = await getDocs(query(collection(db, 'financialContexts', key, 'accountOpenings'), where('type', '==', 'opening'), limit(20)));
      assert.equal(rows.size, 1);
      const id = rows.docs[0].id, account = await getDoc(doc(accounts, id));
      assert.equal(account.data().institutionKey, 'itau');
      assert.equal(account.data().colorHex, '#2563EB');
      const originalBalance = account.data().balanceCents ?? account.data().initialBalanceCents;
      assert.equal(originalBalance, 10000);
      const editUrl = `${origin}/web/add-register-bank?bankId=${id}&bankSource=new`;
      await page.goto(editUrl);
      await page.waitForFunction(() => document.querySelector('[aria-label="Cor do banco"]')?.textContent.includes('Azul'));
      await chooseColor('Verde');
      assert(await hasBackground(bankSelection(), 'rgb(16, 185, 129)'));
      await page.getByRole('button', { name: /Atualizar banco/i }).click();
      await page.waitForURL('**/web/home**');
      let saved = (await getDoc(doc(accounts, id))).data();
      assert.equal(saved.colorHex, '#10B981'); assert.equal(saved.balanceCents ?? saved.initialBalanceCents, originalBalance);
      await page.goto(editUrl);
      await page.waitForFunction(() => document.querySelector('[aria-label="Cor do banco"]')?.textContent.includes('Verde'));
      await chooseColor('Cor padrão');
      assert(await hasBackground(bankSelection(), 'rgb(236, 112, 0)'));
      await page.getByRole('button', { name: /Atualizar banco/i }).click();
      await page.waitForURL('**/web/home**');
      saved = (await getDoc(doc(accounts, id))).data();
      assert.equal(saved.colorHex, null); assert.equal(saved.balanceCents ?? saved.initialBalanceCents, originalBalance);
      assert.deepEqual(errors, []);
      console.log(`Cadastro/edição ${width}px: cor personalizada persistida para banco conhecido, prévia e restauração sem alterar saldo.`);
      await page.close(); await terminate(db); await deleteApp(app);
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
