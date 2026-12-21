const fs = require('node:fs');
const path = require('node:path');

const hostingConfigPath = path.resolve('firebase.web.production.json');
const hostingConfig = JSON.parse(fs.readFileSync(hostingConfigPath, 'utf8'));
const configuredOutputDirectory = path.resolve(hostingConfig.hosting?.public ?? '');
const outputDirectory = path.resolve(process.argv[2] ?? configuredOutputDirectory);
const webBundleDirectory = path.join(outputDirectory, '_expo/static/js/web');

function collectFiles(directory) {
	if (!fs.existsSync(directory)) return [];
	return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
		const entryPath = path.join(directory, entry.name);
		return entry.isDirectory() ? collectFiles(entryPath) : [entryPath];
	});
}

const requiredFamilies = [
	'/Ionicons.',
	'/MaterialCommunityIcons.',
	'/FontAwesome6_Brands.',
	'/FontAwesome6_Regular.',
	'/FontAwesome6_Solid.',
];

function assertExportedFontsExist() {
	const bundleFiles = collectFiles(webBundleDirectory).filter(file => file.endsWith('.js'));
	if (bundleFiles.length === 0) throw new Error('A exportação Web não contém bundles JavaScript.');

	const fontPaths = new Set();
	for (const bundleFile of bundleFiles) {
		const bundle = fs.readFileSync(bundleFile, 'utf8');
		for (const match of bundle.matchAll(/\/assets\/[^"'`\\\s]+\.ttf/g)) {
			fontPaths.add(match[0]);
		}
	}
	if (fontPaths.size === 0) throw new Error('Nenhuma fonte TTF foi encontrada nos bundles Web.');

	const missingPaths = [...fontPaths].filter(fontPath => {
		const filePath = path.resolve(outputDirectory, `.${fontPath}`);
		return !filePath.startsWith(`${outputDirectory}${path.sep}`) || !fs.existsSync(filePath);
	});
	if (missingPaths.length > 0) {
		throw new Error(`Fontes ausentes na exportação: ${missingPaths.join(', ')}`);
	}

	const missingFamilies = requiredFamilies.filter(family => ![...fontPaths].some(fontPath => fontPath.includes(family)));
	if (missingFamilies.length > 0) {
		throw new Error(`A exportação não contém fontes necessárias: ${missingFamilies.join(', ')}`);
	}

	return fontPaths;
}

function assertHostingConfigIncludesExpoAssets() {
	const hosting = hostingConfig.hosting;
	if (!hosting?.public || configuredOutputDirectory !== outputDirectory) {
		throw new Error('A pasta exportada deve coincidir com o diretório public da configuração de Hosting.');
	}
	if (!Array.isArray(hosting.ignore) || hosting.ignore.some(pattern => pattern.includes('node_modules'))) {
		throw new Error('A configuração de Hosting está ignorando assets Expo dentro de node_modules.');
	}
	if (!hosting.rewrites?.some(rule => rule.source === '**' && rule.destination === '/index.html')) {
		throw new Error('A configuração de Hosting precisa encaminhar as rotas Web para index.html.');
	}
}

function main() {
	const fontPaths = assertExportedFontsExist();
	assertHostingConfigIncludesExpoAssets();
	console.log(`Fontes Web verificadas: ${fontPaths.size} arquivos presentes e incluídos pela configuração do Firebase Hosting.`);
}

try {
	main();
} catch (error) {
	console.error(error.message);
	process.exitCode = 1;
}
