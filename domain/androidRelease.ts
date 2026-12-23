import { isNewerRelease, type AppRelease } from './appRelease';

export type AndroidRelease = { version: string; url: string; sha256: string; sizeBytes: number };
export const ANDROID_RELEASE_MANIFEST = 'https://finances-app-e8685.web.app/lumus-android-release.json';

export function parseAndroidRelease(input: unknown, current: AppRelease): AndroidRelease | null {
  if (!input || typeof input !== 'object') return null;
  const { version, url, sha256, sizeBytes } = input as Partial<AndroidRelease>;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version) ||
      typeof url !== 'string' || url !== `https://github.com/gabrielmazz/finances-app/releases/download/v${version}/Lumus-Financas-${version}.apk` ||
      typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256) ||
      typeof sizeBytes !== 'number' || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes >= 2**31 ||
      !isNewerRelease({version:current.version, revision:0}, {version,revision:0})) return null;
  return {version,url,sha256,sizeBytes};
}
