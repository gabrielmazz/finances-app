const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { performance } = require('node:perf_hooks');
const { setTimeout: delay } = require('node:timers/promises');
const { matchesLabel, nodeBounds } = require('../../script/native-ui.cjs');

function android(serial, demo = false) {
	assert.match(serial, /^emulator-\d+$/, 'Use a dedicated Android Emulator');
	const appId = 'com.gabrielmazz.lumusfinances.' + (demo ? 'emulador' : 'homologacao');
	const adb = (...args) => execFileSync(process.env.LUMUS_ADB || 'adb', ['-s', serial, ...args], {
		encoding: 'utf8', timeout: 18_000, stdio: ['ignore', 'pipe', 'pipe'],
	});
	const shell = (...args) => adb('shell', ...args);
	assert.equal(shell('getprop', 'ro.kernel.qemu').trim(), '1');
	assert.match(shell('pm', 'path', appId), /^package:/);
	const dumpFile = '/sdcard/lumus-test-window.xml';
	function nodes() {
		shell('rm', '-f', dumpFile);
		const dump = shell('uiautomator', 'dump', '--compressed', dumpFile);
		if (!dump.includes(dumpFile)) return [];
		const xml = adb('exec-out', 'cat', dumpFile);
		return [...xml.matchAll(/<node\b[^>]*>/g)]
			.map(match => Object.fromEntries([...match[0].matchAll(/([\w-]+)="([^"]*)"/g)]
				.map(([, name, value]) => [name, value.replace(/&amp;/g, '&').replace(/&quot;/g, '"')])));
	}
	const launch = path => path
		? shell('am', 'start', '-W', '-a', 'android.intent.action.VIEW', '-d', `financesapp:///${path}`, '-p', appId)
		: shell('am', 'start', '-W', '-n', appId + '/.MainActivity');
	const stop = () => shell('am', 'force-stop', appId);
	const input = (...args) => shell('input', ...args);
	function matching(label, predicate) {
		const matches = nodes().filter(node => node.package === appId && matchesLabel(node, label) && predicate(node));
		return matches.find(node => node.clickable === 'true') || matches[0];
	}
	async function waitFor(label, predicate = () => true, timeout = 25_000) {
		const end = performance.now() + timeout;
		do {
			const item = matching(label, predicate);
			if (item) return item;
			await delay(300);
		} while (performance.now() < end);
		throw Error('Android control was not visible: ' + label);
	}
	async function scrollTo(label, predicate = () => true) {
		const [[, width, height]] = [...shell('wm', 'size').matchAll(/(\d+)x(\d+)/g)].slice(-1);
		const middle = String(Math.round(Number(width) / 2));
		for (let attempt = 0; attempt < 8; attempt++) {
			const item = matching(label, predicate);
			if (item) return item;
			input('swipe', middle, String(Math.round(Number(height) * 0.80)), middle, String(Math.round(Number(height) * 0.35)), '360');
			await delay(250);
		}
		throw Error('Android control could not be reached by scrolling: ' + label);
	}
	function tapNode(node) {
		const [x1, y1, x2, y2] = nodeBounds(node);
		input('tap', String(Math.floor((x1 + x2) / 2)), String(Math.floor((y1 + y2) / 2)));
	}
	async function tap(label, timeout) {
		tapNode(await waitFor(label, undefined, timeout));
	}
	async function type(label, text, keepKeyboard = false) {
		assert.match(text, /^[A-Za-z0-9@._ -]+$/);
		tapNode(await scrollTo(label, node => node.class === 'android.widget.EditText'));
		input('text', text.replace(/ /g, '%s'));
		if (!keepKeyboard) input('keyevent', 'KEYCODE_BACK');
	}
	return { adb, shell, appId, launch, stop, nodes, input, tap, tapNode, type, waitFor, scrollTo };
}

async function smoke(device) {
	for (const path of [undefined, 'mobile/profile']) {
		device.stop();
		const start = performance.now();
		const launch = device.launch(path);
		const nativeStatus = launch.match(/Status: (ok|timeout)/)?.[1];
		assert(nativeStatus, 'Android did not start the activity');
		await device.waitFor('Entrar');
		const nativeStart = launch.match(/TotalTime: (\d+)/)?.[1];
		console.log(JSON.stringify({ action: path ? 'anonymous-private-link' : 'cold-start', nativeStatus, loginVisibleMs: Math.round(performance.now() - start), nativeStartMs: nativeStart ? Number(nativeStart) : null }));
	}
}

async function checkDemoRoutes(device) {
	const routes = [
		['home?tab=2', 'Menu de Configurações'],
		['screen-settings', 'Configurações das telas'],
		['add-register-bank', 'Adição de um novo banco'],
		['add-register-tag', 'Nova categoria'],
		['add-register-gain', 'Registro de Ganho'],
		['bank-movements', 'Movimentações bancárias'],
		['category-analysis', 'Análise por Categoria'],
		['add-user-relation', 'Vincular usuário'],
		['add-rescue', 'Saque em dinheiro'],
		['mandatory-expenses', 'Gastos obrigatórios'],
		['mandatory-gains', 'Ganhos obrigatórios'],
		['add-mandatory-expenses', 'Registrar gasto obrigatório'],
		['add-mandatory-gains', 'Registrar ganho obrigatório'],
	];
	for (const [path, label] of routes) {
		try {
			device.stop();
			assert.match(device.launch('mobile/' + path), /Status: (ok|timeout)/);
			await device.waitFor(label);
			console.log(JSON.stringify({ path, passed: true }));
		} catch (error) {
			process.exitCode = 1;
			console.log(JSON.stringify({ path, passed: false, error: error.message }));
		}
	}
}

if (require.main === module) {
	(async () => {
		const [serial, mode] = process.argv.slice(2);
		assert(['official', 'demo', 'demo-routes'].includes(mode), 'Use official, demo or demo-routes');
		const device = android(serial, mode !== 'official');
		await (mode === 'demo-routes' ? checkDemoRoutes(device) : smoke(device));
	})().catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { android, smoke };
