import React from 'react';
import { TextInput, View } from 'react-native';
import { Text } from '@/components/ui/text';
import { Heading } from '@/components/ui/heading';
import { Input, InputField } from '@/components/ui/input';
import { Button, ButtonText } from '@/components/ui/button';
import { LUMUS_CLASS_NAMES as ui, LUMUS_FORM_CLASS_NAMES as form } from '@/design-system/tokens';
import { cn } from '@/lib/utils';
import { useUserRelationships } from '@/hooks/useUserRelationships';
import { showNotifierAlert } from '@/components/uiverse/feedback/notifier-alert';
import { useAppTheme } from '@/contexts/ThemeContext';
import { usePostSubmitBehavior } from '@/hooks/usePostSubmitBehavior';
import type { RelationshipAction } from '@/firebase/relationships';

const managementDetail = 'Vocês poderão consultar e gerenciar as finanças um do outro, incluindo lançar, editar e cancelar movimentações nos bancos de cada pessoa.';
const messages: Record<RelationshipAction, { title: string; detail: string; success: string }> = {
  invite: { title: 'Enviar solicitação', detail: `${managementDetail} A outra pessoa precisa autorizar.`, success: 'Solicitação enviada.' },
  accept: { title: 'Aceitar vínculo', detail: managementDetail, success: 'Vínculo aceito.' },
  decline: { title: 'Recusar solicitação', detail: 'A solicitação será encerrada.', success: 'Solicitação recusada.' },
  cancel: { title: 'Cancelar solicitação', detail: 'A solicitação será retirada.', success: 'Solicitação cancelada.' },
  unlink: { title: 'Desvincular', detail: 'O acesso às finanças um do outro será revogado imediatamente.', success: 'Vínculo removido.' },
};

export default function UserRelationshipsForm({ inputRef, onInputFocus, dismissKeyboard }: {
  inputRef: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
  onInputFocus: () => void;
  dismissKeyboard: () => void;
}) {
  const state = useUserRelationships();
  const applyPostSubmit = usePostSubmitBehavior('addUserRelation');
  const { isDarkMode } = useAppTheme();
  const [success, setSuccess] = React.useState('');
  const { overview, prepared, busy, loading, loadError } = state;
  const disabled = busy || !!prepared || loading || !!loadError;
  const prepare = (action: RelationshipAction, target?: string) => {
    setSuccess('');
    dismissKeyboard();
    void state.prepare(action, target);
  };
  const confirm = async () => {
    const action = await state.confirm();
    if (!action) return;
    setSuccess(messages[action].success);
    if (action === 'invite') {
      showNotifierAlert({ description: messages.invite.success, type: 'success', isDarkMode });
      applyPostSubmit({ resetForm: state.reset });
    }
  };
  const sections = overview ? [
    { title: 'Solicitações recebidas', empty: 'Nenhuma solicitação recebida.', people: overview.incoming, actions: ['accept', 'decline'] as const },
    { title: 'Solicitações enviadas', empty: 'Nenhuma solicitação enviada.', people: overview.outgoing, actions: ['cancel'] as const },
    { title: 'Vínculos ativos', empty: 'Nenhuma pessoa vinculada.', people: overview.linked, actions: ['unlink'] as const },
  ] : [];
  return <View className="gap-5 pb-6">
    {loading && <Text accessibilityLiveRegion="polite" className={ui.helper}>Carregando vínculos…</Text>}
    {loadError && <View className="gap-2">
      <Text accessibilityRole="alert" className={ui.errorText}>{loadError}</Text>
      <Button onPress={state.reload} className={cn(ui.secondaryButton, ui.focusRing, 'min-h-12')}>
        <ButtonText className={ui.body}>Tentar novamente</ButtonText>
      </Button>
    </View>}
    <View className="gap-2">
      <Text nativeID="relationship-target-label" className={form.label}>ID do usuário</Text>
      <Text className={ui.helper}>Peça à pessoa o ID que aparece em Meu perfil.</Text>
      <Input isDisabled={disabled} className={cn(form.input, 'min-h-12')}>
        <InputField ref={inputRef} value={state.name} onChangeText={state.changeName} editable={!disabled}
          autoCapitalize="none" autoCorrect={false} maxLength={128} accessibilityLabel="ID do usuário"
          accessibilityLabelledBy="relationship-target-label" onFocus={onInputFocus} className={ui.inputText}
          onSubmitEditing={() => { if (!disabled && state.name.trim()) prepare('invite'); }} />
      </Input>
    </View>
    <Button onPress={() => prepare('invite')} isDisabled={disabled || !state.name.trim()}
      className={cn(ui.primaryButton, ui.focusRing, 'min-h-12')}>
      <ButtonText className="font-bold text-lumus-on-accent">Buscar por ID</ButtonText>
    </Button>
    {prepared && <View className={cn(ui.card, 'gap-3 p-4')}>
      <Heading size="md" className={ui.heading}>{messages[prepared.action].title}</Heading>
      <View className={cn(ui.surface, 'gap-1 rounded-control px-4 py-3')}>
        <Text className={cn(ui.body, 'font-semibold')}>
          {prepared.person.name === prepared.person.id ? 'Conta encontrada' : prepared.person.name}
        </Text>
        <Text className={ui.helper} selectable>{prepared.person.id}</Text>
      </View>
      <Text className={ui.helper}>{messages[prepared.action].detail}</Text>
      <Button onPress={() => void confirm()} isDisabled={busy} accessibilityState={{ busy }}
        className={cn(ui.primaryButton, ui.focusRing, 'min-h-12')}>
        <ButtonText className="font-bold text-lumus-on-accent">{busy ? 'Confirmando…' : 'Confirmar'}</ButtonText>
      </Button>
      <Button onPress={state.cancel} isDisabled={busy} className={cn(ui.secondaryButton, ui.focusRing, 'min-h-12')}>
        <ButtonText className={ui.body}>Voltar sem confirmar</ButtonText>
      </Button>
    </View>}
    {state.feedback && <Text accessibilityRole="alert" className={ui.errorText}>{state.feedback}</Text>}
    {success && <Text accessibilityLiveRegion="polite" className={ui.successText}>{success}</Text>}
    {state.directoryReady && state.profileName && <View className="gap-2">
      <Heading size="md" className={ui.heading}>Seu nome na busca</Heading>
      <Text className={ui.helper}>Você pode mostrar seu nome a quem buscar pelo seu ID exato.</Text>
      <Button variant="outline" isDisabled={busy} onPress={() => void state.changeDisplayName()}
        className={cn(ui.secondaryButton, ui.focusRing, 'min-h-12')}>
        <ButtonText className={ui.body}>{state.displayName ? 'Ocultar meu nome da busca' : 'Mostrar meu nome na busca'}</ButtonText>
      </Button>
    </View>}
    {sections.map(section => <View key={section.title} className={cn(ui.card, 'gap-4 p-4')}>
      <View className="flex-row items-center justify-between gap-3">
        <Heading size="md" className={cn(ui.heading, 'min-w-0 flex-1')}>{section.title}</Heading>
        <View className={cn(ui.cardBordered, 'min-h-8 min-w-8 items-center justify-center rounded-full px-2')}>
          <Text className={cn(ui.helper, 'text-xs font-semibold')}>{section.people.length}</Text>
        </View>
      </View>
      {!section.people.length && <View className={cn(ui.divider, 'border-t pt-3')}>
        <Text className={ui.helper}>{section.empty}</Text>
      </View>}
      {section.people.map(person => <View key={person.id} className={cn(ui.divider, 'gap-2 border-t pt-3')}>
        <Text className={cn(ui.body, 'font-semibold')}>{person.name}</Text>
        {section.actions.map(action => <Button key={action} isDisabled={disabled} onPress={() => prepare(action, person.id)}
          accessibilityLabel={`${messages[action].title} de ${person.name}`} className={cn(ui.secondaryButton, ui.focusRing, 'min-h-12')}>
          <ButtonText className={ui.body}>{messages[action].title}</ButtonText>
        </Button>)}
      </View>)}
    </View>)}
  </View>;
}
