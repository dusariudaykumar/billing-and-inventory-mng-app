import { lineBreakMark } from '@/format';
import { spokenText } from '@/lib/plain-text';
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
        title: 'font-display text-foreground text-[30px] leading-[44px] tracking-[-0.6px]',
        heading: 'font-display text-foreground text-[21px] leading-[31px] tracking-[-0.2px]',
        label: 'font-label text-foreground leading-6',
        hint: 'text-muted-foreground text-sm leading-5',
        link: 'font-label text-blue text-[15px]',
        amount: 'font-display text-foreground text-[17px] leading-[25px] tabular-nums',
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

const TextClassContext = React.createContext<string | undefined>(undefined);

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
  const Component = asChild ? Slot : RNText;
  // With enablePreparedTextLayout a cut line exposes only its cut text; a code such as an invoice number holds hidden break marks.
  const spoken = spokenText(props.children, !!props.numberOfLines, lineBreakMark);
  return (
    <Component
      className={cn(textVariants({ variant }), textClass, className)}
      role={variant ? ROLE[variant] : undefined}
      aria-level={variant ? ARIA_LEVEL[variant] : undefined}
      accessibilityLabel={spoken}
      {...props}
    />
  );
}

export { Text, TextClassContext };
