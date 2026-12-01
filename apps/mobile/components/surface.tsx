import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import * as React from 'react';
import type { View } from 'react-native';

/**
 * React Native Reusables `Card`, restyled as a Luma surface (24 px radius,
 * barely-there fill, hairline border, no shadow) in the three LifeCache states:
 * evidence (solid), inferred (dashed violet) and conflict (amber).
 */
const STYLES = {
  evidence: 'border bg-white/[0.04] border-white/[0.06]',
  // Android draws dashes cleanly only at whole-number widths.
  inferred: 'bg-accent/[0.04] border-[1.5px] android:border-2 border-dashed border-accent/50',
  conflict: 'bg-conflict/[0.08] border border-conflict/50',
  plain: 'border bg-white/[0.04] border-white/[0.06]',
} as const;

export type SurfaceKind = keyof typeof STYLES;

export function Surface({
  kind = 'plain',
  className,
  ...props
}: React.ComponentProps<typeof View> & { kind?: SurfaceKind; className?: string }) {
  return <Card className={cn('gap-0 rounded-card py-0 shadow-none', STYLES[kind], className)} {...props} />;
}
