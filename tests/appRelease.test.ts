import { isNewerRelease, parseAppRelease, releaseFromManifest, releaseLabel } from '../domain/appRelease';
test('uses a revision label without changing the runtime version',()=>{
 const release=parseAppRelease({version:'2.0.2',revision:3})!;
 expect(releaseLabel(release)).toBe('2.0.2-rev3');
 expect(releaseLabel({version:'2.0.3',revision:0})).toBe('2.0.3');
 expect(isNewerRelease(release,{version:'2.0.2',revision:4})).toBe(true);
 expect(isNewerRelease(release,{version:'2.0.2',revision:2})).toBe(false);
 expect(isNewerRelease(release,{version:'2.0.1',revision:99})).toBe(false);
 expect(isNewerRelease(release,{version:'2.0.3',revision:0})).toBe(true);
});
test('rejects malformed revision data and handles old manifests without a display version',()=>{
 expect(parseAppRelease({version:'2.0.2-rev3',revision:0})).toBeNull();
 expect(parseAppRelease({version:'2.0.2',revision:-1})).toBeNull();
 expect(parseAppRelease({version:'2.0.2',revision:'4'})).toBeNull();
 expect(releaseFromManifest({id:'old'})).toBeNull();
 expect(releaseFromManifest({extra:{expoClient:{extra:{lumusRelease:{version:'2.0.2',revision:4}}}}})).toEqual({version:'2.0.2',revision:4});
});
