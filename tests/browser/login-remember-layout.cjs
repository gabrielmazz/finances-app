// Checks the real login screen without connecting to production authentication.
const { chromium } = require('playwright');
const { createWebServer } = require('../../script/serve_web.cjs');
const assert = require('node:assert/strict');
const release = require('../../public/lumus-release.json');

(async () => {
  const server = createWebServer(process.env.LUMUS_LOGIN_WEB_EXPORT || 'dist/mvp-' + release.version + '/web');
  await new Promise(resolve => server.listen(4185, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
  try {
    for (const width of [320, 390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto('http://127.0.0.1:4185/web');
      const email = page.getByRole('checkbox', { name: 'Lembrar meu email' });
      const password = page.getByRole('checkbox', { name: 'Lembrar minha senha' });
      await email.waitFor(); await password.waitFor();
      const a = await email.boundingBox(), b = await password.boundingBox();
      assert(a && b && b.x > a.x && Math.abs((a.y+a.height/2)-(b.y+b.height/2)) < 10);
      assert(a.x >= 0 && b.x+b.width <= width, 'Both options fit in viewport');
      assert.equal(await page.getByText(/O gerenciador (do navegador|de senhas do aparelho) pode salvar/).count(), 0);
      await page.getByText('Lembrar minha senha', { exact: true }).click();
      assert.equal(await password.isChecked(), true);
      assert.equal(await email.isChecked(), false);
      await page.getByText('Lembrar meu email', { exact: true }).click();
      assert.equal(await email.isChecked(), true);
      await page.getByText('Lembrar minha senha', { exact: true }).click();
      assert.equal(await password.isChecked(), false);
      assert.equal(await email.isChecked(), true);
      if (process.env.LUMUS_LOGIN_SCREENSHOT && width === 390) await page.screenshot({path:process.env.LUMUS_LOGIN_SCREENSHOT});
      console.log('PASS: side-by-side login options at ' + width + 'px');
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
