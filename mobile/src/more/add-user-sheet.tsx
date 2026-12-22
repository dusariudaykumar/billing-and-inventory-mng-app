import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import { invalidEmail, isEmailAddress } from '@/forms/contact-form';
import { ErrorCard } from '@/ui/feedback';
import { FormField } from '@/ui/form-field';
import { Sheet, useRequestSheetClose } from '@/ui/sheet';
import { stackToaster, useToastAfterSheet } from '@/ui/toaster';

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a name.'),
  email: z.string().trim().refine(isEmailAddress, invalidEmail),
  password: z.string().min(1, 'Enter a password.'),
});
type UserForm = z.input<typeof schema>;
type UserValues = z.output<typeof schema>;
const empty: UserForm = { name: '', email: '', password: '' };

/** Adds a worker's account; only a signed-in user may add one. */
export function AddUserSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const adding = useRef(false);
  const [visible, setVisible] = useState(false);
  const form = useForm<UserForm, unknown, UserValues>({
    resolver: zodResolver(schema),
    defaultValues: empty,
  });
  const [addUser, { isLoading, error, reset }] = api.useSignupMutation();
  // A refusal, such as an email already in use, would only come back again.
  const canRetry =
    !!error &&
    'status' in error &&
    (typeof error.status !== 'number' || error.status >= 500);
  const toastAfterClose = useToastAfterSheet(open, stackToaster);
  useEffect(() => {
    if (!open) adding.current = false;
  }, [open]);

  async function submitValues(values: UserValues) {
    if (adding.current) return;
    adding.current = true;
    const result = await addUser(values);
    adding.current = false;
    if (result.error) return;
    toastAfterClose('User added. They can sign in now.');
    close();
  }
  function add() {
    Keyboard.dismiss();
    void form.handleSubmit(submitValues)();
  }
  function close() {
    form.reset(empty);
    setVisible(false);
    reset();
    onClose();
  }

  return (
    <Sheet
      open={open}
      title='Add a user'
      busy={isLoading}
      hasChanges={form.formState.isDirty}
      onClose={close}
      footer={<Footer busy={isLoading} onAdd={add} />}
    >
      <FormField
        control={form.control}
        name='name'
        label='Name'
        sheet
        autoComplete='off'
        returnKeyType='next'
        submitBehavior='submit'
        onSubmitEditing={() => form.setFocus('email')}
      />
      <FormField
        control={form.control}
        name='email'
        label='Email'
        sheet
        autoComplete='off'
        autoCapitalize='none'
        keyboardType='email-address'
        autoCorrect={false}
        returnKeyType='next'
        submitBehavior='submit'
        onSubmitEditing={() => form.setFocus('password')}
      />
      <FormField
        control={form.control}
        name='password'
        label='Password'
        sheet
        autoCapitalize='none'
        autoComplete='new-password'
        secureTextEntry={!visible}
        returnKeyType='done'
        onSubmitEditing={add}
        suffix={
          <Pressable
            accessibilityRole='button'
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
            onPress={() => setVisible(!visible)}
            className='-mr-2 min-h-12 min-w-12 items-center justify-center px-2'
          >
            <Text variant='label'>{visible ? 'Hide' : 'Show'}</Text>
          </Pressable>
        }
      />
      {error && (
        <ErrorCard error={error} retry={canRetry ? add : undefined} />
      )}
    </Sheet>
  );
}

function Footer({ busy, onAdd }: { busy: boolean; onAdd: () => void }) {
  const requestClose = useRequestSheetClose();
  return (
    <View className='flex-row gap-3'>
      <Button variant='outline' className='flex-1' disabled={busy} onPress={requestClose}>
        <Text>Cancel</Text>
      </Button>
      <Button className='flex-1' busy={busy} onPress={onAdd}>
        <Text>Add user</Text>
      </Button>
    </View>
  );
}
