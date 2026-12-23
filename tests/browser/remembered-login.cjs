// Local emulator only: exercise the actual LoginScreen and sign-out flow.
const { chromium } = require('playwright');
const { initializeApp, deleteApp } = require('firebase/app');
const { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } = require('firebase/auth');
const { getFirestore, connectFirestoreEmulator, doc, setDoc, serverTimestamp, terminate } = require('firebase/firestore');
const { createWebServer } = require('../../script/serve_web.cjs');
const assert = require('node:assert/strict');
(async () => {
	const server = createWebServer(process.env.LUMUS_LOGIN_WEB_EXPORT || 'dist/rev4-login-local');
	await new Promise(resolve => server.listen(4183, '127.0.0.1', resolve));
	const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/chromium', args: ['--no-sandbox'] });
	const app = initializeApp({ apiKey: 'demo-api-key', projectId: 'demo-lumus-foundation' });
	const auth = getAuth(app);
	connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true });
	const db = getFirestore(app);
	connectFirestoreEmulator(db, '127.0.0.1', 8089);
	let page;
	try {
		const email = 'remember-login-' + Date.now() + '@lumus.test';
		const password = 'Lumus-local-2026!';
		const { user } = await createUserWithEmailAndPassword(auth, email, password);
		await setDoc(doc(db, 'users', user.uid), { name: 'Pessoa sintética', email, adminUser: false, createdAt: serverTimestamp() });
		for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
			const context = await browser.newContext({ viewport });
			await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
			page = await context.newPage();
			page.setDefaultTimeout(30000);
			const login = page.getByRole('button', { name: 'Entrar', exact: true });
			const emailField = page.getByLabel('Email', { exact: true }).last();
			const passwordField = page.getByLabel('Senha', { exact: true }).last();
			const remember = page.getByRole('checkbox', { name: 'Lembrar meu email' });
			const stored = () => page.evaluate(() => localStorage.getItem('@lumus/remembered-login-email'));
			await page.goto('http://127.0.0.1:4183/web');
			await login.waitFor();
			assert.equal(await emailField.inputValue(), '');
			await emailField.fill(email);
			await page.getByText('Lembrar meu email', { exact: true }).click();
			assert.equal(await remember.isChecked(), true);
			await passwordField.fill('wrong-password');
			await login.click();
			await page.getByText('Não foi possível entrar. Confira seu email e sua senha.', { exact: true }).waitFor();
			assert.equal(await stored(), null);
			await passwordField.fill(password);
			await login.click();
			await page.waitForURL('**/web/home**');
			assert.equal(await stored(), email);
			await page.goto('http://127.0.0.1:4183/web/profile');
			await page.getByLabel('Nome', { exact: true }).waitFor();
			const logout = page.getByRole('button', { name: 'Sair', exact: true });
			if (!(await logout.count())) await page.getByRole('button', { name: 'Config', exact: true }).click();
			await logout.first().click();
			await page.getByTestId('logout-confirmation').getByRole('button', { name: 'Sair', exact: true }).click();
			await page.waitForURL('**/web');
			await login.waitFor();
			await page.reload();
			await login.waitFor();
			assert.equal(await emailField.inputValue(), email);
			assert.equal(await passwordField.inputValue(), '');
			assert.equal(await remember.isChecked(), true);
			await page.getByText('Lembrar meu email', { exact: true }).click();
			assert.equal(await remember.isChecked(), false);
			assert.equal(await stored(), null);
			await page.reload();
			await login.waitFor();
			assert.equal(await emailField.inputValue(), '');
			assert.equal(await passwordField.inputValue(), '');
			console.log('PASS: remembered email verified with invalid/successful login, logout and reload at width ' + viewport.width);
			await context.close();
		}
	} catch (error) {
		if (page) console.error((await page.locator('body').innerText()).slice(0, 2500));
		throw error;
	} finally {
		await browser.close();
		await terminate(db);
		await deleteApp(app);
		server.close();
	}
})().catch(error => { console.error(error); process.exit(1); });
