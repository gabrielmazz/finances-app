import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
describe('version:set',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'lumus-version-test-')),script=path.join(root,'script','update_app_version.js');
 const read=(p:string)=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
 const write=(p:string,data:unknown)=>fs.writeFileSync(path.join(root,p),JSON.stringify(data));
 const run=(version:string)=>spawnSync(process.execPath,[script,version],{encoding:'utf8'});
 beforeAll(()=>{
  fs.mkdirSync(path.dirname(script),{recursive:true});fs.mkdirSync(path.join(root,'public'));
  fs.copyFileSync(path.join(process.cwd(),'script','update_app_version.js'),script);
 });
 beforeEach(()=>{
  write('app.json',{expo:{version:'2.0.2'}});write('package.json',{name:'finances-app',version:'2.0.2'});
  write('package-lock.json',{name:'finances-app',version:'2.0.2',packages:{'':{name:'finances-app',version:'2.0.2'}}});
  write('public/lumus-release.json',{version:'2.0.2',revision:3});
 });
 afterAll(()=>fs.rmSync(root,{recursive:true,force:true}));
 it('advances OTA revisions without changing app, package or runtime',()=>{
  expect(run('2.0.2-rev4').status).toBe(0);
  expect(read('app.json').expo.version).toBe('2.0.2');expect(read('package.json').version).toBe('2.0.2');
  expect(read('package-lock.json').version).toBe('2.0.2');
  expect(read('public/lumus-release.json')).toEqual({version:'2.0.2',revision:4});
 });
 it('rejects a stale revision or another base runtime',()=>{
  expect(run('2.0.2-rev2').status).toBe(1);expect(run('2.0.3-rev4').status).toBe(1);
  expect(read('public/lumus-release.json').revision).toBe(3);
 });
 it('updates native versions together and starts revision zero for a new APK',()=>{
  expect(run('2.0.3').status).toBe(0);
  expect(read('app.json').expo.version).toBe('2.0.3');expect(read('package.json').version).toBe('2.0.3');
  expect(read('package-lock.json').packages[''].version).toBe('2.0.3');
  expect(read('public/lumus-release.json')).toEqual({version:'2.0.3',revision:0});
 });
});
