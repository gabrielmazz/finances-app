// Synthetic browser smoke test. Run only against local Auth and Firestore emulators.
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase/app');
const { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } = require('firebase/auth');
const { getFirestore, connectFirestoreEmulator, doc, setDoc, serverTimestamp, collection, getDocsFromServer, getDocFromServer, query, where, limit, terminate } = require('firebase/firestore');
const { createWebServer } = require('../../script/serve_web.cjs');
const assert = require('node:assert/strict');
(async () => {
  const server = createWebServer('dist/investments-local');
  await new Promise(resolve => server.listen(4173, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', args:['--no-sandbox']});
  const app = initializeApp({apiKey:'demo-api-key', projectId:'demo-lumus-foundation'});
  const auth = getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9098',{disableWarnings:true});
  const db = getFirestore(app); connectFirestoreEmulator(db,'127.0.0.1',8089);
  let page;
  try {
    const email = 'investment-browser-' + Date.now() + '@lumus.test', password = 'Lumus-local-2026!';
    const {user} = await createUserWithEmailAndPassword(auth,email,password);
    await setDoc(doc(db,'users',user.uid),{name:'Pessoa Investimentos',email,adminUser:false,createdAt:serverTimestamp()});
    const ctx = await browser.newContext({viewport:{width:1280,height:960}});
    await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
    page=await ctx.newPage(); page.setDefaultTimeout(20000);
    await page.goto('http://127.0.0.1:4173/web');
    await page.getByLabel('Email',{exact:true}).last().fill(email);
    await page.getByLabel('Senha',{exact:true}).last().fill(password);
    await page.getByRole('button',{name:'Entrar',exact:true}).click();
    await page.waitForURL('**/web/home**');
    await page.goto('http://127.0.0.1:4173/web/add-register-bank');
    await page.getByLabel('Nome da conta',{exact:true}).last().fill('Banco Sintético');
    await page.getByLabel('Instituição financeira',{exact:true}).last().fill('Teste');
    await page.getByLabel('Saldo inicial disponível',{exact:true}).last().fill('1.500,00');
    await page.getByRole('button',{name:'Registrar banco',exact:true}).click();
    await page.waitForURL('**/web/home**');
    const key='personal:'+user.uid;
    const list = (name)=>getDocsFromServer(query(collection(db,'financialContexts',key,name),limit(20)));
    const banks=await getDocsFromServer(query(collection(db,'financialContexts',key,'accountOpenings'),where('type','==','opening'),limit(20))); assert.equal(banks.size,1);
    const bankId=banks.docs[0].id;
    await page.goto('http://127.0.0.1:4173/web/add-finance');
    await page.getByLabel('Nome do investimento',{exact:true}).last().fill('CDB Teste');
    await page.getByLabel('Valor inicial investido',{exact:true}).last().fill('100,00');
    await page.getByRole('button',{name:'Selecionar banco do investimento',exact:true}).click();
    await page.getByText('Banco Sintético',{exact:true}).last().click();
    await page.getByRole('button',{name:'Salvar investimento',exact:true}).click();
    await page.waitForTimeout(1500);
    const positions=await list('investments'); assert.equal(positions.size,1);
    assert.equal(positions.docs[0].data().name,'CDB Teste');
    assert.equal(positions.docs[0].data().initialValueInCents,10000);
    assert.equal((await list('investmentEvents')).size,1);
    assert.equal((await getDocFromServer(doc(db,'financialContexts',key,'bankAccounts',bankId))).data().balanceCents,140000);
    console.log('PASS: registration through Web UI, one event, balance 1500 -> 1400.');
  } catch(error) {
    if (page) console.error((await page.locator('body').innerText()).slice(-1500));
    throw error;
  } finally {
    await browser.close(); await terminate(db); await deleteApp(app); server.close();
  }
})().catch(e=>{console.error(e);process.exit(1)});
