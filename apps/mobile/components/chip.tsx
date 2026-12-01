import { TEXT_SCALE } from '@/components/typography';
import { Badge } from '@/components/ui/badge';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { useTokens } from '@/lib/use-tokens';
import type { LucideIcon } from 'lucide-react-native';
import * as React from 'react';

/** React Native Reusables `Badge` in the LifeCache chip styles. */
const KINDS = {
  evidence: { box: 'bg-white/[0.08]', text: 'text-foreground/80' },
  inferred: { box: 'bg-accent/15', text: 'text-accent' },
  conflict: { box: 'bg-conflict/15', text: 'text-conflict' },
  ok: { box: 'bg-ok/15', text: 'text-ok' },
  neutral: { box: 'bg-white/[0.06]', text: 'text-foreground/50' },
} as const;

export type ChipKind = keyof typeof KINDS;

export function Chip({ kind = 'neutral', label, icon: Icon, className }: { kind?: ChipKind; label: string; icon?: LucideIcon; className?: string }) {
  const t = useTokens();
  const iconColour = kind === 'inferred' ? t.accent : kind === 'conflict' ? t.conflict : kind === 'ok' ? t.ok : t.ink3;
  return (
    <Badge className={cn('h-[22px] gap-1 self-start border-transparent px-2.5 py-0', KINDS[kind].box, className)}>
      {Icon ? <Icon size={11} color={iconColour} strokeWidth={2.4} /> : null}
      <Text maxFontSizeMultiplier={TEXT_SCALE.label} className={cn('font-normal font-inter-semibold text-[11.5px] tracking-wide', KINDS[kind].text)}>{label}</Text>
    </Badge>
  );
}
