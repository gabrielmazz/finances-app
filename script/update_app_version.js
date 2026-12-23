#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const requested = process.argv[2];
const pattern = /^(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?)$/;
const read = name => JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
const write = (name,value) => fs.writeFileSync(path.join(root,name),JSON.stringify(value,null,2)+'\n');
const die = message => { console.error(message); process.exit(1); };
if (!requested || !pattern.test(requested)) die('Uso: npm run version:set -- 2.0.2-rev4 ou 2.0.3');
const app=read('app.json'),pkg=read('package.json'),lock=read('package-lock.json'),release=read('public/lumus-release.json');
if(lock.name!==pkg.name||lock.packages?.['']?.name!==pkg.name)die('package-lock.json não corresponde ao pacote do aplicativo.');
if(release.version!==app.expo.version || app.expo.version!==pkg.version || lock.version!==pkg.version || lock.packages[''].version!==pkg.version)
 die('Versões nativas inconsistentes; revise os arquivos antes de alterar.');
const rev=/^(.*)-rev(\d+)$/.exec(requested);
if(rev){
 const [,version,n]=rev,revision=Number(n);
 if(version!==app.expo.version||!Number.isSafeInteger(revision)||revision<=release.revision)die('Uma revisão OTA deve avançar a revisão da mesma versão nativa.');
 write('public/lumus-release.json',{version,revision});
 console.log('Revisão '+requested+' registrada. APK e runtime preservados.');
}else{
 if(requested===app.expo.version)die('A versão nativa já existe; use uma revisão -revN.');
 app.expo.version=requested;pkg.version=requested;lock.version=requested;lock.packages[''].version=requested;
 write('app.json',app);write('package.json',pkg);write('package-lock.json',lock);
 write('public/lumus-release.json',{version:requested,revision:0});
 console.log('Versão nativa '+requested+' registrada. Um novo binário compatível é necessário.');
}
