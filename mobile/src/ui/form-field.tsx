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
  // Android opens a long value scrolled to its end; hold the cursor at the start until the first tap.
  const [touched, setTouched] = useState(false);
  const reveal = useContext(RevealFocusedInput);
  const inputRef = useRef<InputHandle | null>(null);
  const box = useRef<React.ComponentRef<typeof View>>(null);
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState: { error } }) => (
        <View
          ref={box}
          className='gap-1.5'
          // A message that appears while typing must stay above the footer too.
          onLayout={() => focused && reveal?.(box.current)}
        >
          <Label nativeID={name} onPress={() => inputRef.current?.focus()}>
            {label}
          </Label>
          <View
            className={cn(
              'border-input bg-card min-h-[54px] flex-row items-center gap-2 rounded-[14px] border px-3.5',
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
              className='min-h-[50px] flex-1 rounded-none border-0 bg-transparent px-0'
              value={String(field.value ?? '')}
              onChangeText={field.onChange}
              selection={touched ? undefined : { start: 0, end: 0 }}
              {...input}
              onFocus={(event) => {
                setFocused(true);
                setTouched(true);
                if (reveal) setTimeout(() => reveal(box.current), 300);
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
