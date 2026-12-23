import React from 'react';
import { Box } from '@/components/ui/box';
import { WebView } from 'react-native-webview';

/** Start the Android DownloadManager on an explicit update action.
 * GitHub's release asset is an attachment; the WebView never renders GitHub UI. */
export default function ApkBridgeDownload({url}:{url:string}) {
  return <Box className="h-0 w-0 overflow-hidden" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <WebView source={{uri:url}} originWhitelist={['https://github.com','https://release-assets.githubusercontent.com','https://objects.githubusercontent.com']}
      javaScriptEnabled={false} domStorageEnabled={false} incognito
      sharedCookiesEnabled={false} thirdPartyCookiesEnabled={false} setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={request=>{
        try{
          const target=new URL(request.url);
          return request.url===url || (target.protocol==='https:' && ['release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(target.hostname));
        }catch{return false;}
      }}
      downloadingMessage="Baixando o APK do Lumus. Acompanhe nas notificações do Android."
      lackPermissionToDownloadMessage="Permita o download do APK nas configurações do Android."
    />
  </Box>;
}
