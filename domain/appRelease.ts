export type AppRelease = { version: string; revision: number };
const baseVersion = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

export function parseAppRelease(input: unknown): AppRelease | null {
  if (!input || typeof input !== 'object') return null;
  const { version, revision } = input as Partial<AppRelease>;
  return typeof version === 'string' && baseVersion.test(version) && !/-rev\d+$/.test(version) &&
    typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0
    ? { version, revision } : null;
}
export function releaseLabel(release: AppRelease): string {
  return release.revision ? `${release.version}-rev${release.revision}` : release.version;
}
export function isNewerRelease(current: AppRelease, candidate: AppRelease): boolean {
  if (current.version === candidate.version) return candidate.revision > current.revision;
  const left = current.version.split(/[+-]/)[0].split('.').map(Number);
  const right = candidate.version.split(/[+-]/)[0].split('.').map(Number);
  for (let i=0;i<3;i++) if (left[i]!==right[i]) return right[i]>left[i];
  // A stable release can replace a pre-release of the same base; never suggest
  // a downgrade or an arbitrary equal-base pre-release from a stale response.
  return current.version.includes('-') && !candidate.version.includes('-');
}
export function releaseFromManifest(manifest: unknown): AppRelease | null {
  if (!manifest || typeof manifest !== 'object') return null;
  const info = manifest as {extra?:{expoClient?:{extra?:{lumusRelease?:unknown}}}};
  return parseAppRelease(info.extra?.expoClient?.extra?.lumusRelease);
}
