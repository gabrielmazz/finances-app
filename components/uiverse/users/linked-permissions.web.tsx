import { useId } from 'react';
import { Checkbox, MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import { Drawer, DrawerBackdrop, DrawerBody, DrawerCloseButton, DrawerContent, DrawerHeader } from '@/components/ui/drawer';
import { CloseIcon, Icon } from '@/components/ui/icon';
import { useAppTheme } from '@/contexts/ThemeContext';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { LINKED_PERMISSION_GROUPS, LINKED_PERMISSION_HELP } from '@/domain/linkedPermissions';
import type { LinkedRelationship } from '@/firebase/relationships';
import { useLinkedPermissionsEditor } from '@/hooks/useLinkedPermissionsEditor';
import { cn } from '@/lib/utils';
import FormInfoPopover from '@/components/uiverse/shared/form-info-popover';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function LinkedPermissions({ uid, person }: { uid: string; person: LinkedRelationship }) {
  const editor = useLinkedPermissionsEditor(uid, person);
  const sectionId = useId();
  const { themeMode } = useAppTheme();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className={ui.body}>{person.name}</span>
      <button type="button" onClick={editor.open} aria-label={`Permissões de ${person.name}`}
        className={cn(ui.secondaryButton, ui.focusRing, ui.body, 'min-h-12 px-4')}>
        Permissões
      </button>
      {editor.saved && <p role="status" className={cn(ui.helper, 'w-full')}>Permissões salvas.</p>}
      <Drawer isOpen={editor.opened} onClose={editor.close} anchor="right" size="full">
        <DrawerBackdrop />
        <DrawerContent inset accessibilityLabel={`Permissões de ${person.name}`}
          className={cn(ui.modal, 'flex-col overflow-hidden p-0', 'w-auto sm:w-2/3 md:w-3/5 md:max-w-lg')}>
          {/* The Drawer overlay remounts its children at the root; keep Mantine context inside. */}
          <MantineProvider forceColorScheme={themeMode}>
            <SafeAreaView edges={['top', 'bottom']} className="min-h-0 flex-1 gap-4 p-5 sm:p-6">
              <DrawerHeader className="min-h-touch items-center gap-3 px-5 py-5">
                <h2 className={cn('min-w-0 flex-1 text-base sm:text-lg', ui.heading)}>Permissões de {person.name}</h2>
                <DrawerCloseButton className="rounded-full" accessibilityLabel="Fechar permissões" onPress={editor.close} disabled={editor.saving}>
                  <Icon as={CloseIcon} size="sm" className={ui.helper} />
                </DrawerCloseButton>
              </DrawerHeader>
              <form className="flex min-h-0 flex-1 flex-col gap-4" onSubmit={event => { event.preventDefault(); void editor.save(); }}>
                <p className={ui.helper}>Escolha o que esta pessoa pode fazer nas suas contas.</p>
                <DrawerBody className="my-0 min-h-0 flex-1">
                  {LINKED_PERMISSION_GROUPS.map((group, groupIndex) => (
                    <fieldset key={group.title} aria-labelledby={`${sectionId}-${groupIndex}`} className={cn(ui.card, 'min-w-0 p-3')}>
                      <div className="mb-1 flex min-w-0 items-center gap-1">
                        <h3 id={`${sectionId}-${groupIndex}`} className={cn(ui.body, 'min-w-0 font-bold')}>{group.title}</h3>
                        <FormInfoPopover accessibilityLabel={`Informações sobre ${group.title.toLowerCase()}`}
                          content={group.description} textClassName={ui.body} />
                      </div>
                      {group.options.map(([key, label]) => LINKED_PERMISSION_HELP[key] ? (
                        <div key={key} className="flex max-w-full items-center gap-1">
                          <Checkbox color="yellow" label={label} checked={editor.draft.includes(key)} disabled={editor.saving}
                            onChange={event => editor.toggle(key, event.currentTarget.checked)}
                            className="w-fit min-w-0 max-w-full"
                            classNames={{ body: 'min-h-12 min-w-0 items-center', label: cn(ui.body, 'max-w-[280px] py-2'), input: ui.focusRing }} />
                          <FormInfoPopover accessibilityLabel={`Informações sobre ${label.toLowerCase()}`}
                            content={LINKED_PERMISSION_HELP[key]!} textClassName={ui.body} />
                        </div>
                      ) : (
                        <Checkbox key={key} color="yellow" label={label} checked={editor.draft.includes(key)} disabled={editor.saving}
                          onChange={event => editor.toggle(key, event.currentTarget.checked)}
                          classNames={{ body: 'min-h-12 items-center', label: cn(ui.body, 'py-2'), input: ui.focusRing }} />
                      ))}
                    </fieldset>
                  ))}
                </DrawerBody>
                {editor.error && <p role="alert" className={ui.errorText}>{editor.error}</p>}
                <div className={cn(ui.surfaceFill, 'mt-auto flex flex-wrap justify-end gap-2 py-2')}>
                  <button type="submit" disabled={editor.saving || !editor.changed}
                    className={cn(ui.primaryButton, ui.primaryButtonText, ui.focusRing, 'min-h-12 px-4 disabled:opacity-50')}>
                    {editor.saving ? 'Salvando…' : 'Salvar permissões'}
                  </button>
                </div>
              </form>
            </SafeAreaView>
          </MantineProvider>
        </DrawerContent>
      </Drawer>
    </div>
  );
}
