import { TextClassContext, TextLinesContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import { ActivityIndicator, Pressable } from 'react-native';

const buttonVariants = cva(
  'group shrink-0 flex-row items-center justify-center active:scale-[0.97]',
  {
    variants: {
      variant: {
        default: 'bg-primary',
        destructive: 'border border-[#F1C7C2] bg-card',
        outline: 'border border-input bg-card',
        secondary: 'border border-input bg-secondary',
        ghost: 'active:bg-muted',
        link: '',
      },
      size: {
        lg: 'min-h-[52px] gap-2 rounded-2xl px-5',
        default: 'min-h-[52px] gap-2 rounded-2xl px-5',
        md: 'min-h-11 gap-1.5 rounded-[14px] px-4',
        sm: 'min-h-9 gap-1.5 rounded-xl px-3',
        // boxShadow (shadow-*) is drawn with a blur and doubled the first frame's draw time; elevation is Android's native shadow.
        fab: 'min-h-14 gap-2 rounded-2xl px-5 [elevation:6]',
        icon: 'size-11 rounded-full border border-border bg-card px-0',
      },
    },
    compoundVariants: [{ variant: 'link', className: 'min-h-0 px-0' }],
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

const buttonTextVariants = cva('font-label shrink', {
  variants: {
    size: {
      lg: 'text-base leading-5',
      default: 'text-base leading-5',
      md: 'text-[15px] leading-5',
      sm: 'text-sm leading-[18px]',
      fab: 'text-base leading-5',
      icon: '',
    },
    variant: {
      default: 'text-primary-foreground',
      destructive: 'text-destructive',
      outline: 'text-foreground',
      secondary: 'text-secondary-foreground',
      ghost: 'text-foreground',
      link: 'text-blue',
    },
  },
  compoundVariants: [{ variant: 'link', className: 'text-[15px] leading-5' }],
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

type ButtonProps = React.ComponentProps<typeof Pressable> &
  React.RefAttributes<typeof Pressable> &
  VariantProps<typeof buttonVariants> & { busy?: boolean };

function Button({ className, variant, size, busy, children, ...props }: ButtonProps) {
  const disabled = props.disabled || busy;
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant, size })}>
      <TextLinesContext.Provider value={1}>
        <Pressable
          role='button'
          android_ripple={{ color: '#80808044' }}
          hitSlop={variant === 'link' ? 8 : undefined}
          {...props}
          disabled={disabled}
          accessibilityState={{ disabled: !!disabled, busy: !!busy }}
          className={cn(
            props.disabled && 'opacity-50',
            buttonVariants({ variant, size }),
            className
          )}
        >
          {busy ? (
            <ActivityIndicator
              colorClassName={
                variant && variant !== 'default' ? 'accent-foreground' : 'accent-white'
              }
            />
          ) : (
            children
          )}
        </Pressable>
      </TextLinesContext.Provider>
    </TextClassContext.Provider>
  );
}

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };
