import { parseAndroidRelease } from '../domain/androidRelease';
const current={version:'2.0.2',revision:6};
const apk={version:'2.0.3',url:'https://github.com/gabrielmazz/finances-app/releases/download/v2.0.3/Lumus-Financas-2.0.3.apk',sha256:'f'.repeat(64),sizeBytes:120000000};
test('only offers a newer binary from the exact owner repository and asset',()=>{
 expect(parseAndroidRelease(apk,current)).toEqual(apk);
 expect(parseAndroidRelease(apk,{version:'2.0.3',revision:0})).toBeNull();
 expect(parseAndroidRelease({...apk,url:'https://example.com/evil.apk'},current)).toBeNull();
 expect(parseAndroidRelease({...apk,url:apk.url+'?next=evil'},current)).toBeNull();
 expect(parseAndroidRelease({...apk,sha256:'bad'},current)).toBeNull();
 expect(parseAndroidRelease(null,current)).toBeNull();
});
