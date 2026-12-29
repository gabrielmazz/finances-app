import React from 'react';
import { RegisteredNativeGradient } from './registered-movement-native';

export default function RegisteredMovementDetailCard({ colors, children }: {
  colors: readonly [string, string, string];
  children: React.ReactNode;
}) {
  return <RegisteredNativeGradient variant="detail" colors={[colors[0], colors[2]]}>{children}</RegisteredNativeGradient>;
}
