import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, type TextInput, View } from 'react-native';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Input } from '@/components/ui/input';

/** The typed text, and the search sent to the server once typing pauses. */
export function useSearch() {
  const [text, setText] = useState('');
  const [search, setSearch] = useState('');
  const input = text.trim();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(input), input ? 250 : 0);
    return () => clearTimeout(timer);
  }, [input]);
  return {
    text,
    setText,
    search,
    typing: search !== input,
    clear: () => setText(''),
  };
}

export function SearchBox({
  label,
  placeholder,
  search,
  busy,
  selectTextOnFocus,
}: {
  label: string;
  placeholder: string;
  search: ReturnType<typeof useSearch>;
  busy?: boolean;
  selectTextOnFocus?: boolean;
}) {
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  function selectQuery() {
    // Android's selectTextOnFocus can select the first letters typed after an empty field gets focus.
    if (search.text) input.current?.setSelection(0, search.text.length);
  }
  return (
    <View className='border-input bg-card flex-row items-center gap-2 rounded-[14px] border pl-3.5'>
      <Icon as={Search} size={22} className='text-muted-foreground' />
      <Input
        accessibilityLabel={label}
        placeholder={placeholder}
        ref={input}
        onFocus={selectTextOnFocus ? selectQuery : undefined}
        value={search.text}
        onChangeText={search.setText}
        returnKeyType='search'
        autoCorrect={false}
        className='min-h-[50px] flex-1 rounded-none border-0 bg-transparent px-0'
      />
      {busy && <ActivityIndicator colorClassName='accent-foreground' />}
      {search.text ? (
        <Button
          variant='ghost'
          size='sm'
          accessibilityLabel='Clear search'
          onPress={search.clear}
          className='px-3'
        >
          <Icon as={X} size={22} className='text-body' />
        </Button>
      ) : (
        <View className='w-2' />
      )}
    </View>
  );
}
