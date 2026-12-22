import { TextClassContext } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { cva, type VariantProps } from 'class-variance-authority';
import { ActivityIndicator, Pressable, View } from 'react-native';

const buttonVariants = cva(
  'group shrink-0 flex-row items-center justify-center gap-2 rounded-2xl px-4 active:scale-[0.97]',
  {
    variants: {
      variant: {
        default: 'bg-primary',
        destructive: 'border border-destructive/30 bg-card',
        outline: 'border border-input bg-card',
        secondary: 'border border-input bg-secondary',
        ghost: 'active:bg-muted',
        link: 'px-0',
      },
      size: {
        default: 'min-h-[54px]',
        sm: 'min-h-11',
        // boxShadow (shadow-*) is drawn with a blur and doubled the first frame's draw time; elevation is Android's native shadow.
        fab: 'min-h-14 [elevation:6]',
        icon: 'size-12 rounded-full border border-border bg-card px-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

const buttonTextVariants = cva('font-label shrink-0', {
  variants: {
    size: {
      default: 'text-base',
      sm: 'text-sm',
      fab: 'text-base',
      icon: 'text-base',
    },
    variant: {
      default: 'text-primary-foreground',
      destructive: 'text-destructive',
      outline: 'text-foreground',
      secondary: 'text-secondary-foreground',
      ghost: 'text-foreground',
      link: 'text-blue text-[15px]',
    },
  },
  defaultVariants: {
    size: 'default',
    variant: 'default',
  },
});

type ButtonProps = React.ComponentProps<typeof Pressable> &
  React.RefAttributes<typeof Pressable> &
  VariantProps<typeof buttonVariants> & { busy?: boolean };

function Button({ className, variant, size, busy, children, ...props }: ButtonProps) {
  const disabled = props.disabled || busy;
  return (
    <TextClassContext.Provider value={buttonTextVariants({ variant, size })}>
      <Pressable
        role='button'
        // The ripple is clipped to the rounded corners only when the view that owns it hides its overflow.
        android_ripple={{ color: '#80808044', borderless: false, foreground: true }}
        {...props}
        disabled={disabled}
        accessibilityState={{ disabled: !!disabled, busy: !!busy }}
        className={cn(
          props.disabled && 'opacity-50',
          buttonVariants({ variant, size }),
          'overflow-hidden',
          className
        )}
      >
        {busy ? (
          // The hidden label keeps the button's width and its spoken name while the spinner shows.
          <>
            <View className='flex-row items-center justify-center gap-2 opacity-0'>
              {typeof children === 'function' ? null : children}
            </View>
            <View className='absolute inset-0 items-center justify-center'>
              <ActivityIndicator
                colorClassName={variant && variant !== 'default' ? 'accent-foreground' : 'accent-primary-foreground'}
              />
            </View>
          </>
        ) : (
          children
        )}
      </Pressable>
    </TextClassContext.Provider>
  );
}

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };
