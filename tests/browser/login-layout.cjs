// Checks the real login screen layout without connecting to production authentication.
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
      const email = page.getByLabel('Email', { exact: true }).last();
      const password = page.getByLabel('Senha', { exact: true }).last();
      const login = page.getByRole('button', { name: 'Entrar', exact: true });
      await login.waitFor();
      assert.equal(await page.getByRole('checkbox', { name: /Lembrar meu email|Lembrar minha senha/ }).count(), 0);
      assert.equal(await email.getAttribute('autocomplete'), 'username');
      assert.equal(await password.getAttribute('autocomplete'), 'current-password');
      for (const control of [email, password, login]) {
        const bounds = await control.boundingBox();
        assert(bounds && bounds.x >= 0 && bounds.x + bounds.width <= width, 'Login controls fit at ' + width + 'px');
      }
      if (process.env.LUMUS_LOGIN_SCREENSHOT && width === 390) await page.screenshot({path:process.env.LUMUS_LOGIN_SCREENSHOT});
      console.log('PASS: login fields fit at ' + width + 'px with no app-level remember controls');
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
