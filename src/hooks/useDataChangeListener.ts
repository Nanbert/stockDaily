import { useEffect, useRef } from 'react';
import { listen } from '@tauri-apps/api/event';
import { useRefreshStore } from '@/stores';

export function useDataChangeListener() {
  const triggerRefresh = useRefreshStore((s) => s.triggerRefresh);
  const unlistenRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    let cancelled = false;
    listen('data-changed', () => {
      triggerRefresh();
    }).then((fn) => {
      if (!cancelled) unlistenRef.current = fn;
    });

    return () => {
      cancelled = true;
      unlistenRef.current?.();
    };
  }, [triggerRefresh]);
}
