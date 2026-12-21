import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { Slot } from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { View } from 'react-native';

const badgeVariants = cva(
  'shrink-0 flex-row items-center justify-center gap-1 self-start overflow-hidden rounded-full px-[9px] py-1',
  {
    variants: {
      variant: {
        default: 'bg-primary',
        warning: 'bg-cream',
        destructive: 'bg-rose',
        success: 'bg-mint',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

const badgeTextVariants = cva('font-label text-[13px]', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      warning: 'text-amber',
      destructive: 'text-destructive',
      success: 'text-green',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

type BadgeProps = React.ComponentProps<typeof View> &
  React.RefAttributes<View> & {
    asChild?: boolean;
  } & VariantProps<typeof badgeVariants>;

function Badge({ className, variant, asChild, ...props }: BadgeProps) {
  const Component = asChild ? Slot : View;
  return (
    <TextClassContext.Provider value={badgeTextVariants({ variant })}>
      <Component className={cn(badgeVariants({ variant }), className)} {...props} />
    </TextClassContext.Provider>
  );
}

export { Badge, badgeTextVariants, badgeVariants };
export type { BadgeProps };
