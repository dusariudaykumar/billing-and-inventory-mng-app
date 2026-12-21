import { useContext, useRef, useState, type ReactNode } from 'react';
import { View, type TextInput } from 'react-native';
import {
  Controller,
  type Control,
  type FieldValues,
  type Path,
} from 'react-hook-form';
import { Input, type InputProps } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';
import { RevealFocusedInput } from './sheet';

type InputHandle = Pick<React.ComponentRef<typeof TextInput>, 'focus'>;

export function FormField<Values extends FieldValues>({
  control,
  name,
  label,
  prefix,
  suffix,
  help,
  ...input
}: Omit<InputProps, 'value' | 'onChangeText'> & {
  control: Control<Values>;
  name: Path<Values>;
  label: string;
  prefix?: string;
  suffix?: ReactNode;
  help?: string;
}) {
  const [focused, setFocused] = useState(false);
  const reveal = useContext(RevealFocusedInput);
  const inputRef = useRef<InputHandle | null>(null);
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState: { error } }) => (
        <View className='gap-1.5'>
          <Label
            nativeID={name}
            numberOfLines={1}
            className='text-muted-foreground text-[13px] leading-[18px]'
            onPress={() => inputRef.current?.focus()}
          >
            {label}
          </Label>
          <View
            className={cn(
              'border-input bg-card min-h-[52px] flex-row items-center gap-2 rounded-[14px] border px-3.5',
              focused && 'border-foreground border-2 px-[13px]',
              error && 'border-destructive border-2 px-[13px]'
            )}
          >
            {prefix && (
              <Text variant='label' className='text-muted-foreground'>
                {prefix}
              </Text>
            )}
            <Input
              ref={(node: InputHandle | null) => {
                inputRef.current = node;
                field.ref(node);
              }}
              testID={'input-' + kebab(label)}
              accessibilityLabel={label}
              aria-labelledby={name}
              className='min-h-12 flex-1 rounded-none border-0 bg-transparent px-0'
              value={String(field.value ?? '')}
              onChangeText={field.onChange}
              {...input}
              onFocus={(event) => {
                setFocused(true);
                if (reveal) setTimeout(reveal, 300);
                input.onFocus?.(event);
              }}
              onBlur={(event) => {
                setFocused(false);
                field.onBlur();
                input.onBlur?.(event);
              }}
            />
            {suffix}
          </View>
          {error?.message ? (
            <Text variant='hint' className='text-destructive'>
              {error.message}
            </Text>
          ) : (
            help && <Text variant='hint'>{help}</Text>
          )}
        </View>
      )}
    />
  );
}

function kebab(label: string) {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
