import React from 'react';
import type { SvgProps } from 'react-native-svg';
import { RefreshCw } from 'lucide-react-native';
import ConfigurationAccordionCard from './configuration-accordion-card';
import { Platform } from 'react-native';
import { Box } from '@/components/ui/box';
import { Button, ButtonIcon, ButtonText } from '@/components/ui/button';
import { HStack } from '@/components/ui/hstack';
import { VStack } from '@/components/ui/vstack';
import { DownloadIcon, Icon } from '@/components/ui/icon';
import { Modal, ModalBackdrop, ModalBody, ModalContent, ModalFooter, ModalHeader } from '@/components/ui/modal';
import { Heading } from '@/components/ui/heading';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { Text } from '@/components/ui/text';
import { useAppUpdate } from '@/contexts/AppUpdateContext';
import { releaseLabel } from '@/domain/appRelease';
import { AppUpdateProgress } from './app-update-progress';

type Update = ReturnType<typeof useAppUpdate>;
function candidateLabel(update: Update) {
  return update.candidate?.release ? releaseLabel(update.candidate.release) : update.candidate?.rollback ? 'Versão de recuperação' : 'Nova atualização';
}
function isBusy(update: Update) {
  return ['checking','downloading','applying'].includes(update.phase);
}

/** Settings retains an unobtrusive entry point; the one central modal owns the operation UI. */
export default function AppUpdate({ Illustration }: { Illustration: React.ComponentType<SvgProps> }) {
  const update = useAppUpdate();
  const busy = isBusy(update);
  const status = !update.supported ? 'Atualizações automáticas indisponíveis neste ambiente.'
    : busy ? 'Verificando ou preparando atualização…'
    : update.candidate ? `Disponível: ${candidateLabel(update)}`
    : update.phase === 'current' ? 'Você está usando a versão mais recente.'
    : 'Verifique se existe uma revisão mais recente.';
  return (
    <ConfigurationAccordionCard
      title={`Versão instalada: ${update.currentVersion}`}
      description={status}
      liveDescription
      Illustration={Illustration}
      testID="app-update-settings"
      action={update.supported ? (
        <VStack className="gap-2">
          {update.candidate ? (
            <Button className={`w-full justify-center ${ui.primaryButton}`} size="md" isDisabled={busy} onPress={update.present}>
              <ButtonIcon as={DownloadIcon} size="md" /><ButtonText className={ui.primaryButtonText}>Ver atualização</ButtonText>
            </Button>
          ) : null}
          <Button
            variant={update.candidate ? 'outline' : 'solid'}
            className={update.candidate ? 'w-full justify-center' : `w-full justify-center ${ui.primaryButton}`}
            size="md"
            isDisabled={busy || update.phase === 'ready'}
            onPress={() => void update.check()}
          >
            <ButtonIcon as={RefreshCw} size="md" />
            <ButtonText className={update.candidate ? undefined : ui.primaryButtonText}>Verificar atualizações</ButtonText>
          </Button>
        </VStack>
      ) : null}
    >
      {update.error ? <Text className={`text-xs ${ui.errorText}`} accessibilityLiveRegion="polite">{update.error}</Text> : null}
    </ConfigurationAccordionCard>
  );
}

/** Mounted once at the app root; active download/apply cannot be dismissed or restarted twice. */
export function AppUpdateModal() {
  const update=useAppUpdate();
  const web=Platform.OS==='web';
  const busy=isBusy(update);
  const ready=update.phase==='ready';
  const apk=update.candidate?.android;
  const applying=update.phase==='applying';
  const downloading=update.phase==='downloading';
  const visible=update.supported&&!!update.candidate&&(!update.dismissed||downloading||applying);
  const next=candidateLabel(update);
  if(!visible)return null;
  const close=()=>{if(!busy)update.dismiss()};
  const message=apk?(update.internalInstaller?(ready?'APK verificado. Confirme a instalação pelo Android; não desinstale o Lumus.':applying?'Aguardando o instalador do Android.':downloading?'Baixando e verificando o APK oficial.':'Esta versão exige atualização do aplicativo completo. Baixe por aqui e depois confirme no Android.'):'Esta versão contém mudanças nativas. O botão abre o download do APK oficial. Instale por cima da versão atual, sem desinstalar o aplicativo.'):applying?'Preparando a reinicialização. Aguarde um instante.':downloading?'Baixando os arquivos da atualização.':ready?'Download concluído. Salve o que estiver editando antes de aplicar.':web?'Salve o que estiver editando antes de atualizar a página.':'Baixe a nova revisão para depois aplicá-la.';
  const value=web?undefined:ready||applying?1:downloading?(apk?update.progress:update.progress??0):0;
  const label=web?'Verificando a nova versão':applying?'Download concluído':ready?'Download concluído':'Download da atualização';
  return (
    <Modal isOpen onClose={close} size="md" closeOnOverlayClick={!busy} isKeyboardDismissable={!busy}>
      <ModalBackdrop />
      <ModalContent className={ui.modal} testID="app-update-modal">
        <ModalHeader>
          <HStack className="min-w-0 flex-1 items-center gap-3">
            <Box className="h-12 w-12 items-center justify-center rounded-control bg-lumus-accent">
              <Icon as={DownloadIcon} className="text-white" size="lg" />
            </Box>
            <VStack className="min-w-0 flex-1 gap-1">
              <Heading size="md" className={ui.heading}>Atualização disponível</Heading>
              <Text className={`text-xs ${ui.helper}`}>Lumus Finanças</Text>
            </VStack>
          </HStack>
        </ModalHeader>
        <ModalBody>
          <VStack className="gap-4">
            <Box className={`${ui.cardTinted} p-3`}>
              <VStack className="gap-2">
                <HStack className="flex-wrap items-center justify-between gap-2"><Text className={ui.helper}>Versão instalada</Text><Text className={`font-semibold ${ui.body}`}>{update.currentVersion}</Text></HStack>
                <HStack className="flex-wrap items-center justify-between gap-2"><Text className={ui.helper}>Nova versão</Text><Text className={`font-bold ${ui.heading}`}>{next}</Text></HStack>
              </VStack>
            </Box>
            <Text className={`text-sm leading-5 ${ui.body}`} accessibilityLiveRegion="polite">{message}</Text>
            {((!apk||update.internalInstaller)&&(!web||applying))?<AppUpdateProgress label={label} value={value}/>:null}
            {update.error?<Text className={`text-xs ${ui.errorText}`} accessibilityLiveRegion="polite">{update.error}</Text>:null}
          </VStack>
        </ModalBody>
        <ModalFooter className="flex-col items-stretch">
          <Button className={`w-full ${ui.primaryButton}`} isDisabled={busy} onPress={()=>void (ready||web?update.apply():update.download())}>
            <ButtonText className={ui.primaryButtonText}>{busy?'Aguarde…':apk&&ready?'Instalar atualização':apk?'Baixar APK':ready||web?'Aplicar atualização':'Baixar atualização'}</ButtonText>
          </Button>
          <Button className="w-full" variant="link" action="secondary" isDisabled={busy} onPress={close}><ButtonText>Mais tarde</ButtonText></Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
