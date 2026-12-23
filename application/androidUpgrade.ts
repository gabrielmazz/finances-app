import type { AndroidRelease } from '@/domain/androidRelease';
export const canInstallApkInternally = false;
export async function downloadVerifiedApk(_release:AndroidRelease,_progress:(value:number|undefined)=>void):Promise<void>{throw Error('update/apk-unsupported');}
export async function openVerifiedApk(_release:AndroidRelease):Promise<void>{throw Error('update/apk-unsupported');}
export async function discardDownloadedApk(_release:AndroidRelease):Promise<void>{}
