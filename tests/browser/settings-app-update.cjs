// Emulators only: verify illustrated accordion cards, manual update and global modal on non-home routes.
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase/app');
const { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } = require('firebase/auth');
const { getFirestore, connectFirestoreEmulator, doc, setDoc, serverTimestamp, terminate } = require('firebase/firestore');
const { createWebServer } = require('../../script/serve_web.cjs');
const assert = require('node:assert/strict');
const release=require('../../public/lumus-release.json');
(async()=>{
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:8089');
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,'127.0.0.1:9098');
  const server=createWebServer(process.env.LUMUS_SETTINGS_WEB_EXPORT||'dist/rev6-settings-local');
  await new Promise(resolve=>server.listen(4186,'127.0.0.1',resolve));
  const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
  const app=initializeApp({apiKey:'demo-api-key',projectId:'demo-lumus-foundation'});
  const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9098',{disableWarnings:true});
  const db=getFirestore(app);connectFirestoreEmulator(db,'127.0.0.1',8089);
  let page;
  try{
    const email='rev6-settings-'+Date.now()+'@lumus.test',password='Synthetic-Lumus-2026!';
    const {user}=await createUserWithEmailAndPassword(auth,email,password);
    await setDoc(doc(db,'users',user.uid),{name:'Pessoa sintética',email,adminUser:false,createdAt:serverTimestamp()});
    for(const width of [1280,390]){
      const context=await browser.newContext({viewport:{width,height:900},colorScheme:width===390?'dark':'light'});
      if(width===390)await context.addInitScript(()=>localStorage.setItem('@finances/theme-mode','dark'));
      let served=release,requests=0;
      await context.route('**/*',route=>{
        const u=new URL(route.request().url());if(u.hostname!=='127.0.0.1')return route.abort();
        if(u.pathname==='/lumus-release.json'){requests++;return route.fulfill({json:served})}
        return route.continue();
      });
      page=await context.newPage();
      page.setDefaultTimeout(25000);
      await page.goto('http://127.0.0.1:4186/web');
      await page.getByLabel('Email',{exact:true}).last().fill(email);
      await page.getByLabel('Senha',{exact:true}).last().fill(password);
      await page.getByRole('button',{name:'Entrar',exact:true}).click();
      await page.waitForURL('**/web/home**');
      await page.goto('http://127.0.0.1:4186/web/home?tab=2');
      const theme=page.getByText('Tema do aplicativo',{exact:true});
      const updates=page.getByText('Atualizações do aplicativo',{exact:true});
      await theme.waitFor();await updates.waitFor();
      const a=await theme.boundingBox(),b=await updates.boundingBox();assert(a&&b&&b.y>a.y);
      const byTestId=id=>page.locator(`[testid="${id}"],[data-testid="${id}"]`);
      const illustration=async id=>{
        const svg=byTestId(id).locator('svg');
        await svg.waitFor();
        const paths=await svg.locator('path').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('d')));
        assert.ok(paths.length>0);
        return paths.join('|');
      };
      await theme.click();
      const themeArt=await illustration('configuration-card-item-7-illustration');
      await page.getByText('Configurações das telas',{exact:true}).click();
      const screenArt=await illustration('configuration-card-item-6-illustration');
      assert.notEqual(themeArt,screenArt,'Tema and screen settings must have different artwork');
      await page.getByText('Notificações financeiras',{exact:true}).click();
      await byTestId('financial-reminder-settings').waitFor();
      const reminderArt=await illustration('financial-reminder-settings-illustration');
      assert.notEqual(reminderArt,themeArt);
      assert.ok((await byTestId('financial-reminder-settings').innerText()).includes('Android'));
      if(process.env.LUMUS_REV1_SCREENSHOTS) {
        await byTestId('financial-reminder-settings').scrollIntoViewIfNeeded();
        await page.screenshot({path:`${process.env.LUMUS_REV1_SCREENSHOTS}/reminders-${width}.png`});
      }
      const panel=page.locator('[testid="app-update-settings"],[data-testid="app-update-settings"]');
      assert.equal(await panel.isVisible(),false);
      await updates.click();await panel.waitFor();
      const updateArt=await illustration('app-update-settings-illustration');
      assert.notEqual(updateArt,themeArt);assert.notEqual(updateArt,reminderArt);
      const check=panel.getByRole('button',{name:'Verificar atualizações',exact:true});
      const cardBounds=await panel.boundingBox(), checkBounds=await check.boundingBox();
      assert.ok(cardBounds&&checkBounds&&Math.abs(cardBounds.width-checkBounds.width-32)<12,'button spans the card inner width');
      await check.click();
      await panel.getByText('Você está usando a versão mais recente.',{exact:true}).waitFor();
      assert.ok(requests>0);
      served={...release,revision:release.revision+1};
      await check.click();
      const modal=page.locator('[testid="app-update-modal"],[data-testid="app-update-modal"]');
      await modal.getByText('Atualização disponível',{exact:true}).waitFor();
      await modal.getByRole('button',{name:'Mais tarde',exact:true}).click();
      await modal.waitFor({state:'hidden'});
      await panel.getByRole('button',{name:'Ver atualização',exact:true}).click();
      await modal.waitFor();await modal.getByRole('button',{name:'Mais tarde',exact:true}).click();
      await modal.waitFor({state:'hidden'});
      if(process.env.LUMUS_REV1_SCREENSHOTS){
        await panel.scrollIntoViewIfNeeded();
        await page.screenshot({path:`${process.env.LUMUS_REV1_SCREENSHOTS}/updates-${width}.png`});
      }
      // A fresh provider on any guarded non-home route must open automatically.
      await page.goto('http://127.0.0.1:4186/web/screen-settings');
      await page.waitForURL('**/web/screen-settings**');
      await modal.getByText('Atualização disponível',{exact:true}).waitFor();
      assert.ok(page.url().includes('/screen-settings'));
      await modal.getByRole('button',{name:'Mais tarde',exact:true}).click();
      await modal.waitFor({state:'hidden'});
      assert.ok(page.url().includes('/screen-settings'),'dismiss does not navigate or reload');
      if(process.env.LUMUS_SETTINGS_SCREENSHOT&&width===1280)await page.screenshot({path:process.env.LUMUS_SETTINGS_SCREENSHOT});
      console.log('PASS: illustrated accordion cards, full width, manual check, global update on screen-settings '+width+'px');
      await context.close();
    }
  }catch(e){if(page)console.error((await page.locator('body').innerText()).slice(0,3500));throw e}
  finally{await browser.close();await terminate(db);await deleteApp(app);server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
