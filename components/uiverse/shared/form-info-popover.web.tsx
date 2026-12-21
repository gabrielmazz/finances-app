import { MantineProvider, Popover } from '@mantine/core';
import { Info } from 'lucide-react';
import { LUMUS_CLASS_NAMES as ui, LUMUS_OVERLAY_Z_INDEX } from '@/design-system/tokens';
import { cn } from '@/lib/utils';

type FormInfoPopoverProps = {
	accessibilityLabel: string;
	content: string;
	textClassName: string;
};

export default function FormInfoPopover({ accessibilityLabel, content, textClassName }: FormInfoPopoverProps) {
	return (
		<MantineProvider withCssVariables={false} withGlobalClasses={false}>
			<Popover
				position="bottom"
				offset={4}
				withinPortal
				zIndex={LUMUS_OVERLAY_Z_INDEX.webDropdown}
				middlewares={{ flip: true, shift: true }}
			>
				<Popover.Target>
					<button
						type="button"
						aria-label={accessibilityLabel}
						className="flex h-5 w-5 shrink-0 items-center justify-center rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-lumus-focus"
					>
						<Info aria-hidden size={16} className={ui.helper} />
					</button>
				</Popover.Target>
				<Popover.Dropdown className={cn(ui.surface, 'max-w-[260px] rounded-xl px-3 py-3 shadow-lg')}>
					<p className={cn(textClassName, 'm-0 text-xs leading-5')}>{content}</p>
				</Popover.Dropdown>
			</Popover>
		</MantineProvider>
	);
}
