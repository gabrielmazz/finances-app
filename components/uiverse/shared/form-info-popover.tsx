import { Popover, PopoverBackdrop, PopoverBody, PopoverContent } from '@/components/ui/popover';
import { Text } from '@/components/ui/text';
import { Icon } from '@/components/ui/icon';
import { Info } from 'lucide-react-native';
import { Pressable } from 'react-native';

type FormInfoPopoverProps = {
	accessibilityLabel: string;
	content: string;
	textClassName: string;
};

export default function FormInfoPopover({
	accessibilityLabel,
	content,
	textClassName,
}: FormInfoPopoverProps) {
	return (
		<Popover
			placement="bottom"
			size="md"
			offset={4}
			shouldFlip
			focusScope={false}
			trapFocus={false}
			trigger={triggerProps => (
				<Pressable
					{...triggerProps}
					className="h-5 w-5 items-center justify-center web:outline-none web:focus-visible:ring-2 web:focus-visible:ring-lumus-focus"
					hitSlop={12}
					accessibilityRole="button"
					accessibilityLabel={accessibilityLabel}
				>
					<Icon as={Info} size="sm" className="text-muted-foreground" />
				</Pressable>
			)}
		>
			<PopoverBackdrop className="bg-transparent" />
			<PopoverContent className="max-w-[260px]">
				<PopoverBody className="px-3 py-3">
					<Text className={`${textClassName} text-xs leading-5`}>{content}</Text>
				</PopoverBody>
			</PopoverContent>
		</Popover>
	);
}
