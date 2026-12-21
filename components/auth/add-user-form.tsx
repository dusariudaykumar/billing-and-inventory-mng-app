'use client';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLoading } from '@/context/loader-provider';
import { useAddUserMutation } from '@/store/services/auth';
import { FormEvent, useState } from 'react';

const EMPTY_NEW_USER = { name: '', email: '', password: '' };

export function AddUserForm() {
  const [newUser, setNewUser] = useState(EMPTY_NEW_USER);
  const { showLoader, hideLoader } = useLoading();
  const [addUser] = useAddUserMutation();

  // The store's error middleware shows the server's message, and its success message, as a toast.
  const handleAddUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    showLoader();
    const result = await addUser({
      name: newUser.name.trim(),
      email: newUser.email.trim(),
      password: newUser.password,
    });
    hideLoader();
    if ('data' in result) setNewUser(EMPTY_NEW_USER);
  };

  const updateField =
    (field: keyof typeof EMPTY_NEW_USER) =>
    (event: React.ChangeEvent<HTMLInputElement>) =>
      setNewUser((previous) => ({ ...previous, [field]: event.target.value }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className='text-2xl'>Add a user</CardTitle>
        <p className='text-muted-foreground text-sm'>
          The new user signs in with this email and password.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleAddUser}>
          <div className='flex flex-col gap-6'>
            <div className='grid gap-2'>
              <Label htmlFor='name'>Full name</Label>
              <Input
                id='name'
                autoComplete='off'
                required
                value={newUser.name}
                onChange={updateField('name')}
              />
            </div>
            <div className='grid gap-2'>
              <Label htmlFor='email'>Email</Label>
              <Input
                id='email'
                type='email'
                autoComplete='off'
                placeholder='m@example.com'
                required
                value={newUser.email}
                onChange={updateField('email')}
              />
            </div>
            <div className='grid gap-2'>
              <Label htmlFor='password'>Password</Label>
              <Input
                id='password'
                type='password'
                autoComplete='new-password'
                required
                value={newUser.password}
                onChange={updateField('password')}
              />
            </div>
            <Button type='submit' className='w-full'>
              Add user
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
