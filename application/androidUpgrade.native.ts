import { Platform } from 'react-native';
import { File, FileMode } from 'expo-file-system';
import * as LegacyFS from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { sha256 } from '@noble/hashes/sha2.js';
import type { AndroidRelease } from '@/domain/androidRelease';

export const canInstallApkInternally = Platform.OS === 'android';
const apkPath = (release:AndroidRelease) => {
  if (!canInstallApkInternally || !LegacyFS.cacheDirectory || !/^\d+\.\d+\.\d+$/.test(release.version)) throw Error('update/apk-unsupported');
  return LegacyFS.cacheDirectory + 'Lumus-Financas-' + release.version + '.apk';
};
export async function discardDownloadedApk(release: AndroidRelease) {
  await LegacyFS.deleteAsync(apkPath(release), {idempotent:true});
}
async function verify(release:AndroidRelease) {
  const file = new File(apkPath(release));
  if (!file.exists || file.size !== release.sizeBytes) throw Error('update/apk-size');
  const handle = file.open(FileMode.ReadOnly);
  const hash = sha256.create();
  try {
    let read=0;
    while(read < release.sizeBytes){
      const bytes = await handle.readBytes(Math.min(1024*1024,release.sizeBytes-read));
      if(!bytes.length)throw Error('update/apk-truncated');
      hash.update(bytes);read+=bytes.length;
    }
  }finally{handle.close();}
  const digest=Array.from(hash.digest(),byte=>byte.toString(16).padStart(2,'0')).join('');
  if(digest!==release.sha256)throw Error('update/apk-integrity');
}
export async function downloadVerifiedApk(release:AndroidRelease, progress:(value:number|undefined)=>void){
  await discardDownloadedApk(release);
  try {
    const download=LegacyFS.createDownloadResumable(release.url,apkPath(release),{},event=>{
      // The manifest supplies the exact length, including when the response omits Content-Length.
      progress(Math.min(0.99, Math.max(0,event.totalBytesWritten/release.sizeBytes)));
    });
    const response=await download.downloadAsync();
    if(!response || response.status!==200)throw Error('update/apk-download');
    progress(undefined); // verify, not a simulated progress percentage
    await verify(release);progress(1);
  }catch(error){await discardDownloadedApk(release).catch(()=>{});throw error;}
}
export async function openVerifiedApk(release:AndroidRelease){
  await verify(release);
  const data=await LegacyFS.getContentUriAsync(apkPath(release));
  // The system Package Installer checks the APK signature/package and asks the user to confirm.
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW',{data,flags:1,type:'application/vnd.android.package-archive'});
}
