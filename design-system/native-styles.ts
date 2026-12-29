import type { ViewStyle, ImageStyle } from 'react-native';
import { LUMUS_LAYOUT_TOKENS } from './tokens';

export const BANK_ADJUSTMENT_HERO_IMAGE_STYLE: ImageStyle = { position: 'absolute', width: '100%', height: '100%', top: 0, left: 0 };

/**
 * Props required by third-party native APIs that do not accept NativeWind.
 * Every entry must also be described in style-exceptions.json.
 */
export const NATIVE_LIBRARY_STYLES = {
	notifierContainer: {
		zIndex: 70,
		elevation: 70,
	} satisfies ViewStyle,
	calendarModalBodyContent: {
		alignItems: 'stretch',
		flexGrow: 0,
		flexShrink: 0,
		flexBasis: 'auto',
		paddingBottom: 24,
	} satisfies ViewStyle,
} as const;

/** Shared native banner/sheet geometry; viewport and safe area are runtime values. */
export function getMobileFormGeometry(windowHeight: number, topInset: number) {
  const heroHeight = Math.max(windowHeight * LUMUS_LAYOUT_TOKENS.heroViewportRatio, LUMUS_LAYOUT_TOKENS.heroMinimumHeight) + topInset;
  return { heroHeight, sheetTop: heroHeight - 64, topPadding: topInset + 24 };
}

/** Native LinearGradient geometry matches the bank movement timeline. */
export const NATIVE_MOVEMENT_GRADIENT_STYLES = {
  icon: { width: 44, height: 44, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexShrink: 0 } satisfies ViewStyle,
  detail: { marginTop: 10, borderRadius: 20, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 14, alignSelf: 'stretch' } satisfies ViewStyle,
} as const;

/** Same inline action geometry as the native bank movement details. */
export const NATIVE_MOVEMENT_ACTION_STYLE = { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, minHeight: LUMUS_LAYOUT_TOKENS.minimumTouchTarget } satisfies ViewStyle;
