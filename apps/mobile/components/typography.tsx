import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { Text, type TextProps } from 'react-native';

/** Type scale from the design brief (§3): Inter, tabular figures for times. */
const variants = cva('font-inter text-foreground', {
  variants: {
    variant: {
      display: 'font-inter-bold text-[34px] leading-[40px] tracking-tight',
      title: 'font-inter-semibold text-[28px] leading-[34px] tracking-tight',
      headline: 'font-inter-semibold text-xl leading-6',
      cardTitle: 'font-inter-semibold text-[17px] leading-[22px]',
      body: 'text-base leading-6 text-foreground/85',
      meta: 'font-inter-medium text-sm leading-5 text-foreground/50',
      caption: 'font-inter-semibold text-xs leading-4 tracking-wide text-foreground/50',
    },
  },
  defaultVariants: { variant: 'body' },
});

export type TVariant = NonNullable<VariantProps<typeof variants>['variant']>;

/**
 * How far text may grow with the phone's text size (Dynamic Type / font scale). Reading
 * text grows the most; titles less, so a screen still shows content; text inside
 * fixed-size controls least, so tab bars, chips and pills keep their shape.
 */
export const TEXT_SCALE = { body: 2, title: 1.5, label: 1.4, control: 1.2 } as const;

const VARIANT_SCALE: Record<TVariant, number> = {
  display: TEXT_SCALE.title,
  title: TEXT_SCALE.title,
  headline: TEXT_SCALE.title,
  cardTitle: TEXT_SCALE.body,
  body: TEXT_SCALE.body,
  meta: TEXT_SCALE.body,
  caption: TEXT_SCALE.label,
};

export function T({ variant, className, style, ...props }: TextProps & { variant?: TVariant; className?: string }) {
  return (
    <Text
      className={cn(variants({ variant }), className)}
      style={[{ fontVariant: ['tabular-nums'] }, style]}
      maxFontSizeMultiplier={VARIANT_SCALE[variant ?? 'body']}
      {...props}
    />
  );
}
