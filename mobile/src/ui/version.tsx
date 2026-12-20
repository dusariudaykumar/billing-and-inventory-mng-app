import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { nativeApplicationVersion } from 'expo-application';
import Info from 'lucide-react-native/icons/info';
import { skipToken } from '@reduxjs/toolkit/query';
import { api } from '@/data/api';
import { updateUrl, openInstaller } from '@/data/update';
import { color, ui } from './theme';
import { ListRow } from './list';
import { Button } from './controls';
import { ErrorCard } from './feedback';

export function Version() {
  const { data, error, isLoading, refetch } = api.useVersionQuery(
    updateUrl || skipToken
  );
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
      const message = cause instanceof Error ? cause.message : String(cause);
      setFailure(
        new Error(
          controller.signal.aborted
            ? 'The update download timed out.'
            : 'Could not install the update. ' + message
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
            ? 'Up to date.'
            : undefined
        }
        leading={
          <View style={ui.tile}>
            <Info color={color.text} />
          </View>
        }
      />
      {error && <ErrorCard error={error} retry={refetch} />}
      {available && (
        <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
          <Text style={ui.body}>
            Download version {available.versionName}. Allow installation if
            Android asks, then tap Install or Update.
          </Text>
          {failure ? (
            <ErrorCard error={failure} retry={install} />
          ) : (
            <Button label='Download update' onPress={install} busy={busy} />
          )}
        </View>
      )}
    </>
  );
}
