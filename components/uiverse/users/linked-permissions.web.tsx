import { Checkbox, Drawer, MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import { useAppTheme } from '@/contexts/ThemeContext';
import { LUMUS_CLASS_NAMES as ui } from '@/design-system/tokens';
import { LINKED_PERMISSION_GROUPS, LINKED_PERMISSION_HELP } from '@/domain/linkedPermissions';
import type { LinkedRelationship } from '@/firebase/relationships';
import { useLinkedPermissionsEditor } from '@/hooks/useLinkedPermissionsEditor';
import { cn } from '@/lib/utils';
import FormInfoPopover from '@/components/uiverse/shared/form-info-popover';

export default function LinkedPermissions({ uid, person }: { uid: string; person: LinkedRelationship }) {
  const editor = useLinkedPermissionsEditor(uid, person);
  const { themeMode } = useAppTheme();
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className={ui.body}>{person.name}</span>
      <button type="button" onClick={editor.open} aria-label={`Permissões de ${person.name}`}
        className={cn(ui.secondaryButton, ui.focusRing, ui.body, 'min-h-12 px-4')}>
        Permissões
      </button>
      {editor.saved && <p role="status" className={cn(ui.helper, 'w-full')}>Permissões salvas.</p>}
      <MantineProvider forceColorScheme={themeMode}>
        <Drawer position="right" offset={8} radius="md" size="md" opened={editor.opened} onClose={editor.close}
          closeButtonProps={{ 'aria-label': 'Fechar permissões', disabled: editor.saving }}
          title={`Permissões de ${person.name}`} classNames={{ title: cn(ui.body, 'font-bold'), content: ui.surfaceFill, header: ui.surfaceFill }}>
          <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void editor.save(); }}>
            <p className={ui.helper}>Escolha o que esta pessoa pode fazer nas suas contas.</p>
            {LINKED_PERMISSION_GROUPS.map(group => (
              <fieldset key={group.title} className={cn(ui.card, 'min-w-0 px-3 pb-2')}>
                <legend className={cn(ui.body, 'px-1 font-bold')}>{group.title}</legend>
                <p className={cn(ui.helper, 'mb-2')}>{group.description}</p>
                {group.options.map(([key, label]) => LINKED_PERMISSION_HELP[key] ? (
                  <div key={key} className="flex max-w-full items-center gap-1">
                    <Checkbox color="yellow" label={label} checked={editor.draft.includes(key)} disabled={editor.saving}
                      onChange={event => editor.toggle(key, event.currentTarget.checked)}
                      className="w-fit max-w-full"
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
            {editor.error && <p role="alert" className={ui.errorText}>{editor.error}</p>}
            <div className={cn(ui.surfaceFill, 'sticky bottom-0 flex flex-wrap justify-end gap-2 py-2')}>
              <button type="button" onClick={editor.close} disabled={editor.saving}
                className={cn(ui.secondaryButton, ui.focusRing, ui.body, 'px-4')}>Fechar</button>
              <button type="submit" disabled={editor.saving || !editor.changed}
                className={cn(ui.primaryButton, ui.primaryButtonText, ui.focusRing, 'px-4 disabled:opacity-50')}>
                {editor.saving ? 'Salvando…' : 'Salvar permissões'}
              </button>
            </div>
          </form>
        </Drawer>
      </MantineProvider>
    </div>
  );
}
