import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, ButtonText } from '@/components/ui/button';
import { Checkbox, CheckboxIcon, CheckboxIndicator, CheckboxLabel } from '@/components/ui/checkbox';
import { Drawer, DrawerBackdrop, DrawerBody, DrawerContent, DrawerFooter, DrawerHeader } from '@/components/ui/drawer';
import { CheckIcon } from '@/components/ui/icon';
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
        <DrawerContent className={cn(ui.surfaceFill, 'rounded-t-2xl p-0')} accessibilityLabel="Permissões">
          <SafeAreaView edges={['bottom', 'left', 'right']} className="flex-1 gap-3 p-4">
            <DrawerHeader>
              <Text accessibilityRole="header" className={cn(ui.body, 'text-lg font-bold')}>Permissões de {person.name}</Text>
            </DrawerHeader>
            <Text className={ui.helper}>Escolha o que esta pessoa pode fazer nas suas contas.</Text>
            <DrawerBody className="my-0 flex-1 shrink">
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
            <DrawerFooter className="flex-wrap gap-2">
              <Button variant="outline" onPress={editor.close} isDisabled={editor.saving} className={ui.secondaryButton}>
                <ButtonText className={ui.body}>Fechar</ButtonText>
              </Button>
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
