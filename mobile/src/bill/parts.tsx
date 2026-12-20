import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  FadeOutUp,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import type { InvoiceStatus } from '@/data/types';
import { money } from '@/format';
import { exactQuantity, type Line } from './draft';
import { color, font, motion, ui } from '@/ui/theme';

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
    <View style={{ flex: 1, gap: 6 }}>
      <View
        style={{
          height: 4,
          borderRadius: 2,
          backgroundColor: color.line,
          overflow: 'hidden',
        }}
      >
        <Animated.View
          style={[{ height: 4, backgroundColor: color.ink }, fill]}
        />
      </View>
      <Text
        numberOfLines={1}
        style={[
          ui.hint,
          {
            fontSize: 13,
            fontFamily: current ? font.bold : font.regular,
            color: current ? color.ink : color.subtle,
          },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

export function StepBar({ step }: { step: number }) {
  return (
    <View style={[ui.row, { gap: 6 }]}>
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

export function RollingText({
  value,
  style,
}: {
  value: string;
  style?: object;
}) {
  return (
    <View style={{ overflow: 'hidden' }}>
      <Animated.Text
        key={value}
        entering={FadeInDown.duration(motion.roll)}
        exiting={FadeOutUp.duration(motion.step)}
        style={style}
      >
        {value}
      </Animated.Text>
    </View>
  );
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
  const latest = useRef(onStep);
  latest.current = onStep;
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
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: pressed ? 0.9 : 1 }],
      })}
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
  const latest = useRef(value);
  latest.current = value;
  return (
    <View
      style={[
        ui.row,
        ui.card,
        { gap: 0, borderRadius: 14, borderColor: color.border },
      ]}
    >
      <HoldButton
        label={'Fewer ' + label}
        icon={<Minus size={20} color={color.ink} />}
        onStep={() => {
          if (latest.current > min) onChange(latest.current - 1);
        }}
      />
      <View style={{ minWidth: 34, alignItems: 'center' }}>
        <RollingText
          value={String(value)}
          style={[ui.label, { fontVariant: ['tabular-nums'] }]}
        />
      </View>
      <HoldButton
        label={'More ' + label}
        icon={<Plus size={20} color={color.ink} />}
        onStep={() => onChange(latest.current + 1)}
      />
    </View>
  );
}

const statusStyle: Record<
  InvoiceStatus,
  { label: string; ink: string; fill: string }
> = {
  Paid: { label: 'Paid', ink: color.green, fill: color.mint },
  'Partially Paid': {
    label: 'Partly paid',
    ink: color.orange,
    fill: color.peach,
  },
  Unpaid: { label: 'Not paid yet', ink: color.red, fill: color.rose },
};

export function StatusChip({ status }: { status: InvoiceStatus }) {
  const { label, ink, fill } = statusStyle[status];
  return <Chip label={label} ink={ink} fill={fill} />;
}

export function Chip({
  label,
  ink = color.text,
  fill = color.tile,
}: {
  label: string;
  ink?: string;
  fill?: string;
}) {
  return (
    <Text
      style={[
        ui.label,
        {
          fontSize: 13,
          color: ink,
          backgroundColor: fill,
          paddingVertical: 3,
          paddingHorizontal: 9,
          borderRadius: 14,
          overflow: 'hidden',
          alignSelf: 'flex-start',
        },
      ]}
    >
      {label}
    </Text>
  );
}

export function Initials({ name }: { name: string }) {
  return (
    <View style={[ui.tile, { borderRadius: 21 }]}>
      <Text style={ui.label}>
        {name
          .split(/\s+/)
          .filter(Boolean)
          .map((word) => word[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()}
      </Text>
    </View>
  );
}

export function formatPhone(phone: string) {
  return /^\d{10}$/.test(phone)
    ? phone.slice(0, 5) + ' ' + phone.slice(5)
    : phone;
}

export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        padding: 16,
        paddingBottom: 12,
        gap: 8,
        backgroundColor: color.white,
        borderTopWidth: 1,
        borderTopColor: color.line,
      }}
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

// Old web service lines can have a quantity of 0; their saved amount is the price.
export function countText(count: number) {
  const exact = exactQuantity(count);
  return exact < 0 ? '\u2212' + -exact : String(exact);
}

export function rateText(line: Line) {
  return line.quantity
    ? `${money(line.price / 100)} × ${countText(line.quantity)}`
    : money(line.price / 100);
}
