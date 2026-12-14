// Local-only homologation, same Firebase project; never deploy or create accounts.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawn} = require('node:child_process');
const repo=path.resolve(__dirname,'..');
const directory=path.join(os.homedir(),'.config/lumus-homologation');
const output=path.join(os.homedir(),'.cache/lumus-homologation/web');
const configFile=path.join(directory,'firebase.json');
const safeErrorMessage=error=>String(error?.message||error||'unknown error')
	.replace(/Bearer\s+[^\s,;]+/gi,'Bearer [redacted]')
	.replace(/\bya29\.[A-Za-z0-9._~-]+/g,'[redacted OAuth token]')
	.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g,'[redacted API key]')
	.replace(/\beyJ[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+){1,2}\b/g,'[redacted token]')
	.slice(0,500);
(async()=>{
	const action=process.argv[2];
	if(action==='prepare'){
		const auth=require('firebase-tools/lib/auth'),api=require('firebase-tools/lib/apiv2');
		const account=auth.getGlobalDefaultAccount();
		if(!account)throw Error('Firebase CLI sem sessão. Execute `npx -y firebase-tools@15.35.0 login` e tente novamente.');
		auth.setActiveAccount({project:'finances-app-e8685'},account);
		const {inspection,sdk}=await require('./production-readiness.cjs').inspectProduction(await api.getAccessToken(),{includeCounts:false});
		const readiness=require('../firebase/production-readiness.json');
		if(inspection.publishedRules.sha256!==readiness.rulesSHA256)throw Error('As Rules publicadas divergem do recibo local; interrompido. Revise o processo de release, sem contornar esta verificação.');
		if(inspection.billingEnabled||!inspection.database.freeTier)throw Error('O projeto não está no estado Spark esperado; interrompido.');
		fs.mkdirSync(directory,{recursive:true,mode:0o700});
		if(fs.statSync(directory).mode&0o077)throw Error('Private local configuration directory required');
		fs.writeFileSync(configFile,JSON.stringify({apiKey:sdk.apiKey,projectId:sdk.projectId,appId:sdk.appId,rulesSHA256:readiness.rulesSHA256},null,2)+'\n',{mode:0o600});
		console.log('Local homologation configuration prepared; no administrative credentials or remote changes.');return;
	}
	if(!fs.existsSync(configFile))throw Error('Configuração local ausente. Execute `npm run homologation:prepare` e só depois inicie a homologação.');
	const config=JSON.parse(fs.readFileSync(configFile,'utf8'));
	const readiness=require('../firebase/production-readiness.json');
	if(config.projectId!=='finances-app-e8685'||config.appId!==readiness.appId||config.rulesSHA256!==readiness.rulesSHA256||!config.apiKey?.trim())throw Error('Homologation project/app/Rules mismatch');
	const env={...process.env,EXPO_NO_DOTENV:'1',EXPO_NO_CLIENT_ENV_VARS:'0',EXPO_PUBLIC_FIREBASE_MODE:'production',EXPO_PUBLIC_FIREBASE_API_KEY:config.apiKey,EXPO_PUBLIC_FIREBASE_EMULATOR_HOST:'',LUMUS_HOMOLOGATION:'1'};
	if(action==='serve-web'||action==='serve-web-lan'){
		const host=action==='serve-web-lan'?'0.0.0.0':'127.0.0.1';
		const mode=readiness.financialWritesEnabled?'movimentações habilitadas':'modo de consulta';
		require('./serve_web.cjs').createWebServer(output).listen(4174,host,()=>console.log(`Web oficial em http://${host}:4174/web (${mode})`));return;
	}
	const cli=path.join(repo,'node_modules/expo/bin/cli');
	const args=action==='export-web'?['export','--platform','web','--output-dir',output]:action==='native'?['start','--go','--lan','--port','8088']:action==='web'?['start','--web','--host','localhost','--port','8088']:action==='prebuild-android'?['prebuild','--platform','android','--no-install']:null;
	const android=path.join(repo,'android');
	if(action==='build-android'){
		const gradle=fs.readFileSync(path.join(android,'app/build.gradle'),'utf8');
		if(!/applicationId\s+['"]com\.gabrielmazz\.lumusfinances\.homologacao['"]/.test(gradle))throw Error('Android project belongs to a different environment');
	}else if(!args)throw Error('Unknown homologation command');
	const child=action==='build-android'
		?spawn(path.join(android,'gradlew'),[':app:assembleRelease','-PreactNativeArchitectures=arm64-v8a',...process.argv.slice(3)],{cwd:android,env,stdio:'inherit'})
		:spawn(process.execPath,[cli,...args],{cwd:repo,env,stdio:'inherit'});
	for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>child.kill(signal));
	child.on('error',()=>{console.error('Não foi possível iniciar o comando de homologação.');process.exitCode=1;});
	child.on('exit',code=>{process.exitCode=code??1;});
	})().catch(error=>{
		const code=typeof error?.code==='string'?` (${error.code})`:'';
		console.error(`Homologation ${process.argv[2]||'launch'} failed${code}: ${safeErrorMessage(error)}`);
		process.exitCode=1;
	});
