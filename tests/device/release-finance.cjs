require('../../script/integration-network.cjs');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { initializeApp, deleteApp } = require('firebase/app');
const { connectAuthEmulator, createUserWithEmailAndPassword, getAuth } = require('firebase/auth');
const { connectFirestoreEmulator, doc, getFirestore, serverTimestamp, setDoc, terminate } = require('firebase/firestore');
const { chromium } = require('playwright');
const { createBank, readBank } = require('../../firebase/banks.ts');
const { createCategory } = require('../../firebase/categories.ts');
const { nodeBounds } = require('../../script/native-ui.cjs');
const { android } = require('./release.cjs');

const project = 'demo-lumus-foundation';
const bankA = 'nativeOpsBankA000001';
const bankB = 'nativeOpsBankB000001';
const password = 'SyntheticLumus2026';
const email = `android-release-${Date.now()}@lumus.test`;
const accountNames = ['Conta Android A', 'Conta Android B'];
const brl = cents => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);

async function provision() {
	const app = initializeApp({ apiKey: 'demo-api-key', projectId: project });
	const auth = getAuth(app), db = getFirestore(app);
	connectAuthEmulator(auth, 'http://127.0.0.1:9098', { disableWarnings: true });
	connectFirestoreEmulator(db, '127.0.0.1', 8089);
	const { user: { uid } } = await createUserWithEmailAndPassword(auth, email, password);
	await setDoc(doc(db, 'users', uid), { name: 'Pessoa Android', email, createdAt: serverTimestamp(), adminUser: false });
	const scope = { kind: 'personal', id: uid, uid }, client = { db, auth };
	const bank = { institutionKey: 'outro-banco', institutionName: 'Banco', accountType: 'checking', colorHex: null, openingDate: '2025-01-01', reason: '' };
	await createBank(client, scope, bankA, { ...bank, name: accountNames[0], initialBalanceCents: 100000 });
	await createBank(client, scope, bankB, { ...bank, name: accountNames[1], initialBalanceCents: 50000 });
	await createCategory(client, scope, 'nativeOpsCost0000001', { name: 'Mercado Android', usageType: 'expense', isMandatoryExpense: false,
		isMandatoryGain: false, showInBothLists: true, iconFamily: null, iconName: null, iconStyle: null });
	return { app, db, balance: async id => (await readBank(client, scope, { id, source: 'new' })).balanceInCents };
}

async function main() {
	const device = android(process.argv[2], true);
	const fixture = await provision();
	const go = path => {
		device.stop();
		assert.match(device.launch(path), /Status: ok/);
	};
	const visible = (...args) => device.waitFor(...args);
	const action = label => device.scrollTo(label, node => node.clickable === 'true').then(device.tapNode);
	const attach = async (label, option) => { await action(label); await device.tap(option); };
	const confirmed = async (id, cents) => {
		const end = Date.now() + 12_000;
		while (await fixture.balance(id) !== cents) {
			assert(Date.now() < end, 'Expected balance did not reach ' + cents + ' cents');
			await delay(450);
		}
	};
	const report = action => console.log(JSON.stringify({ action, passed: true }));
	try {
		go();
		await visible('Entrar');
		await device.type('Email', email);
		await device.type('Senha', 'Invalid2026');
		await action('Entrar');
		await visible('Não foi possível entrar. Confira seu email e sua senha.');
		report('invalid-credentials');
		go();
		await visible('Entrar');
		await device.type('Email', email);
		await device.type('Senha', password);
		await action('Entrar');
		await visible('Abrir ' + accountNames[0]);
		await visible(brl(100000));
		assert.equal(await fixture.balance(bankA), 100000);
		report('android-login-and-initial-ledger');
		go('mobile/profile');
		await visible('Pessoa Android', node => node.class === 'android.widget.EditText');
		report('session-restored-after-force-stop-and-private-link');

		go('mobile/add-register-expenses');
		await visible('Registro de Despesa');
		await device.type('Digite o nome da despesa', 'Compra Android');
		await visible('Digite o valor da despesa', node => node.enabled === 'true');
		await device.type('Digite o valor da despesa', '1123');
		await attach('Selecionar banco da despesa', accountNames[0]);
		await attach('Escolher categoria de despesa', 'Mercado Android');
		await action('Registrar despesa');
		await confirmed(bankA, 98877);
		report('android-expense-11.23-updates-account-by-exact-cents');

		go('mobile/transfer-screen');
		await visible('Transferência entre bancos');
		await attach('Selecionar banco de origem da transferência', accountNames[0]);
		await attach('Selecionar banco de destino da transferência', accountNames[1]);
		await device.type('R$ 0,00', '2500');
		await action('Confirmar transferência');
		await confirmed(bankA, 96377);
		await confirmed(bankB, 52500);
		report('android-transfer-updates-both-accounts');

		go('mobile/home');
		const firstCard = await visible('Abrir ' + accountNames[0]);
		await visible(brl(96377));
		const [left, top, right, bottom] = nodeBounds(firstCard);
		const y = String(Math.round((top + bottom) / 2));
		const x = fraction => String(Math.round(left + (right - left) * fraction));
		device.input('swipe', x(0.85), y, x(0.15), y, '380');
		await visible('Abrir ' + accountNames[1]);
		await visible(brl(52500));
		report('android-home-shows-both-confirmed-balances');
		const browser = await chromium.launch({ args: ['--no-sandbox'] });
		try {
			const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
			await page.route('**/*', route => {
				const url = new URL(route.request().url());
				return !url.protocol.startsWith('http') || url.hostname === '127.0.0.1' ? route.continue() : route.abort();
			});
			await page.goto('http://127.0.0.1:4173/web');
			await page.getByLabel('Email', { exact: true }).fill(email);
			await page.getByLabel('Senha', { exact: true }).fill(password);
			await page.getByRole('button', { name: 'Entrar', exact: true }).click();
			await page.waitForURL('**/web/home**');
			await page.getByText(brl(96377), { exact: true }).first().waitFor();
			await page.getByText(brl(52500), { exact: true }).first().waitFor({ state: 'attached' });
			report('android-to-web-same-account-and-cent-balances');
		} finally { await browser.close(); }
	} finally {
		await terminate(fixture.db);
		await deleteApp(fixture.app);
	}
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
