import { cn } from '@/lib/utils';
import { Slot } from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';
import { Platform, Text as RNText, type Role } from 'react-native';

const textVariants = cva(
  cn(
    'font-body text-body text-base leading-[22px]',
    Platform.select({
      web: 'select-text',
    })
  ),
  {
    variants: {
      variant: {
        default: '',
        hero: 'font-display text-foreground text-[44px] leading-[52px] tracking-[-0.9px] tabular-nums',
        title: 'font-display text-foreground text-[30px] leading-[34px] tracking-[-0.6px]',
        subject: 'font-display text-foreground text-[24px] leading-[30px] tracking-[-0.3px]',
        heading: 'font-display text-foreground text-[21px] leading-[26px] tracking-[-0.2px]',
        figure: 'font-display text-foreground text-[28px] leading-[34px] tracking-[-0.5px] tabular-nums',
        section: 'font-label text-foreground text-[17px] leading-[22px]',
        label: 'font-label text-foreground leading-[22px]',
        hint: 'text-muted-foreground text-sm leading-5',
        caption: 'font-label text-muted-foreground text-[13px] leading-[18px]',
        link: 'font-label text-blue text-[15px] leading-5',
        amount: 'font-display text-foreground text-[17px] leading-[22px] tabular-nums',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

type TextVariantProps = VariantProps<typeof textVariants>;

type TextVariant = NonNullable<TextVariantProps['variant']>;

const ROLE: Partial<Record<TextVariant, Role>> = {
  title: 'heading',
  heading: 'heading',
};

const ARIA_LEVEL: Partial<Record<TextVariant, string>> = {
  title: '1',
  heading: '2',
};

// A money figure stays on one line and shrinks instead of wrapping or cutting digits.
const FIT_ONE_LINE: Partial<Record<TextVariant, { minimumFontScale: number }>> = {
  hero: { minimumFontScale: 0.6 },
  figure: { minimumFontScale: 0.7 },
};

const TextClassContext = React.createContext<string | undefined>(undefined);
// Buttons and pills set 1 so their labels never wrap.
const TextLinesContext = React.createContext<number | undefined>(undefined);

function Text({
  className,
  asChild = false,
  variant = 'default',
  ...props
}: React.ComponentProps<typeof RNText> &
  React.RefAttributes<typeof RNText> &
  TextVariantProps & {
    asChild?: boolean;
  }) {
  const textClass = React.useContext(TextClassContext);
  const lines = React.useContext(TextLinesContext);
  const Component = asChild ? Slot : RNText;
  const fit = variant ? FIT_ONE_LINE[variant] : undefined;
  return (
    <Component
      className={cn(textVariants({ variant }), textClass, className)}
      role={variant ? ROLE[variant] : undefined}
      aria-level={variant ? ARIA_LEVEL[variant] : undefined}
      numberOfLines={fit ? 1 : lines}
      adjustsFontSizeToFit={!!fit}
      minimumFontScale={fit?.minimumFontScale}
      {...props}
    />
  );
}

export { Text, TextClassContext, TextLinesContext };
