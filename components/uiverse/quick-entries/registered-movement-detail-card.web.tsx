import React from 'react';
import MovementDetailCard from '@/components/web/dashboard/movement-detail-card';

export default function RegisteredMovementDetailCard({ colors, children }: {
  colors: readonly [string, string, string];
  children: React.ReactNode;
}) {
  return (
    <MovementDetailCard visible color1={colors[0]} color2={colors[1]} color3={colors[2]}>
      {children}
    </MovementDetailCard>
  );
}
