// Run through the actual Web form with Firebase emulators only.
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase/app');
const { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } = require('firebase/auth');
const { getFirestore, connectFirestoreEmulator, doc, setDoc, serverTimestamp, terminate } = require('firebase/firestore');
const { createBank } = require('../../firebase/banks.ts');
const { createCategory } = require('../../firebase/categories.ts');
const { createMovement } = require('../../firebase/movements.ts');
const { createWebServer } = require('../../script/serve_web.cjs');
const assert = require('node:assert/strict');
(async()=>{
  const server=createWebServer('dist/totals-local');
  await new Promise(resolve=>server.listen(4173,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const app=initializeApp({apiKey:'demo-api-key',projectId:'demo-lumus-foundation'});
  const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9098',{disableWarnings:true});
  const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8089);
  let page;
  try{
    const email='period-total-'+Date.now()+'@lumus.test',password='Lumus-local-2026!';
    const {user}=await createUserWithEmailAndPassword(auth,email,password);
    await setDoc(doc(db,'users',user.uid),{name:'Pessoa sintética',email,adminUser:false,createdAt:serverTimestamp()});
    const scope={kind:'personal',uid:user.uid,id:user.uid},client={db,auth};
    const id=p=>p.padEnd(20,'0'), bank=id('summaryBank'),cat=id('summaryCategory');
    await createBank(client,scope,bank,{name:'Conta Resumo',institutionKey:'outro-banco',institutionName:'Banco',accountType:'checking',colorHex:null,initialBalanceCents:200000,openingDate:'2025-01-01',reason:''});
    await createCategory(client,scope,cat,{name:'Categoria',usageType:'both',isMandatoryExpense:false,isMandatoryGain:false,showInBothLists:true,iconFamily:null,iconName:null,iconStyle:null});
    for(let i=0;i<25;i++){
      const gain=i>=20;
      await createMovement(client,scope,id('summaryMovement'+String(i).padStart(2,'0')),{name:'Movimento '+i,type:gain?'gain':'expense',amountCents:gain?4000:1000,accountId:bank,categoryId:cat,categorySource:'new',date:'2026-12-12',explanation:'',paymentFormats:[],...(i===0?{paymentMethod:'credit'}:{})});
    }
    const ctx=await browser.newContext({viewport:{width:1280,height:960}});
    await ctx.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
    page=await ctx.newPage();page.setDefaultTimeout(25000);
    await page.goto('http://127.0.0.1:4173/web');
    await page.getByLabel('Email',{exact:true}).last().fill(email);
    await page.getByLabel('Senha',{exact:true}).last().fill(password);
    await page.getByRole('button',{name:'Entrar',exact:true}).click();
    await page.waitForURL('**/web/home**');
    await page.goto('http://127.0.0.1:4173/web/bank-movements?bankId='+bank+'&focusDate=12%2F12%2F2026');
    await page.getByText('Fatura em aberto',{exact:true}).first().waitFor();
    // Exact total includes the 5 movements beyond the first page.
    await page.getByText('25',{exact:true}).first().waitFor();
    for(const [label,amount] of [['Ganhos','200,00'],['Despesas','200,00'],['Fatura em aberto','10,00']]){
      const heading=page.getByText(label,{exact:true}).last();
      const card=heading.locator('../..');
      const value=card.getByText(new RegExp('^R\\$\\s*'+amount.replace('.','\\.')+'$')).first();
      await value.waitFor();
    }
    const body=await page.locator('body').innerText();
    assert.ok(!/FATURA EM ABERTO\s+Indisponível/i.test(body));
    console.log('PASS: Web summary reports 25 movements, R$200 income, R$200 expenses and R$10 invoice without scrolling.');
  }catch(e){if(page)console.error((await page.locator('body').innerText()).slice(-3000));throw e}
  finally{await browser.close();await terminate(db);await deleteApp(app);server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
