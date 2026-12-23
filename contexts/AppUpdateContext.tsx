import React from 'react';
import { AppState, Linking, Platform } from 'react-native';
import * as Updates from 'expo-updates';
import { CURRENT_APP_RELEASE, APP_RELEASE_LABEL } from '@/utils/appRelease';
import { isNewerRelease, parseAppRelease, releaseFromManifest, releaseLabel, type AppRelease } from '@/domain/appRelease';

import { canInstallApkInternally, discardDownloadedApk, downloadVerifiedApk, openVerifiedApk } from '@/application/androidUpgrade';
import { ANDROID_RELEASE_MANIFEST, parseAndroidRelease, type AndroidRelease } from '@/domain/androidRelease';

type Candidate = { key: string; release: AppRelease | null; rollback?: boolean; android?: AndroidRelease };
type Phase = 'idle' | 'checking' | 'available' | 'downloading' | 'ready' | 'applying' | 'current' | 'error';
type UpdateContextValue = {
  currentVersion: string; candidate: Candidate | null; phase: Phase; supported: boolean; internalInstaller: boolean;
  progress?: number; error: string | null; dismissed: boolean; presentationRequested: boolean;
  check: () => Promise<void>; download: () => Promise<void>; apply: () => Promise<void>; dismiss: () => void; present: () => void;
};
const Context = React.createContext<UpdateContextValue | null>(null);
const CHECK_INTERVAL = 15 * 60 * 1000;

function nativeCandidate(manifest: unknown, rollback = false): Candidate {
  const release = releaseFromManifest(manifest);
  const id = manifest && typeof manifest === 'object' && 'id' in manifest ? String(manifest.id) : '';
  return { key: rollback ? 'rollback' : id || (release ? releaseLabel(release) : 'native-update'), release, ...(rollback ? { rollback } : {}) };
}
function sdkCandidate(info: Updates.UpdateInfo | undefined): Candidate | null {
  if (!info) return null;
  return nativeCandidate(info.manifest, info.type === Updates.UpdateInfoType.ROLLBACK);
}
async function webRelease(): Promise<AppRelease> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch('/lumus-release.json', { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw Error('update/web-response');
    const release = parseAppRelease(await response.json());
    if (!release) throw Error('update/invalid-release');
    return release;
  } finally { clearTimeout(timeout); }
}

async function androidRelease(): Promise<Candidate | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(ANDROID_RELEASE_MANIFEST, {cache: 'no-store', signal: controller.signal});
    if (!response.ok) return null;
    const android = parseAndroidRelease(await response.json(), CURRENT_APP_RELEASE);
    return android ? {key: 'apk:' + android.version, release: {version: android.version, revision: 0}, android} : null;
  } catch { return null; }
  finally { clearTimeout(timeout); }
}

export function AppUpdateProvider({children}: React.PropsWithChildren) {
  const web = Platform.OS === 'web';
  const native = Updates.useUpdates();
  // Expo Go and development builds without native updates are not OTA targets.
  const supported = web || (Updates.isEnabled && !native.currentlyRunning.isEmergencyLaunch && (typeof __DEV__ === 'undefined' || !__DEV__));
  const [phase, setPhase] = React.useState<Phase>('idle');
  const [candidate, setCandidate] = React.useState<Candidate | null>(null);
  const [binary, setBinary] = React.useState<Candidate | null>(null);
  const [apkProgress, setApkProgress] = React.useState<number|undefined>();
  const [downloaded, setDownloaded] = React.useState<Candidate | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [dismissedKey, setDismissedKey] = React.useState<string | null>(null);
  const [presentationRequested, setPresentationRequested] = React.useState(false);
  const lock = React.useRef(false), lastCheck = React.useRef(0), alive = React.useRef(true);
  React.useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
  const pending = !web && native.isUpdatePending ? sdkCandidate(native.downloadedUpdate) ?? candidate ?? nativeCandidate(null) : null;
  const available = !web && native.isUpdateAvailable ? sdkCandidate(native.availableUpdate) ?? candidate ?? nativeCandidate(null) : null;
  const ready = pending ?? downloaded;
  const offered = ready ?? binary ?? available ?? candidate;
  const effectivePhase: Phase = phase==='applying' || (!web && native.isRestarting) ? 'applying'
    : phase==='downloading' || (!web && native.isDownloading) ? 'downloading'
    : phase==='checking' || (!web && native.isChecking) ? 'checking'
    : ready ? 'ready' : offered ? 'available' : phase;
  const busy = !web && (native.isStartupProcedureRunning || native.isDownloading || native.isChecking || native.isRestarting);

  const check = React.useCallback(async (manual = false) => {
    if (!supported || lock.current || busy || ready || (!manual && Date.now()-lastCheck.current<CHECK_INTERVAL)) return;
    lock.current=true;lastCheck.current=Date.now();setError(null);setPhase('checking');
    try {
      if (web) {
        const release=await webRelease();
        if (!alive.current) return;
        const next=isNewerRelease(CURRENT_APP_RELEASE,release)?{key:releaseLabel(release),release}:null;
        setCandidate(next);setPhase(next?'available':'current');
        if(manual)setPresentationRequested(!!next);
      } else {
        const [result, apk] = await Promise.all([Updates.checkForUpdateAsync().catch(() => null), Platform.OS==='android' ? androidRelease() : Promise.resolve(null)]);
        if (!alive.current) return;
        setBinary(apk);
        if(apk){setPhase('available'); if(manual){setPresentationRequested(true);setDismissedKey(null);} return;}
        if(!result)throw Error('update/native-response');
        const next=result.isAvailable||result.isRollBackToEmbedded ? nativeCandidate(result.manifest,result.isRollBackToEmbedded):null;
        setCandidate(next);setPhase(next?'available':'current');
        if(manual)setPresentationRequested(!!next);
      }
      if(manual)setDismissedKey(null);
    } catch {
      if(alive.current){setError('Não foi possível verificar a atualização. Confira a conexão e tente novamente.');setPhase('error');}
    } finally {lock.current=false;}
  },[web,supported,busy,ready]);
  const currentCheck=React.useRef(check);currentCheck.current=check;
  React.useEffect(()=>{
    if(!supported)return;
    const later=setTimeout(()=>void currentCheck.current(),1800);
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')void currentCheck.current()});
    const focus=()=>{if(typeof document!=='undefined'&&document.visibilityState==='visible')void currentCheck.current()};
    if(web&&typeof document!=='undefined')document.addEventListener('visibilitychange',focus);
    const periodic=setInterval(()=>{if(web?typeof document!=='undefined'&&document.visibilityState==='visible':AppState.currentState==='active')void currentCheck.current()},CHECK_INTERVAL);
    return()=>{clearTimeout(later);clearInterval(periodic);subscription.remove();if(web&&typeof document!=='undefined')document.removeEventListener('visibilitychange',focus)};
  },[supported,web]);
  React.useEffect(()=>{if(!web&&!native.isStartupProcedureRunning&&!busy&&lastCheck.current===0)void currentCheck.current()},[web,native.isStartupProcedureRunning,busy]);

  const download=React.useCallback(async()=>{
    if(web||!supported||lock.current||busy||!offered||ready)return;
    lock.current=true;setPhase('downloading');setError(null);
    try{
      if(offered.android){
        const fresh=await androidRelease();
        if(!fresh?.android || fresh.android.version!==offered.android.version || fresh.android.sha256!==offered.android.sha256){
          setBinary(fresh);setPhase(fresh?'available':'current');return;
        }
        if(canInstallApkInternally){
          setApkProgress(0);
          await downloadVerifiedApk(fresh.android,setApkProgress);
          if(alive.current){setDownloaded(fresh);setPhase('ready');}
        }else{
          await Linking.openURL(fresh.android.url);
          setPhase('available');setDismissedKey(offered.key);setPresentationRequested(false);
        }
        return;
      }
      const result=await Updates.fetchUpdateAsync();
      if(!alive.current)return;
      if(result.isNew||result.isRollBackToEmbedded){
        setDownloaded(nativeCandidate(result.manifest,result.isRollBackToEmbedded));setPhase('ready');
      }else{setCandidate(null);setPhase('current');}
    }catch{if(alive.current){setError('Não foi possível baixar a atualização. Tente novamente.');setPhase('error');}}
    finally{lock.current=false;}
  },[web,supported,busy,offered,ready]);

  const apply=React.useCallback(async()=>{
    if(!supported||lock.current||busy||!(web?offered:ready))return;
    lock.current=true;setPhase('applying');setError(null);
    try{
      if(!web && ready?.android){
        const fresh=await androidRelease();
        if(!fresh?.android || fresh.android.version!==ready.android.version || fresh.android.sha256!==ready.android.sha256){
          await discardDownloadedApk(ready.android);setDownloaded(null);setBinary(fresh);setPhase(fresh?'available':'current');lock.current=false;return;
        }
        await openVerifiedApk(fresh.android);
        // If Android returns because the user canceled, keep the verified download available.
        setPhase('ready');lock.current=false;return;
      }
      if(web){
        // Revalidate before reload so a withdrawn/stale release isn't applied.
        const release=await webRelease();
        if(!isNewerRelease(CURRENT_APP_RELEASE,release)){
          setCandidate(null);setPhase('current');setPresentationRequested(false);lock.current=false;return;
        }
        window.location.reload();
      }else{
        await Updates.reloadAsync();
        // Native reload transfers control; do not perform writes after it.
      }
    }catch{if(alive.current){setError('Não foi possível aplicar a atualização. Tente novamente.');setPhase('error');}lock.current=false;}
  },[web,supported,busy,offered,ready]);
  return <Context.Provider value={{currentVersion:APP_RELEASE_LABEL,candidate:offered,phase:effectivePhase,supported,internalInstaller:canInstallApkInternally,
    progress:web?undefined:offered?.android?apkProgress:native.downloadProgress,error,dismissed:!!offered&&dismissedKey===offered.key,presentationRequested,
    check:()=>check(true),download,apply,
    present:()=>{setDismissedKey(null);setPresentationRequested(true)},
    dismiss:()=>{if(lock.current||effectivePhase==='downloading'||effectivePhase==='applying')return;setDismissedKey(offered?.key??null);setPresentationRequested(false)}}}>{children}</Context.Provider>;
}

export function useAppUpdate() {
  const value=React.useContext(Context);
  if(!value)throw Error('AppUpdateProvider ausente');
  return value;
}
