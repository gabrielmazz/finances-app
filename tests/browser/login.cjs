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
		const email = 'login-' + Date.now() + '@lumus.test';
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
			const containsRawPassword = value => page.evaluate(value => Object.values(localStorage).some(entry => entry.includes(value)) || Object.values(sessionStorage).some(entry => entry.includes(value)), value);
			const legacyPreferencesExist = () => page.evaluate(() => ['@lumus/remembered-login-email', '@lumus/password-manager-enabled'].some(key => localStorage.getItem(key) !== null));
			await page.addInitScript(() => {
				localStorage.setItem('@lumus/remembered-login-email', 'old@lumus.test');
				localStorage.setItem('@lumus/password-manager-enabled', 'enabled');
			});
			await page.goto('http://127.0.0.1:4183/web');
			await login.waitFor();
			await page.waitForFunction(() => ['@lumus/remembered-login-email', '@lumus/password-manager-enabled'].every(key => localStorage.getItem(key) === null));
			assert.equal(await emailField.inputValue(), '');
			assert.equal(await page.getByRole('checkbox', { name: /Lembrar meu email|Lembrar minha senha/ }).count(), 0);
			assert.equal(await emailField.getAttribute('autocomplete'), 'username');
			assert.equal(await passwordField.getAttribute('autocomplete'), 'current-password');
			assert.equal(await page.locator('#auth-email').evaluate(field => field.form.getAttribute('autocomplete')), 'on');
			assert.equal(await legacyPreferencesExist(), false);
			await emailField.fill(email);
			await passwordField.fill('wrong-password');
			await login.click();
			await page.getByText('Não foi possível entrar. Confira seu email e sua senha.', { exact: true }).waitFor();
			assert.equal(await containsRawPassword('wrong-password'), false);
			// Simulate a manager populating the native password field without a React change event.
			await passwordField.evaluate((field, value) => {
				field.value = value;
				field.form.requestSubmit();
			}, password);
			await page.waitForURL('**/web/home**');
			assert.equal(await containsRawPassword(password), false);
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
			await page.waitForFunction(() => ['@lumus/remembered-login-email', '@lumus/password-manager-enabled'].every(key => localStorage.getItem(key) === null));
			assert.equal(await emailField.inputValue(), '');
			assert.equal(await passwordField.inputValue(), '');
			assert.equal(await page.getByRole('checkbox', { name: /Lembrar meu email|Lembrar minha senha/ }).count(), 0);
			assert.equal(await passwordField.getAttribute('autocomplete'), 'current-password');
			assert.equal(await legacyPreferencesExist(), false);
			assert.equal(await containsRawPassword(password), false);
			console.log('PASS: no app-level remember controls; legacy preference cleanup, credential manager hints, login, logout, reload at width ' + viewport.width);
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
