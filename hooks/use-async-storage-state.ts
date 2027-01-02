import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';


export function useAsyncStorageState<T>(key: string, initialValue: T) {
  const [state, setState] = useState<T>(initialValue);
  const [isHydrated, setIsHydrated] = useState(false);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());

  // Load from AsyncStorage on mount
  useEffect(() => {
    (async () => {
      try {
        // await AsyncStorage.removeItem('categories');
        const stored = await AsyncStorage.getItem(key);
        if (stored !== null) {
          setState(JSON.parse(stored));
        }
      } catch (e) {
        console.error(`AsyncStorage read error for ${key}:`, e);
      } finally {
        setIsHydrated(true);
      }
    })();
  }, [key]);

  // Keep storage writes out of React's state updater, which React may invoke more
  // than once, and serialize them so a slower earlier write cannot win a race.
  const setPersistedState = useCallback((value: T | ((prev: T) => T)) => {
    setState(value);
  }, []);

  useEffect(() => {
    if (!isHydrated) return;

    const serialized = JSON.stringify(state);
    writeQueue.current = writeQueue.current
      .then(() => AsyncStorage.setItem(key, serialized))
      .catch((error) => {
        console.error(`AsyncStorage write error for ${key}:`, error);
      });
  }, [isHydrated, key, state]);

  return [state, setPersistedState, isHydrated] as const;
}
