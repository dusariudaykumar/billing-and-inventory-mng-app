import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { color, ui } from './theme';

export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      android_ripple={{ color: color.line }}
      style={[
        ui.row,
        {
          minHeight: 66,
          paddingHorizontal: 16,
          paddingVertical: 12,
          backgroundColor: color.white,
        },
      ]}
    >
      {leading}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={ui.label} numberOfLines={1}>
          {title}
        </Text>
        {subtitle && (
          <Text style={ui.hint} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>
      {trailing}
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: color.line }} />;
}
