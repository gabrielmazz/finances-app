import React,{act} from 'react';
import {createRoot} from 'test-renderer';
import {AppUpdateProvider,useAppUpdate} from '../contexts/AppUpdateContext';
import * as Updates from 'expo-updates';
import currentRelease from '../public/lumus-release.json';
import {releaseLabel} from '../domain/appRelease';
let mockPlatform='android';
let mockState: any;
jest.mock('react-native',()=>({Platform:{get OS(){return mockPlatform}},AppState:{currentState:'active',addEventListener:jest.fn(()=>({remove:jest.fn()}))}}));
jest.mock('expo-updates',()=>({isEnabled:true,useUpdates:()=>mockState,UpdateInfoType:{NEW:'new',ROLLBACK:'rollback'},checkForUpdateAsync:jest.fn(),fetchUpdateAsync:jest.fn(),reloadAsync:jest.fn()}));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT=true;
let latest: ReturnType<typeof useAppUpdate>;
function Consumer(){latest=useAppUpdate();return null}
const nextRelease={...currentRelease,revision:currentRelease.revision+1};
const manifest={id:'next-revision',extra:{expoClient:{extra:{lumusRelease:nextRelease}}}};
const check=Updates.checkForUpdateAsync as jest.Mock,download=Updates.fetchUpdateAsync as jest.Mock,reload=Updates.reloadAsync as jest.Mock;
const tree=()=>React.createElement(AppUpdateProvider,null,React.createElement(Consumer));
beforeEach(()=>{
 (globalThis as any).__DEV__=false;mockPlatform='android';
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
