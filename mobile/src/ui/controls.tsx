import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
  type StyleProp,
} from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import type { LucideIcon } from 'lucide-react-native';
import { color, font, ui } from './theme';

type Action = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
  icon?: LucideIcon;
};

export function Button({
  label,
  onPress,
  busy,
  disabled,
  icon: Icon,
  variant = 'primary',
  style,
}: Action & {
  variant?: 'primary' | 'secondary' | 'danger' | 'fab';
  style?: StyleProp<ViewStyle>;
}) {
  const filled = variant === 'primary' || variant === 'fab';
  const ink = filled
    ? color.white
    : variant === 'danger'
    ? color.red
    : color.ink;
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      disabled={busy || disabled}
      onPress={onPress}
      android_ripple={{ color: '#80808044' }}
      style={({ pressed }) => [
        ui.row,
        {
          justifyContent: 'center',
          borderRadius: 16,
          minHeight: 54,
          paddingHorizontal: 16,
          gap: 8,
          backgroundColor: filled ? color.ink : color.white,
          borderWidth: filled ? 0 : 1,
          borderColor: variant === 'danger' ? '#F1C7C2' : color.border,
          opacity: disabled ? 0.5 : 1,
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
        variant === 'fab' && { elevation: 6, minHeight: 56 },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          {Icon && <Icon color={ink} size={22} />}
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[ui.label, { fontSize: 17, color: ink, flexShrink: 1 }]}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  label,
  onPress,
  icon: Icon,
}: Required<Pick<Action, 'label' | 'onPress' | 'icon'>>) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: color.line }}
      style={[ui.tile, ui.card, { width: 46, height: 46, borderRadius: 23 }]}
    >
      <Icon size={22} color={color.ink} />
    </Pressable>
  );
}

// Tests find inputs by this ID because tapping the visible label does not focus the input.
function fieldTestId(label: string) {
  return (
    'input-' +
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  );
}

export function Field({
  label,
  prefix,
  suffix,
  help,
  sheet,
  error,
  style,
  ...input
}: TextInputProps & {
  label: string;
  prefix?: string;
  suffix?: ReactNode;
  help?: string;
  sheet?: boolean;
  error?: string;
}) {
  const [focused, setFocused] = useState(false);
  const Input = sheet ? BottomSheetTextInput : TextInput;
  return (
    <View style={{ gap: 6 }}>
      <Text style={[ui.label, { fontSize: 14, color: color.text }]}>
        {label}
      </Text>
      <View
        style={[
          ui.row,
          {
            minHeight: 54,
            borderColor: error ? color.red : focused ? color.ink : color.border,
            borderWidth: focused || error ? 2 : 1,
            backgroundColor: color.white,
            borderRadius: 14,
            paddingHorizontal: focused || error ? 13 : 14,
            gap: 8,
          },
        ]}
      >
        {prefix && (
          <Text style={[ui.label, { color: color.subtle }]}>{prefix}</Text>
        )}
        <Input
          accessibilityLabel={label}
          testID={fieldTestId(label)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholderTextColor={color.subtle}
          selectionColor={color.yellow}
          style={[
            {
              flex: 1,
              fontFamily: font.regular,
              color: color.ink,
              fontSize: 17,
              padding: 0,
              minHeight: 50,
            },
            style,
          ]}
          {...input}
        />
        {suffix}
      </View>
      {error ? (
        <Text style={[ui.hint, { color: color.red }]}>{error}</Text>
      ) : (
        help && <Text style={ui.hint}>{help}</Text>
      )}
    </View>
  );
}
