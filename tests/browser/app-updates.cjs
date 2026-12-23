// Local Web UI smoke test. Only the same-origin release manifest is simulated.
const {chromium}=require('playwright');
const {createWebServer}=require('../../script/serve_web.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const currentRelease=require('../../public/lumus-release.json');
const nextRelease={...currentRelease,revision:currentRelease.revision+1};
const label=r=>r.revision?`${r.version}-rev${r.revision}`:r.version;
(async()=>{
 const server=createWebServer(process.env.LUMUS_WEB_EXPORT || path.resolve('dist/mvp-'+currentRelease.version+'/web'));
 await new Promise(resolve=>server.listen(4173,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 let page;
 try{
  const width=Number(process.env.LUMUS_UPDATE_VIEWPORT_WIDTH||1280),height=Number(process.env.LUMUS_UPDATE_VIEWPORT_HEIGHT||960);
  const context=await browser.newContext({viewport:{width,height},colorScheme:process.env.LUMUS_UPDATE_COLOR_SCHEME||'light'});
  if(process.env.LUMUS_UPDATE_COLOR_SCHEME)await context.addInitScript(mode=>localStorage.setItem('@finances/theme-mode',mode),process.env.LUMUS_UPDATE_COLOR_SCHEME);
  let manifestRequests=0,documents=0,newRelease=true,holdApply=false,releaseApply;
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.hostname!=='127.0.0.1')return route.abort();
   if(u.pathname==='/lumus-release.json'){
    manifestRequests++;
    if(holdApply) await new Promise(resolve=>{ releaseApply=resolve; });
    return route.fulfill({json:newRelease?nextRelease:currentRelease});
   }
   if (route.request().isNavigationRequest() && u.pathname==='/web')documents++;
   return route.continue();
  });
  page=await context.newPage();page.setDefaultTimeout(25000);page.on('pageerror',e=>console.error('page error',e.message));
  await page.goto('http://127.0.0.1:4173/web');
  const modal=page.locator('[data-testid="app-update-modal"], [testid="app-update-modal"]');
  await modal.getByText('Atualização disponível',{exact:true}).waitFor();
  assert.ok((await modal.innerText()).includes(label(currentRelease)));
  assert.ok((await modal.innerText()).includes(label(nextRelease)));
  if(process.env.LUMUS_UPDATE_SCREENSHOT){await page.waitForTimeout(350);await page.screenshot({path:process.env.LUMUS_UPDATE_SCREENSHOT});}
  assert.ok(manifestRequests>=1);assert.equal(documents,1);
  const box=await modal.boundingBox();
  assert.ok(box&&Math.abs(box.x+box.width/2-width/2)<20&&Math.abs(box.y+box.height/2-height/2)<30,'modal must be centered');
  await modal.getByRole('button',{name:'Mais tarde',exact:true}).click();
  await modal.waitFor({state:'hidden'});assert.equal(documents,1);
  await page.reload();await modal.getByRole('button',{name:'Aplicar atualização',exact:true}).waitFor();
  newRelease=false;holdApply=true;
  // The release may be withdrawn between discovery and Apply; in that case stay put.
  const beforeWithdrawal=documents;
  await modal.getByRole('button',{name:'Aplicar atualização',exact:true}).click();
  await modal.getByText('Verificando a nova versão',{exact:true}).waitFor();
  assert.equal(await modal.getByRole('button',{name:'Mais tarde',exact:true}).isDisabled(),true);
  for(let i=0;i<100&&!releaseApply;i++)await new Promise(r=>setTimeout(r,30));assert.ok(releaseApply,'expected manifest verification request');
  holdApply=false;releaseApply();await modal.waitFor({state:'hidden'});
  assert.equal(documents,beforeWithdrawal);
  // Reloading the page ourselves simulates a fresh check with the release available.
  newRelease=true;await page.reload();
  await modal.getByRole('button',{name:'Aplicar atualização',exact:true}).waitFor();
  const before=documents;
  await Promise.all([page.waitForEvent('load'),modal.getByRole('button',{name:'Aplicar atualização',exact:true}).click()]);
  assert.ok(documents>before);
  console.log('PASS: Centered update modal shows '+label(currentRelease)+' -> '+label(nextRelease)+'; reload occurs only on user apply and withdrawn release is not applied.');
 }catch(e){if(page){console.error((await page.locator('body').innerText()).slice(0,2500));if(process.env.LUMUS_UPDATE_SCREENSHOT)await page.screenshot({path:process.env.LUMUS_UPDATE_SCREENSHOT});}throw e;}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
