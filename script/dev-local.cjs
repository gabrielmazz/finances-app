const { execFileSync, spawn } = require('node:child_process');
const { createConnection } = require('node:net');
const os = require('node:os');
const path = require('node:path');

const environment = { ...process.env, EXPO_NO_DOTENV: '1', EXPO_PUBLIC_FIREBASE_MODE: 'emulator' };
const expoCli = path.resolve('node_modules/expo/bin/cli');
const tsxCli = path.resolve('node_modules/tsx/dist/cli.mjs');
const runningChildren = new Set();
let shutdownSignal;

function getLanHost() {
	const addresses = Object.values(os.networkInterfaces())
		.flatMap((network) => network ?? [])
		.filter(({ family, internal, address }) => (family === 'IPv4' || family === 4) && !internal && isPrivateHost(address))
		.map(({ address }) => address);
	let routeAddress;
	try {
		routeAddress = execFileSync('ip', ['-4', 'route', 'get', '1.1.1.1'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
			.match(/\bsrc\s+(\d+(?:\.\d+){3})\b/)?.[1];
	} catch {}
	const host = routeAddress && addresses.includes(routeAddress) ? routeAddress : addresses[0];
	if (!host) throw Error('No private LAN IPv4 found. Enable WSL mirrored networking as described in COMO-RODAR.md, then restart WSL.');
	return host;
}

function isPrivateHost(host) {
	return /^10\./.test(host) || /^192\.168\./.test(host);
}

function startNodeProcess(args, env = environment) {
	const child = spawn(process.execPath, args, { env, stdio: 'inherit' });
	const exit = new Promise((resolve) => {
		child.once('error', (error) => {
			console.error(error.message);
			child.spawnError = error;
			runningChildren.delete(child);
			resolve(1);
		});
		child.once('exit', (code) => {
			runningChildren.delete(child);
			resolve(code ?? 1);
		});
	});
	runningChildren.add(child);
	return { child, exit };
}

async function isReachable(host, port) {
	try {
		await fetch(`http://${host}:${port}/`, { method: 'HEAD', signal: AbortSignal.timeout(800) });
		return true;
	} catch {
		return false;
	}
}

async function emulatorsAreReady(host) {
	const [auth, firestore] = await Promise.all([isReachable(host, 9098), isReachable(host, 8089)]);
	return auth && firestore;
}

async function anyEmulatorIsReachable(host) {
	const [auth, firestore] = await Promise.all([isReachable(host, 9098), isReachable(host, 8089)]);
	return auth || firestore;
}

function isPortOpen(host, port) {
	return new Promise((resolve) => {
		const socket = createConnection({ host, port });
		let settled = false;
		const finish = (open) => {
			if (settled) return;
			settled = true;
			socket.destroy();
			resolve(open);
		};
		socket.once('connect', () => finish(true));
		socket.once('error', () => finish(false));
		socket.setTimeout(800, () => finish(false));
	});
}

async function waitForEmulators(host, emulatorProcess) {
	const deadline = Date.now() + 120_000;
	while (!shutdownSignal && Date.now() < deadline) {
		if (!isRunning(emulatorProcess.child)) throw Error('Firebase Emulator stopped before becoming ready.');
		if (await emulatorsAreReady(host)) return;
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	if (!shutdownSignal) throw Error('Timed out waiting for Auth and Firestore emulators.');
}

function isRunning(child) {
	return child.exitCode === null && child.signalCode === null && !child.spawnError;
}

async function stopProcess(processHandle) {
	if (!processHandle || !isRunning(processHandle.child)) return;
	processHandle.child.kill('SIGINT');
	let timeout;
	await Promise.race([
		processHandle.exit,
		new Promise((resolve) => {
			timeout = setTimeout(resolve, 5000);
		}),
	]);
	clearTimeout(timeout);
	if (isRunning(processHandle.child)) processHandle.child.kill('SIGTERM');
}

async function main() {
	const host = getLanHost();
	const expoPort = 8082;
	if (await isPortOpen(host, expoPort) || await isPortOpen('127.0.0.1', expoPort))
		throw Error(`Expo is already using port ${expoPort}. Stop its other terminal, then run npm run dev:local again.`);

	const emulatorsReadyOnLan = await emulatorsAreReady(host);
	const emulatorAlreadyRunning = await anyEmulatorIsReachable(host) || await anyEmulatorIsReachable('127.0.0.1');
	if (!emulatorsReadyOnLan && emulatorAlreadyRunning)
		throw Error('Firebase emulators are already running in loopback mode. Stop that terminal and run npm run dev:local again.');

	let emulatorProcess;
	try {
		if (!emulatorsReadyOnLan) {
			emulatorProcess = startNodeProcess([path.resolve('script/firebase-local.cjs'), 'start-device']);
			await waitForEmulators(host, emulatorProcess);
		}
		if (shutdownSignal) return 130;

		const seedEnvironment = { ...environment, FIRESTORE_EMULATOR_HOST: '127.0.0.1:8089' };
		const seedProcess = startNodeProcess([tsxCli, 'script/emulator-fixtures.ts'], seedEnvironment);
		const seedExitCode = await seedProcess.exit;
		if (seedExitCode !== 0) throw Error('Could not seed the local Firebase emulators.');
		if (shutdownSignal) return 130;

		const expoEnvironment = {
			...environment,
			EXPO_PUBLIC_FIREBASE_EMULATOR_HOST: host,
			REACT_NATIVE_PACKAGER_HOSTNAME: host,
		};
		console.log(`Expo Go uses ${host}; Web uses loopback on localhost. Scan the QR code or press w for Web.`);
		const expoProcess = startNodeProcess([expoCli, 'start', '--go', '--lan', '--port', String(expoPort)], expoEnvironment);
		process.exitCode = await expoProcess.exit;
	} finally {
		await stopProcess(emulatorProcess);
	}
}

for (const signal of ['SIGINT', 'SIGTERM']) {
	process.on(signal, () => {
		shutdownSignal = signal;
		for (const child of runningChildren) child.kill(signal);
	});
}

main()
	.then((exitCode) => {
		if (exitCode !== undefined) process.exitCode = exitCode;
	})
	.catch((error) => {
		console.error(error.message);
		for (const child of runningChildren) child.kill('SIGINT');
		process.exitCode = 1;
	});
