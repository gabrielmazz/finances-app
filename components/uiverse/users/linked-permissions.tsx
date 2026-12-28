import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ButtonText } from '@/components/ui/button';
import { Checkbox, CheckboxIcon, CheckboxIndicator, CheckboxLabel } from '@/components/ui/checkbox';
import { Drawer, DrawerBackdrop, DrawerBody, DrawerCloseButton, DrawerContent, DrawerFooter, DrawerHeader } from '@/components/ui/drawer';
import { CheckIcon, CloseIcon, Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { LINKED_PERMISSION_GROUPS, LINKED_PERMISSION_HELP } from '@/domain/linkedPermissions';
import type { LinkedRelationship } from '@/firebase/relationships';
import { useLinkedPermissionsEditor } from '@/hooks/useLinkedPermissionsEditor';
import { cn } from '@/lib/utils';
import FormInfoPopover from '@/components/uiverse/shared/form-info-popover';

export default function LinkedPermissions({ uid, person }: { uid: string; person: LinkedRelationship }) {
  const editor = useLinkedPermissionsEditor(uid, person);
  return (
    <View className="gap-2">
      <Text className={ui.body}>{person.name}</Text>
      <Button variant="outline" onPress={editor.open} accessibilityLabel={`Permissões de ${person.name}`}
        className={cn(ui.secondaryButton, ui.focusRing, 'min-h-12')}>
        <ButtonText className={ui.body}>Permissões</ButtonText>
      </Button>
      {editor.saved && <Text className={ui.helper} accessibilityLiveRegion="polite">Permissões salvas.</Text>}
      <Drawer isOpen={editor.opened} onClose={editor.close} anchor="bottom" size="lg">
        <DrawerBackdrop />
        <DrawerContent inset className={cn(ui.modal, 'flex-col overflow-hidden p-0 h-3/4 w-auto')} accessibilityLabel="Permissões">
          <SafeAreaView edges={['bottom', 'left', 'right']} className="min-h-0 flex-1 gap-4 p-5 sm:p-6">
            <DrawerHeader className="min-h-touch items-center gap-3 px-5 py-5">
              <Text accessibilityRole="header" className={cn('min-w-0 flex-1 text-base sm:text-lg', ui.heading)}>Permissões de {person.name}</Text>
              <DrawerCloseButton className="rounded-full" accessibilityLabel="Fechar permissões" onPress={editor.close} disabled={editor.saving}>
                <Icon as={CloseIcon} size="sm" className={ui.helper} />
              </DrawerCloseButton>
            </DrawerHeader>
            <Text className={ui.helper}>Escolha o que esta pessoa pode fazer nas suas contas.</Text>
            <DrawerBody className="my-0 min-h-0 flex-1">
              {LINKED_PERMISSION_GROUPS.map(group => (
                <View key={group.title} className={cn(ui.card, 'mb-3 p-3')}>
                  <View className="mb-1 min-w-0 flex-row items-center gap-1">
                    <Text accessibilityRole="header" className={cn(ui.body, 'shrink font-bold')}>{group.title}</Text>
                    <FormInfoPopover accessibilityLabel={`Informações sobre ${group.title.toLowerCase()}`}
                      content={group.description} textClassName={ui.body} />
                  </View>
                  {group.options.map(([key, label]) => LINKED_PERMISSION_HELP[key] ? (
                    <View key={key} className="min-w-0 flex-row items-center gap-1">
                      <Checkbox value={key} isChecked={editor.draft.includes(key)} isDisabled={editor.saving}
                        onChange={checked => editor.toggle(key, checked)} accessibilityLabel={label} className="min-h-12 min-w-0 shrink py-2">
                        <CheckboxIndicator className="shrink-0"><CheckboxIcon as={CheckIcon} /></CheckboxIndicator>
                        <CheckboxLabel className={cn(ui.body, 'shrink')}>{label}</CheckboxLabel>
                      </Checkbox>
                      <FormInfoPopover accessibilityLabel={`Informações sobre ${label.toLowerCase()}`}
                        content={LINKED_PERMISSION_HELP[key]!} textClassName={ui.body} />
                    </View>
                  ) : (
                    <Checkbox key={key} value={key} isChecked={editor.draft.includes(key)} isDisabled={editor.saving}
                      onChange={checked => editor.toggle(key, checked)} accessibilityLabel={label} className="min-h-12 py-2">
                      <CheckboxIndicator className="shrink-0"><CheckboxIcon as={CheckIcon} /></CheckboxIndicator>
                      <CheckboxLabel className={cn(ui.body, 'flex-1')}>{label}</CheckboxLabel>
                    </Checkbox>
                  ))}
                </View>
              ))}
            </DrawerBody>
            {editor.error && <Text accessibilityRole="alert" className={ui.errorText}>{editor.error}</Text>}
            <DrawerFooter className="mt-auto gap-2 pt-3">
              <Button onPress={() => void editor.save()} isDisabled={editor.saving || !editor.changed} className={ui.primaryButton}>
                <ButtonText className={ui.primaryButtonText}>{editor.saving ? 'Salvando…' : 'Salvar permissões'}</ButtonText>
              </Button>
            </DrawerFooter>
          </SafeAreaView>
        </DrawerContent>
      </Drawer>
    </View>
  );
}
