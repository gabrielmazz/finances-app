import React,{act} from 'react';
import {createRoot} from 'test-renderer';
import {AppUpdateProvider,useAppUpdate} from '../contexts/AppUpdateContext';
import * as Updates from 'expo-updates';
import currentRelease from '../public/lumus-release.json';
import {releaseLabel} from '../domain/appRelease';
let mockPlatform='android';
let mockState: any;
const mockOpenURL=jest.fn();
let mockInternal=false;
const mockDownloadAPK=jest.fn(async(_apk:unknown,progress:(n:number)=>void)=>progress(1));
const mockInstallAPK=jest.fn(async(_apk:unknown)=>{});
jest.mock('../application/androidUpgrade',()=>({get canInstallApkInternally(){return mockInternal},downloadVerifiedApk:(...args:Parameters<typeof mockDownloadAPK>)=>mockDownloadAPK(...args),openVerifiedApk:(...args:Parameters<typeof mockInstallAPK>)=>mockInstallAPK(...args),discardDownloadedApk:jest.fn()}));
jest.mock('react-native',()=>({Platform:{get OS(){return mockPlatform}},Linking:{openURL:(...args:unknown[])=>mockOpenURL(...args)},AppState:{currentState:'active',addEventListener:jest.fn(()=>({remove:jest.fn()}))}}));
jest.mock('expo-updates',()=>({isEnabled:true,useUpdates:()=>mockState,UpdateInfoType:{NEW:'new',ROLLBACK:'rollback'},checkForUpdateAsync:jest.fn(),fetchUpdateAsync:jest.fn(),reloadAsync:jest.fn()}));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
let latest: ReturnType<typeof useAppUpdate>;
function Consumer(){latest=useAppUpdate();return null}
const nextRelease={...currentRelease,revision:currentRelease.revision+1};
const manifest={id:'next-revision',extra:{expoClient:{extra:{lumusRelease:nextRelease}}}};
const check=Updates.checkForUpdateAsync as jest.Mock,download=Updates.fetchUpdateAsync as jest.Mock,reload=Updates.reloadAsync as jest.Mock;
const tree=()=>React.createElement(AppUpdateProvider,null,React.createElement(Consumer));
beforeEach(()=>{
 (globalThis as any).__DEV__=false;mockPlatform='android';mockInternal=false;mockDownloadAPK.mockClear();mockInstallAPK.mockClear();
 global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>null}) as any;mockOpenURL.mockReset().mockResolvedValue(undefined);
 mockState={currentlyRunning:{isEmergencyLaunch:false},isStartupProcedureRunning:false,isUpdatePending:false,isUpdateAvailable:false,isChecking:false,isDownloading:false,isRestarting:false};
 check.mockReset().mockResolvedValue({isAvailable:true,isRollBackToEmbedded:false,manifest});
 download.mockReset().mockResolvedValue({isNew:true,isRollBackToEmbedded:false,manifest});
 reload.mockReset().mockResolvedValue(undefined);
});
test('checks on launch, downloads and reloads only after explicit actions',async()=>{
 const r=createRoot();await act(async()=>r.render(tree()));
 expect(latest.currentVersion).toBe(releaseLabel(currentRelease));
 expect(latest.phase).toBe('available');expect(latest.candidate?.release?.revision).toBe(nextRelease.revision);
 expect(download).not.toHaveBeenCalled();expect(reload).not.toHaveBeenCalled();
 await act(async()=>latest.download());expect(latest.phase).toBe('ready');expect(download).toHaveBeenCalledTimes(1);expect(reload).not.toHaveBeenCalled();
 await act(async()=>latest.apply());expect(reload).toHaveBeenCalledTimes(1);
 await act(async()=>r.unmount());
});
test('recognizes the pending update already downloaded by the installed APK without auto-reloading',async()=>{
 mockState.isUpdatePending=true;mockState.downloadedUpdate={type:'new',manifest,updateId:manifest.id};
 const r=createRoot();await act(async()=>r.render(tree()));
 expect(latest.phase).toBe('ready');expect(reload).not.toHaveBeenCalled();
 await act(async()=>latest.dismiss());expect(latest.dismissed).toBe(true);
 await act(async()=>latest.apply());expect(reload).toHaveBeenCalledTimes(1);expect(download).not.toHaveBeenCalled();
 await act(async()=>r.unmount());
});
test('leaves the existing bundle running after a failed download and offers retry',async()=>{
 download.mockRejectedValueOnce(Error('offline'));
 const r=createRoot();await act(async()=>r.render(tree()));
 await act(async()=>latest.download());expect(latest.error).toMatch(/baixar/);expect(latest.phase).toBe('available');expect(reload).not.toHaveBeenCalled();
 await act(async()=>latest.download());expect(latest.phase).toBe('ready');
 await act(async()=>r.unmount());
});
test('Web compares the same-origin revision and only reloads when applied',async()=>{
 mockPlatform='web';
 const fetchMock=jest.fn().mockResolvedValue({ok:true,json:async()=>nextRelease});
 const oldFetch=globalThis.fetch,oldWindow=(globalThis as any).window,refresh=jest.fn();
 globalThis.fetch=fetchMock;(globalThis as any).window={location:{reload:refresh}};
 try{
  const r=createRoot();await act(async()=>r.render(tree()));
  await act(async()=>latest.check());expect(latest.phase).toBe('available');expect(fetchMock.mock.calls[0][0]).toBe('/lumus-release.json');expect(refresh).not.toHaveBeenCalled();
  await act(async()=>latest.apply());expect(refresh).toHaveBeenCalledTimes(1);
  await act(async()=>r.unmount());
 }finally{globalThis.fetch=oldFetch;(globalThis as any).window=oldWindow;}
});
test('reports real native download progress and prevents dismiss/apply during a pending operation',async()=>{
 const r=createRoot();
 try{
  await act(async()=>r.render(tree()));
  await act(async()=>latest.dismiss());expect(latest.dismissed).toBe(true);
  await act(async()=>latest.present());expect(latest.dismissed).toBe(false);expect(latest.presentationRequested).toBe(true);
  let finish!: (result: unknown)=>void;
  download.mockImplementationOnce(()=>new Promise(resolve=>{finish=resolve;}));
  let running!: Promise<void>;
  await act(async()=>{running=latest.download();});
  expect(latest.phase).toBe('downloading');
  mockState={...mockState,isDownloading:true,downloadProgress:0.42};
  await act(async()=>r.render(tree()));
  expect(latest.progress).toBe(0.42);
  await act(async()=>{latest.dismiss();await latest.apply();});
  expect(latest.dismissed).toBe(false);expect(reload).not.toHaveBeenCalled();
  mockState={...mockState,isDownloading:false,downloadProgress:undefined};
  await act(async()=>{finish({isNew:true,isRollBackToEmbedded:false,manifest});await running; r.render(tree());});
  expect(latest.phase).toBe('ready');expect(reload).not.toHaveBeenCalled();
 }finally{await act(async()=>r.unmount());}
});

test('new signed APK opens the allowlisted GitHub download after explicit action, never triggers OTA reload',async()=>{
 const apk={version:'99.0.0',url:'https://github.com/gabrielmazz/finances-app/releases/download/v99.0.0/Lumus-Financas-99.0.0.apk',sha256:'a'.repeat(64),sizeBytes:100000};
 (global.fetch as jest.Mock).mockResolvedValue({ok:true,json:async()=>apk});
 const r=createRoot();await act(async()=>r.render(tree()));
 try{
   expect(latest.candidate?.android?.version).toBe(apk.version);
   expect(mockOpenURL).not.toHaveBeenCalled();
   await act(async()=>latest.download());
   expect(mockOpenURL).toHaveBeenCalledWith(apk.url);expect(download).not.toHaveBeenCalled();expect(reload).not.toHaveBeenCalled();
 }finally{await act(async()=>r.unmount());}
});

test('native installer downloads with real progress before separately opening Android installation',async()=>{
 mockInternal=true;
 const apk={version:'99.0.0',url:'https://github.com/gabrielmazz/finances-app/releases/download/v99.0.0/Lumus-Financas-99.0.0.apk',sha256:'b'.repeat(64),sizeBytes:100000};
 (global.fetch as jest.Mock).mockResolvedValue({ok:true,json:async()=>apk});
 const r=createRoot();await act(async()=>r.render(tree()));
 try {
  await act(async()=>latest.download());expect(latest.phase).toBe('ready');expect(latest.progress).toBe(1);
  expect(mockDownloadAPK).toHaveBeenCalledTimes(1);expect(mockInstallAPK).not.toHaveBeenCalled();
  await act(async()=>latest.apply());expect(mockInstallAPK).toHaveBeenCalledWith(apk);
  expect(mockOpenURL).not.toHaveBeenCalled();expect(reload).not.toHaveBeenCalled();
 } finally{await act(async()=>r.unmount());}
});
