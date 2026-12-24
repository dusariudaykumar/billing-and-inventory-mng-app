import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import type { InvoiceStatus } from '@/data/types';
import { initials, money, unitLabel } from '@/format';
import { cn } from '@/lib/utils';
import { useFontScale } from '@/ui/font-scale';
import { Badge } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { PaymentStatus } from '@/ui/payment-status';
import { motion } from '@/ui/motion';
import { Tile } from '@/ui/list';
import { useToastAboveControl } from '@/ui/toaster';
import {
  exactQuantity,
  stockAfter,
  type BillMode,
  type Line,
} from './draft';
import { withUnit } from './line-edits';

export const steps = ['Items', 'Customer', 'Invoice'];

export type Measurable = Pick<
  React.ComponentRef<typeof View>,
  'measureInWindow'
>;

function StepSegment({
  filled,
  label,
  current,
  onWrap,
}: {
  filled: boolean;
  label: string;
  current: boolean;
  onWrap: () => void;
}) {
  const fill = useAnimatedStyle(() => ({
    width: withTiming(filled ? '100%' : '0%', { duration: motion.progress }),
  }));
  return (
    <View className='flex-1 gap-1.5'>
      <View className='bg-border h-1 overflow-hidden rounded-sm'>
        <Animated.View className='bg-foreground h-1' style={fill} />
      </View>
      <Text
        variant='hint'
        className={cn('text-[13px]', current && 'font-label text-foreground')}
        onTextLayout={(event) => {
          if (event.nativeEvent.lines.length > 1) onWrap();
        }}
      >
        {label}
      </Text>
    </View>
  );
}

export function StepBar({ step }: { step: number }) {
  // All labels drop their numbers when one does not fit; a bare word may wrap but is never cut.
  // A new font size or screen width tries the numbers again.
  const { width } = useWindowDimensions();
  const fontScale = useFontScale();
  const size = width + ' ' + fontScale;
  const [unnumberedAt, setUnnumberedAt] = useState<string | null>(null);
  const numbered = unnumberedAt !== size;
  return (
    <View className='flex-row items-start gap-1.5'>
      {steps.map((label, index) => (
        <StepSegment
          key={label}
          label={numbered ? `${index + 1}.\u00a0${label}` : label}
          onWrap={() => setUnnumberedAt(size)}
          filled={index <= step}
          current={index === step}
        />
      ))}
    </View>
  );
}

// No exiting animation: a view kept alive after React removes it crashed the list on Android.
export function RollingText({
  value,
  className,
  variant,
}: {
  value: string;
  className?: string;
  variant?: 'title' | 'label';
}) {
  return (
    <View className='overflow-hidden'>
      <Animated.View key={value} entering={FadeInDown.duration(motion.roll)}>
        <Text variant={variant} className={className}>
          {value}
        </Text>
      </Animated.View>
    </View>
  );
}

// Shrinks the row to nothing, then reports it gone, so the line leaves state only after the rows below have slid up.
export function CollapsingRow({
  leaving,
  onGone,
  children,
}: {
  leaving: boolean;
  onGone: () => void;
  children: ReactNode;
}) {
  const height = useSharedValue(0);
  const progress = useSharedValue(1);
  const gone = useLatest(onGone);
  const finish = useCallback(() => gone.current(), [gone]);
  useEffect(() => {
    if (!leaving) return;
    progress.value = withTiming(
      0,
      { duration: motion.collapse },
      (finished) => {
        if (finished) scheduleOnRN(finish);
      }
    );
  }, [leaving, progress, finish]);
  const collapse = useAnimatedStyle(() =>
    progress.value < 1
      ? { height: height.value * progress.value, opacity: progress.value }
      : {}
  );
  return (
    <Animated.View
      className='overflow-hidden'
      style={collapse}
      pointerEvents={leaving ? 'none' : 'auto'}
    >
      <View
        onLayout={(event) => {
          if (!leaving) height.value = event.nativeEvent.layout.height;
        }}
      >
        {children}
      </View>
    </Animated.View>
  );
}

// Hold-to-repeat and animation callbacks fire later, so they read the newest value, not the one from their render.
export function useLatest<T>(value: T) {
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}

/** The returned function never changes but runs the newest callback, so a memoized row it is passed to skips re-rendering. */
export function useStableCallback<Args extends unknown[]>(
  callback: (...args: Args) => void
) {
  const latest = useLatest(callback);
  return useCallback((...args: Args) => latest.current(...args), [latest]);
}

/** `onStep` returns whether the value changed, so a tap at the limit makes no tick. */
function HoldButton({
  label,
  icon,
  disabled,
  onStep,
  onTap = onStep,
}: {
  label: string;
  icon: ReactNode;
  disabled?: boolean;
  onStep: () => boolean;
  /** Set when a tap does more than one repeat of a hold. */
  onTap?: () => boolean;
}) {
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const latest = useLatest(onStep);
  useEffect(() => () => clearInterval(timer.current), []);
  useEffect(() => {
    if (disabled) clearInterval(timer.current);
  }, [disabled]);
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      // Not `disabled`: a disabled button passes the tap on to the row, which opens the line sheet.
      hitSlop={6}
      onPress={() => {
        if (onTap()) void Haptics.selectionAsync();
      }}
      onLongPress={() => {
        if (disabled) return;
        timer.current = setInterval(() => latest.current(), 90);
      }}
      onPressOut={() => clearInterval(timer.current)}
      className={cn(
        'size-11 items-center justify-center active:scale-90',
        disabled && 'opacity-40'
      )}
    >
      {icon}
    </Pressable>
  );
}

export function Stepper({
  value,
  onChange,
  onRemove,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  /** Lets a tap on minus at 1 remove the line; a hold still stops at 1. */
  onRemove?: () => void;
  label: string;
}) {
  const latest = useLatest(value);
  function stepDown() {
    if (latest.current <= 1) return false;
    onChange(latest.current - 1);
    return true;
  }
  return (
    <View
      // A tap that misses both buttons stops here; the row under it would open the line sheet.
      onStartShouldSetResponder={() => true}
      className='border-input bg-card flex-row items-center overflow-hidden rounded-[14px] border'
    >
      <HoldButton
        label={(value <= 1 && onRemove ? 'Remove ' : 'Fewer ') + label}
        icon={<Icon as={Minus} />}
        disabled={value <= 1 && !onRemove}
        onStep={stepDown}
        onTap={() => {
          if (stepDown()) return true;
          onRemove?.();
          return !!onRemove;
        }}
      />
      <View className='min-w-[34px] items-center'>
        <RollingText
          value={String(value)}
          variant='label'
          className='tabular-nums'
        />
      </View>
      <HoldButton
        label={'More ' + label}
        icon={<Icon as={Plus} />}
        onStep={() => {
          onChange(latest.current + 1);
          return true;
        }}
      />
    </View>
  );
}

const statusBadge = {
  Paid: { variant: 'success', text: 'text-green' },
  'Partially Paid': { variant: 'warning', text: 'text-orange' },
  Unpaid: { variant: 'destructive', text: 'text-red' },
} as const;

export function StatusChip({
  status,
  className,
}: {
  status: InvoiceStatus;
  className?: string;
}) {
  const { variant, text } = statusBadge[status];
  return (
    <Badge
      variant={variant}
      className={cn(
        status === 'Partially Paid' && 'bg-peach',
        // The design puts the Paid pill on the mint result card, so it needs its own fill.
        status === 'Paid' && 'bg-card border-green/25 border',
        className
      )}
    >
      <PaymentStatus
        status={status}
        className={cn('font-label text-[13px] leading-[18px]', text)}
      />
    </Badge>
  );
}

const customLineChips = { custom: 'Custom item', service: 'Service' };

/** The name, with a Custom item or Service chip always on its own row under it. */
export function LineName({ line }: { line: Line }) {
  const name = (
    <Text variant='label' textBreakStrategy='balanced'>
      {line.name}
    </Text>
  );
  if (line.kind === 'stock') return name;
  return (
    <View className='items-start gap-1'>
      {name}
      <Chip label={customLineChips[line.kind]} />
    </View>
  );
}

export function Chip({ label }: { label: string }) {
  return (
    <Badge className='bg-muted'>
      <Text className='font-label text-body text-[13px]'>{label}</Text>
    </Badge>
  );
}

export function Initials({ name }: { name: string }) {
  return (
    <Tile className='rounded-full'>
      <Text variant='label'>{initials(name)}</Text>
    </Tile>
  );
}

export function formatPhone(phone: string) {
  return /^\d{10}$/.test(phone)
    ? phone.slice(0, 5) + ' ' + phone.slice(5)
    : phone;
}

// A button label stays on one line at full size: when the amount does not fit beside the words, only the words show.
export function LabelWithAmount({
  words,
  amount,
  onAmountHidden,
}: {
  words: string;
  amount: string;
  onAmountHidden?: (amount: string) => void;
}) {
  return (
    <AmountLabel
      key={words + amount}
      words={words}
      amount={amount}
      onAmountHidden={onAmountHidden}
    />
  );
}

function AmountLabel({
  words,
  amount,
  onAmountHidden,
}: {
  words: string;
  amount: string;
  onAmountHidden?: (amount: string) => void;
}) {
  const [fits, setFits] = useState(true);
  return (
    <Text
      className='shrink'
      onTextLayout={(event) => {
        if (fits && event.nativeEvent.lines.length > 1) {
          setFits(false);
          onAmountHidden?.(amount);
        }
      }}
    >
      {fits ? `${words} · ${amount}` : words}
    </Text>
  );
}

export function BottomBar({
  compact,
  children,
}: {
  compact?: boolean;
  children: ReactNode;
}) {
  const placeToastAbove = useToastAboveControl();
  return (
    <View
      onLayout={placeToastAbove}
      className={cn(
        'border-border bg-card gap-2 border-t',
        compact ? 'px-4 py-2' : 'p-4 pb-3'
      )}
    >
      {children}
    </View>
  );
}

export function useDebounced(value: string, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Stock on hand with its unit; below zero it says how many are short, as on Home and Stock. */
export function stockCountText(quantity: number, units: string) {
  const unit = unitLabel(units);
  const count = countText(Math.abs(quantity));
  const counted = unit ? `${count}\u00a0${unit}` : count;
  return quantity < 0 ? `${counted} short` : `${counted} in stock`;
}

/** "1 pcs short after this bill." when the line takes more than the stock has, else null. */
export function shortageText(line: Line, mode: BillMode) {
  const after = line.kind === 'stock' ? stockAfter(line, mode) : null;
  return after !== null && after < 0
    ? stockCountText(after, line.units) + ' after this\u00a0bill.'
    : null;
}

export function countText(count: number) {
  const exact = exactQuantity(count);
  return exact < 0 ? '\u2212' + -exact : String(exact);
}

/** Price times quantity; at large text it may break after the "×", never inside a number. */
export function rateText(line: Line) {
  const quantity = withUnit(countText(line.quantity), unitLabel(line.units));
  return `${money(line.price / 100)}\u00a0× ${quantity}`;
}

/** "first · second" while both fit on one line; otherwise the second moves to its own line, uncut. */
export function WrapPair({
  first,
  second,
  className,
  centered,
  hint,
}: {
  first: ReactNode;
  second: ReactNode;
  className?: string;
  centered?: boolean;
  hint?: boolean;
}) {
  const [wrapped, setWrapped] = useState(false);
  return (
    <View
      className={cn(
        'flex-row flex-wrap items-baseline',
        centered && 'justify-center',
        className
      )}
    >
      {first}
      <View
        onLayout={(event) => {
          if (event.nativeEvent.layout.y > 2) setWrapped(true);
        }}
        // Once wrapped, the second part keeps its own full-width line, so the two never touch.
        className={cn(
          'flex-row',
          wrapped && 'w-full',
          wrapped && centered && 'justify-center'
        )}
      >
        {wrapped ? null : (
          <Text variant={hint ? 'hint' : undefined}>{' · '}</Text>
        )}
        {second}
      </View>
    </View>
  );
}

export type BarMessage = { message: string; action: string; onAction: () => void };

// A tap meant for the action can land just after the toast leaves; its area ignores taps this long.
const lateTapShield = 800;

/** A one-row toast over the bottom of the bill, above the footer, so the list under it never moves. */
export function BarToast({
  toast,
  onHeightChange,
}: {
  toast: BarMessage | null;
  /** The room the bar takes while shown, 0 once it leaves, so the list can scroll every row clear of it. */
  onHeightChange: (height: number) => void;
}) {
  const [wasShown, setWasShown] = useState(!!toast);
  const [shielding, setShielding] = useState(false);
  const [height, setHeight] = useState(0);
  if (!!toast !== wasShown) {
    setWasShown(!!toast);
    if (!toast) setShielding(true);
  }
  const shownHeight = toast ? height : 0;
  useEffect(() => onHeightChange(shownHeight), [shownHeight, onHeightChange]);
  useEffect(() => {
    if (!shielding) return;
    const timer = setTimeout(() => setShielding(false), lateTapShield);
    return () => clearTimeout(timer);
  }, [shielding]);
  if (!toast) {
    return shielding ? (
      <View
        className='absolute inset-x-0 bottom-0'
        style={{ height }}
        onStartShouldSetResponder={() => true}
      />
    ) : null;
  }
  return (
    <View
      className='absolute inset-x-0 bottom-0 px-4 pb-2'
      onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
    >
      <View className='bg-foreground flex-row items-center gap-3 rounded-[14px] py-1 pl-4 pr-1'>
        <Text accessibilityLiveRegion='polite' className='text-background flex-1'>
          {toast.message}
        </Text>
        <Pressable
          accessibilityRole='button'
          onPress={toast.onAction}
          className='min-h-12 justify-center px-3'
        >
          <Text className='font-label text-background'>{toast.action}</Text>
        </Pressable>
      </View>
    </View>
  );
}
