// Local Web UI smoke test. Only the same-origin release manifest is simulated.
const {chromium}=require('playwright');
const {createWebServer}=require('../../script/serve_web.cjs');
const assert=require('node:assert/strict');
(async()=>{
 const server=createWebServer('dist/rev3-local');
 await new Promise(resolve=>server.listen(4173,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 let page;
 try{
  const context=await browser.newContext({viewport:{width:1280,height:960}});
  let manifestRequests=0,documents=0,newRelease=true;
  await context.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.hostname!=='127.0.0.1')return route.abort();
   if(u.pathname==='/lumus-release.json'){
    manifestRequests++;
    return route.fulfill({json:{version:'2.0.2',revision:newRelease?4:3}});
   }
   if (route.request().isNavigationRequest() && u.pathname==='/web')documents++;
   return route.continue();
  });
  page=await context.newPage();page.setDefaultTimeout(25000);page.on('pageerror',e=>console.error('page error',e.message));
  await page.goto('http://127.0.0.1:4173/web');
  const banner=page.locator('[data-testid="app-update-banner"], [testid="app-update-banner"]');
  await banner.getByText('Atualização disponível',{exact:true}).waitFor();
  assert.ok((await banner.innerText()).includes('2.0.2-rev3'));
  assert.ok((await banner.innerText()).includes('2.0.2-rev4'));
  if(process.env.LUMUS_UPDATE_SCREENSHOT)await page.screenshot({path:process.env.LUMUS_UPDATE_SCREENSHOT});
  assert.ok(manifestRequests>=1);assert.equal(documents,1);
  newRelease=false;
  // The release may be withdrawn between discovery and Apply; in that case stay put.
  await banner.getByRole('button',{name:'Aplicar atualização',exact:true}).click();
  await banner.waitFor({state:'detached'});
  assert.equal(documents,1);
  // Reloading the page ourselves simulates a fresh check with the release available.
  newRelease=true;await page.reload();
  await banner.getByRole('button',{name:'Aplicar atualização',exact:true}).waitFor();
  const before=documents;
  await Promise.all([page.waitForEvent('load'),banner.getByRole('button',{name:'Aplicar atualização',exact:true}).click()]);
  assert.ok(documents>before);
  console.log('PASS: Web shows revision 3 -> 4; reload occurs only on user apply and withdrawn release is not applied.');
 }catch(e){if(page){console.error((await page.locator('body').innerText()).slice(0,2500));if(process.env.LUMUS_UPDATE_SCREENSHOT)await page.screenshot({path:process.env.LUMUS_UPDATE_SCREENSHOT});}throw e;}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
