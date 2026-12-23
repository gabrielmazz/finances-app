import React from 'react';
import { Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Box } from '@/components/ui/box';
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button';
import { HStack } from '@/components/ui/hstack';
import { VStack } from '@/components/ui/vstack';
import { DownloadIcon } from '@/components/ui/icon';
import { LUMUS_CLASS_NAMES } from '@/design-system/tokens';
import { Text } from '@/components/ui/text';
import { useAppUpdate } from '@/contexts/AppUpdateContext';
import { releaseLabel } from '@/domain/appRelease';

export default function AppUpdate({ compact = false }: { compact?: boolean }) {
  const update=useAppUpdate();
  const visible=!!update.candidate;
  const busy=['checking','downloading','applying'].includes(update.phase);
  if(compact&&(!update.supported||!visible||update.dismissed))return null;
  const ready=update.phase==='ready'||Platform.OS==='web'&&visible;
  const next=update.candidate?.release ? releaseLabel(update.candidate.release) : update.candidate?.rollback ? 'Versão de recuperação' : 'Nova atualização';
  const message=!update.supported?'Atualizações automáticas indisponíveis neste ambiente.':update.phase==='checking'?'Verificando atualizações…':
    update.phase==='downloading'?`Baixando atualização${typeof update.progress==='number'?' · '+Math.round(update.progress*100)+'%':''}…`:
    update.phase==='applying'?'Aplicando atualização…':visible?ready?'Atualização pronta. Salve o que estiver editando antes de aplicar.':'Uma nova revisão está disponível para baixar.':
    update.phase==='current'?'Você está usando a versão mais recente.':'Verifique se existe uma revisão mais recente.';
  const content = (
    <Box className={compact?`border-b ${LUMUS_CLASS_NAMES.divider} ${LUMUS_CLASS_NAMES.surfaceFill} px-4 py-3`:`${LUMUS_CLASS_NAMES.cardBordered} px-4 py-4`} testID={compact?'app-update-banner':'app-update-settings'}>
      <VStack className="gap-3">
        <VStack className="gap-1">
          <Text className={`text-base font-semibold ${LUMUS_CLASS_NAMES.heading}`}>{visible?'Atualização disponível':'Atualizações do aplicativo'}</Text>
          <Text className={`text-xs ${LUMUS_CLASS_NAMES.helper}`}>Versão instalada: {update.currentVersion}{visible?' · '+next:''}</Text>
          <Text className={`text-sm leading-5 ${LUMUS_CLASS_NAMES.body}`} accessibilityLiveRegion="polite">{message}</Text>
          {update.error?<Text className={`text-xs ${LUMUS_CLASS_NAMES.errorText}`} accessibilityLiveRegion="polite">{update.error}</Text>:null}
        </VStack>
        <HStack className="flex-wrap items-center gap-2">
          {update.supported&&visible?<Button className={LUMUS_CLASS_NAMES.primaryButton} size="sm" isDisabled={busy} onPress={()=>void (ready?update.apply():update.download())}>
            {!busy&&!ready?<ButtonIcon as={DownloadIcon} size="sm" />:null}
            <ButtonText className={LUMUS_CLASS_NAMES.primaryButtonText}>{busy?'Aguarde…':ready?'Aplicar atualização':'Baixar atualização'}</ButtonText>
          </Button>:null}
          {update.supported&&!compact?<Button variant="outline" size="sm" isDisabled={busy||update.phase==='ready'} onPress={()=>void update.check()}><ButtonText>Verificar atualizações</ButtonText></Button>:null}
          {compact&&visible?<Button variant="link" size="sm" isDisabled={update.phase==='applying'} onPress={update.dismiss}><ButtonText>Mais tarde</ButtonText></Button>:null}
        </HStack>
      </VStack>
    </Box>
  );
  return compact ? <SafeAreaView edges={['top']} className="bg-background-0">{content}</SafeAreaView> : content;
}
