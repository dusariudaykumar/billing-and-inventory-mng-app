import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Pressable, View } from 'react-native';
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
import { initials, money } from '@/format';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { PaymentStatus } from '@/ui/payment-status';
import { motion } from '@/ui/motion';
import { Tile } from '@/ui/list';
import { exactQuantity, type Line } from './draft';

export const steps = ['1. Items', '2. Customer', '3. Invoice'];

function StepSegment({
  filled,
  label,
  current,
}: {
  filled: boolean;
  label: string;
  current: boolean;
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
        numberOfLines={1}
        variant='hint'
        className={cn('text-[13px]', current && 'font-label text-foreground')}
      >
        {label}
      </Text>
    </View>
  );
}

export function StepBar({ step }: { step: number }) {
  return (
    <View className='flex-row items-center gap-1.5'>
      {steps.map((label, index) => (
        <StepSegment
          key={label}
          label={label}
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
  fit,
}: {
  value: string;
  className?: string;
  variant?: 'title' | 'label';
  fit?: boolean;
}) {
  return (
    <View className='overflow-hidden'>
      <Animated.View key={value} entering={FadeInDown.duration(motion.roll)}>
        <Text
          variant={variant}
          className={className}
          numberOfLines={fit ? 1 : undefined}
          adjustsFontSizeToFit={fit}
        >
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
function useLatest<T>(value: T) {
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  });
  return latest;
}

function HoldButton({
  label,
  icon,
  onStep,
}: {
  label: string;
  icon: ReactNode;
  onStep: () => void;
}) {
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const latest = useLatest(onStep);
  useEffect(() => () => clearInterval(timer.current), []);
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        onStep();
        void Haptics.selectionAsync();
      }}
      onLongPress={() => {
        timer.current = setInterval(() => latest.current(), 90);
      }}
      onPressOut={() => clearInterval(timer.current)}
      className='size-11 items-center justify-center active:scale-90'
    >
      {icon}
    </Pressable>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  label: string;
}) {
  const latest = useLatest(value);
  return (
    <View className='border-input bg-card flex-row items-center overflow-hidden rounded-[14px] border'>
      <HoldButton
        label={'Fewer ' + label}
        icon={<Icon as={Minus} />}
        onStep={() => {
          if (latest.current > min) onChange(latest.current - 1);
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
        onStep={() => onChange(latest.current + 1)}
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

// The chip sits beside a one-line name and moves under a longer one, so the name keeps the full width.
export function LineName({ line }: { line: Line }) {
  return <NameWithChip key={line.name} line={line} />;
}

function NameWithChip({ line }: { line: Line }) {
  const [stacked, setStacked] = useState(false);
  const name = (
    <Text
      variant='label'
      numberOfLines={2}
      className={stacked ? undefined : 'shrink'}
      onTextLayout={(event) => {
        if (event.nativeEvent.lines.length > 1) setStacked(true);
      }}
    >
      {line.name}
    </Text>
  );
  if (line.kind === 'stock') return name;
  const chip = <Chip label={customLineChips[line.kind]} />;
  return stacked ? (
    <View className='items-start gap-1'>
      {name}
      {chip}
    </View>
  ) : (
    <View className='flex-row items-center gap-2'>
      {name}
      {chip}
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
}: {
  words: string;
  amount: string;
}) {
  return <AmountLabel key={words + amount} words={words} amount={amount} />;
}

function AmountLabel({ words, amount }: { words: string; amount: string }) {
  const [fits, setFits] = useState(true);
  return (
    <Text
      className='shrink'
      onTextLayout={(event) => {
        if (event.nativeEvent.lines.length > 1) setFits(false);
      }}
    >
      {fits ? `${words} · ${amount}` : words}
    </Text>
  );
}

export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <View className='border-border bg-card gap-2 border-t p-4 pb-3'>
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

export function countText(count: number) {
  const exact = exactQuantity(count);
  return exact < 0 ? '\u2212' + -exact : String(exact);
}

export function rateText(line: Line) {
  return `${money(line.price / 100)}\u00a0×\u00a0${countText(line.quantity)}`;
}
