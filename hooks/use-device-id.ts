import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

// undefined = still resolving, null = no device id available on this device
export function useDeviceId(): string | null | undefined {
  const [deviceId, setDeviceId] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    async function load() {
      if (Platform.OS === 'ios') {
        const { getIosIdForVendorAsync } = await import('expo-application');
        setDeviceId(await getIosIdForVendorAsync());
      } else if (Platform.OS === 'android') {
        const { getAndroidId } = await import('expo-application');
        setDeviceId(getAndroidId());
      } else {
        // Web: persist a UUID in localStorage
        const KEY = 'swt_device_id';
        let id = localStorage.getItem(KEY);
        if (!id) {
          id = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
          localStorage.setItem(KEY, id);
        }
        setDeviceId(id);
      }
    }
    load();
  }, []);

  return deviceId;
}
