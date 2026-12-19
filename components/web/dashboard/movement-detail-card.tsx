import React from 'react';
import { View } from 'react-native';

import AnimatedContent from '@/components/web/motion/AnimatedContent';
import Grainient from '@/components/web/visuals/Grainient';
import { WEB_DASHBOARD_CLASS_NAMES } from '@/design-system/web-dashboard';

type MovementDetailCardProps = {
	children: React.ReactNode;
	visible: boolean;
	color1: string;
	color2: string;
	color3: string;
	onDisappearanceComplete?: () => void;
};

export default function MovementDetailCard({
	children,
	visible,
	color1,
	color2,
	color3,
	onDisappearanceComplete,
}: MovementDetailCardProps) {
	return (
		<AnimatedContent
			trigger="mount"
			visible={visible}
			distance={18}
			duration={0.36}
			disappearDuration={0.28}
			disappearScale={1}
			ease="power3.out"
			initialOpacity={0}
			animateOpacity
			scale={1}
			className={WEB_DASHBOARD_CLASS_NAMES.movementDetailAnimation}
			onDisappearanceComplete={onDisappearanceComplete}
		>
			<View className={WEB_DASHBOARD_CLASS_NAMES.movementDetail}>
				<View
					pointerEvents="none"
					className={WEB_DASHBOARD_CLASS_NAMES.movementDetailGrainient}
				>
					<Grainient
						className="movement-detail-grainient"
						timeSpeed={0.1}
						warpStrength={0.8}
						warpFrequency={3.5}
						warpSpeed={1.6}
						warpAmplitude={90}
						blendSoftness={0.2}
						grainAmount={0.06}
						grainScale={3}
						grainAnimated
						contrast={1.12}
						zoom={1.05}
						color1={color1}
						color2={color2}
						color3={color3}
					/>
				</View>
				<View className={WEB_DASHBOARD_CLASS_NAMES.movementDetailContent}>{children}</View>
			</View>
		</AnimatedContent>
	);
}
