import { useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { nativeApplicationVersion } from 'expo-application';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { api } from '@/data/api';
import type { UpdateInfo } from '@/data/release';
import { postponeUpdate } from '@/data/postpone-update';
import { downloadUpdate, openInstaller, UpdateDownloadError } from '@/data/update';
import { ErrorCard } from './feedback';
import { Sheet } from './sheet';

function useUpdateDownload(source: string, available: UpdateInfo | null | undefined) {
  const download = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number | 'opening' | 'ready' | Error>();
  useEffect(() => () => download.current?.abort(), []);

  async function install() {
    if (!available || download.current) return;
    const controller = new AbortController();
    download.current = controller;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    function reportProgress(percent: number) {
      clearTimeout(timeout);
      timeout = setTimeout(() => controller.abort(), 60000);
      setProgress(percent);
    }
    reportProgress(0);
    let verified = false;
    try {
      const apk = await downloadUpdate(source, available, controller.signal, reportProgress);
      clearTimeout(timeout);
      if (controller.signal.aborted) throw new Error('The download stopped.');
      verified = true;
      if (AppState.currentState === 'active') {
        setProgress('opening');
        await openInstaller(apk);
      }
      setProgress('ready');
    } catch (cause) {
      if (controller.signal.aborted) {
        setProgress(
          new Error('The download took too long. Check your connection and try again.')
        );
      } else if (cause instanceof UpdateDownloadError) {
        setProgress(cause);
      } else {
        console.warn('Update failed', cause);
        setProgress(
          new Error(
            verified
              ? 'Could not open the installer. Try again.'
              : 'Could not verify the download. Try again.'
          )
        );
      }
    } finally {
      clearTimeout(timeout);
      download.current = null;
    }
  }

  return { progress, install };
}

export function UpdateSheet({ source, onClose }: { source: string; onClose: () => void }) {
  const { data, error, isFetching, refetch } = api.useVersionQuery(source);
  const available = error || isFetching ? null : data;
  const { progress, install } = useUpdateDownload(source, available);

  function later() {
    if (available) postponeUpdate(available.versionCode);
    onClose();
  }

  return (
    <Sheet open title={available ? 'Update available' : 'App updates'} onClose={onClose}>
      <Text variant='hint'>Current version {nativeApplicationVersion}</Text>
      {isFetching ? (
        <Text>Checking for updates…</Text>
      ) : error ? (
        <ErrorCard error={error} retry={refetch} />
      ) : available ? (
        <>
          <Text variant='label'>
            Version {available.versionName} · {(available.size / 1000000).toFixed(1)} MB
          </Text>
          <Text variant='label'>What’s new</Text>
          {available.changes.map((change, index) => (
            <View key={index} className='flex-row gap-2'>
              <Text>•</Text>
              <Text className='flex-1'>{change}</Text>
            </View>
          ))}
          <Text variant='hint'>
            If Android asks, allow installs from this app. Then tap Update.
          </Text>
          {typeof progress === 'number' ? (
            <View className='gap-2'>
              <Text>
                {progress === 100 ? 'Checking download…' : 'Downloading… ' + progress + '%'}
              </Text>
              <View
                accessibilityRole='progressbar'
                accessibilityValue={{ min: 0, max: 100, now: progress }}
                className='bg-muted h-2 overflow-hidden rounded-full'
              >
                <View className='bg-primary h-full' style={{ width: `${progress}%` }} />
              </View>
            </View>
          ) : progress instanceof Error ? (
            <ErrorCard error={progress} retry={install} />
          ) : (
            <Button busy={progress === 'opening'} onPress={install}>
              <Text>{progress === 'ready' ? 'Install update' : 'Update now'}</Text>
            </Button>
          )}
          {typeof progress === 'number' ? (
            <Button variant='ghost' onPress={onClose}>
              <Text>Cancel download</Text>
            </Button>
          ) : (
            <Button variant='ghost' onPress={later}>
              <Text>Later</Text>
            </Button>
          )}
        </>
      ) : (
        <Text>You’re up to date.</Text>
      )}
    </Sheet>
  );
}
