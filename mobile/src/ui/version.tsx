import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { nativeApplicationVersion } from 'expo-application';
import Info from 'lucide-react-native/icons/info';
import { skipToken } from '@reduxjs/toolkit/query';
import { api } from '@/data/api';
import { useReloadOnReturn } from '@/data/reload-on-return';
import {
  openInstaller,
  UpdateDownloadError,
  updateUrl,
} from '@/data/update';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { ListRow, Tile } from './list';
import { ErrorCard } from './feedback';

export function Version() {
  const { data, error, isLoading, isFetching, refetch } = api.useVersionQuery(
    updateUrl || skipToken
  );
  useReloadOnReturn(() => {
    if (updateUrl) refetch();
  });
  const available = error ? null : data;
  const download = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Error>();
  useEffect(() => () => download.current?.abort(), []);

  async function install() {
    if (!available || download.current) return;
    const controller = new AbortController();
    download.current = controller;
    setBusy(true);
    setFailure(undefined);
    const timeout = setTimeout(() => controller.abort(), 180000);
    try {
      await openInstaller(available, controller.signal);
    } catch (cause) {
      // The raw reason (a Java exception) is for the developer log, not the worker.
      if (!(cause instanceof UpdateDownloadError)) console.warn('Update install failed', cause);
      setFailure(
        new Error(
          controller.signal.aborted
            ? 'The update download took too long. Check your connection and try again.'
            : cause instanceof UpdateDownloadError
            ? cause.message
            : 'Could not open the installer. Try again.'
        )
      );
    } finally {
      clearTimeout(timeout);
      download.current = null;
      setBusy(false);
    }
  }
  return (
    <>
      <ListRow
        title={'Version ' + nativeApplicationVersion}
        subtitle={
          isLoading
            ? 'Checking for updates…'
            : available
            ? 'Update available'
            : !error && data === null
            ? 'Up to date'
            : undefined
        }
        leading={
          <Tile>
            <Icon as={Info} className='text-body' />
          </Tile>
        }
      />
      {error && (
        <View className='px-4 pb-4'>
          <ErrorCard
            error={error}
            retry={refetch}
            isRetrying={isFetching}
            isAutomatic
          />
        </View>
      )}
      {available && (
        <View className='gap-3 px-4 pb-4'>
          <Text>
            Download version {available.versionName}. Allow installation if
            Android asks, then tap Install or Update.
          </Text>
          {failure ? (
            <ErrorCard error={failure} retry={install} />
          ) : (
            <Button onPress={install} busy={busy}>
              <Text>Download update</Text>
            </Button>
          )}
        </View>
      )}
    </>
  );
}
