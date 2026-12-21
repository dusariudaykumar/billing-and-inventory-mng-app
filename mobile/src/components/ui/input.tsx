import { cn } from '@/lib/utils';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { TextInput } from 'react-native';
import { withUniwind } from 'uniwind';

// Inside a bottom sheet the input must report focus to the sheet so it can move with the keyboard.
const SheetTextInput = withUniwind(BottomSheetTextInput);

type InputProps = React.ComponentProps<typeof TextInput> & { sheet?: boolean };

function Input({ className, sheet, ...props }: InputProps) {
  const input = {
    className: cn(
      'border-input bg-card font-body text-foreground min-h-[54px] w-full rounded-[14px] border px-3.5 py-0 text-[17px]',
      props.editable === false && 'opacity-50',
      className
    ),
    placeholderTextColorClassName: 'accent-muted-foreground',
    selectionColorClassName: 'accent-yellow',
    cursorColorClassName: 'accent-foreground',
    ...props,
  };
  if (!sheet) return <TextInput {...input} />;
  // gorhom types its input ref as the older TextInput class; the instance is the same.
  return <SheetTextInput {...(input as React.ComponentProps<typeof SheetTextInput>)} />;
}

export { Input };
export type { InputProps };
