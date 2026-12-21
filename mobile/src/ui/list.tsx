import { useState, type ReactNode } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { minTitleWidth, rowLayout } from './row-layout';

/** A list row. When the title would drop under about 12 letters, the leading tile goes, then the trailing part moves under the text. */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
}: {
  title: string;
  subtitle?: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [leadingWidth, setLeadingWidth] = useState(0);
  const [trailingWidth, setTrailingWidth] = useState(0);
  const layout = rowLayout({
    width,
    leadingWidth: leading ? leadingWidth : 0,
    asideWidth: trailing ? trailingWidth : 0,
    minTitle: minTitleWidth(fontScale),
  });
  const trailingBox = trailing ? (
    <View
      className={cn(
        'shrink-0 items-end gap-1',
        layout === 'stacked' && 'self-end',
      )}
      onLayout={(event) => setTrailingWidth(event.nativeEvent.layout.width)}
    >
      {trailing}
    </View>
  ) : null;
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      android_ripple={{ color: '#80808033' }}
      className='bg-card min-h-[66px] justify-center px-4 py-3'
    >
      <View
        className='flex-row items-center gap-3'
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {/* Its width, measured while shown, stays known after it gives way. */}
        {leading && layout === 'inline' && (
          <View
            onLayout={(event) =>
              setLeadingWidth(event.nativeEvent.layout.width)
            }
          >
            {leading}
          </View>
        )}
        <View className='min-w-0 flex-1 gap-0.5'>
          <Text variant='label' numberOfLines={2}>
            {title}
          </Text>
          {!!subtitle &&
            (typeof subtitle === 'string' ? (
              <Text variant='hint' numberOfLines={1}>
                {subtitle}
              </Text>
            ) : (
              subtitle
            ))}
          {layout === 'stacked' && trailingBox}
        </View>
        {layout !== 'stacked' && trailingBox}
      </View>
    </Pressable>
  );
}

export function Tile({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <View
      className={cn(
        'bg-muted size-[42px] items-center justify-center rounded-xl',
        className,
      )}
    >
      {children}
    </View>
  );
}

/**
 * A list row whose amount or chip never gets cut. Line 1: title and aside; line 2: detail and asideDetail.
 * When the title would drop under about 12 letters, the leading tile goes, then the aside moves to line 2.
 */
export function TwoLineRow({
  title,
  detail,
  leading,
  aside,
  asideDetail,
  onPress,
}: {
  title: string;
  detail?: string;
  leading?: ReactNode;
  aside?: ReactNode;
  asideDetail?: ReactNode;
  onPress?: () => void;
}) {
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [leadingWidth, setLeadingWidth] = useState(0);
  const [asideWidth, setAsideWidth] = useState(0);
  // Set at the row width where the detail did not fit beside the aside; it then takes its own line.
  const [detailOwnLineAt, setDetailOwnLineAt] = useState(0);
  const detailOwnLine = !!width && detailOwnLineAt === width;
  const layout = rowLayout({
    width,
    leadingWidth: leading ? leadingWidth : 0,
    asideWidth,
    minTitle: minTitleWidth(fontScale),
  });
  const asideBox = aside ? (
    <View
      className='shrink-0 items-end'
      onLayout={(event) => setAsideWidth(event.nativeEvent.layout.width)}
    >
      {aside}
    </View>
  ) : null;
  const detailText = detail ? (
    <Text variant='hint' className='min-w-0 flex-1'>
      {detail}
    </Text>
  ) : (
    <View className='flex-1' />
  );
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      android_ripple={{ color: '#80808033' }}
      className='bg-card min-h-[66px] px-4 py-3'
    >
      <View
        className='flex-row items-center gap-3'
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      >
        {/* Its width, measured while shown, stays known after it gives way. */}
        {leading && layout === 'inline' && (
          <View
            onLayout={(event) =>
              setLeadingWidth(event.nativeEvent.layout.width)
            }
          >
            {leading}
          </View>
        )}
        <View className='min-w-0 flex-1 gap-0.5'>
          {layout === 'stacked' ? (
            <>
              <Text variant='label' numberOfLines={2}>
                {title}
              </Text>
              {detailOwnLine ? (
                <>
                  {detailText}
                  <View className='flex-row flex-wrap items-center justify-end gap-x-3 gap-y-1'>
                    {asideBox}
                    {asideDetail}
                  </View>
                </>
              ) : (
                <>
                  <View className='flex-row items-center gap-3'>
                    {detail ? (
                      <Text
                        variant='hint'
                        className='min-w-0 flex-1'
                        onTextLayout={(event) => {
                          if (event.nativeEvent.lines.length > 1)
                            setDetailOwnLineAt(width);
                        }}
                      >
                        {detail}
                      </Text>
                    ) : (
                      <View className='flex-1' />
                    )}
                    {asideBox}
                  </View>
                  {asideDetail && (
                    <View className='items-end'>{asideDetail}</View>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <View className='flex-row items-start gap-3'>
                <Text
                  variant='label'
                  numberOfLines={2}
                  className='min-w-0 flex-1'
                >
                  {title}
                </Text>
                {asideBox}
              </View>
              {(detail || asideDetail) && (
                <View className='flex-row items-center gap-3'>
                  {detailText}
                  {asideDetail}
                </View>
              )}
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
}
