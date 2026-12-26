import { useCallback, useEffect, useRef, useState } from 'react';
import { DeviceStatusSnapshot } from '../types';

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

interface NavigatorWithExtras extends Navigator {
  getBattery?: () => Promise<BatteryManagerLike>;
  connection?: {
    effectiveType?: string;
    downlink?: number;
    addEventListener?: (type: string, cb: () => void) => void;
    removeEventListener?: (type: string, cb: () => void) => void;
  };
}

export function useDeviceStatus() {
  const torchStreamRef = useRef<MediaStream | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);

  const [status, setStatus] = useState<DeviceStatusSnapshot>(() => {
    const nav = typeof navigator !== 'undefined' ? (navigator as NavigatorWithExtras) : undefined;
    const ua = nav?.userAgent || '';
    return {
      batteryLevel: null,
      batteryCharging: null,
      batterySupported: Boolean(nav?.getBattery),
      storageUsedMB: null,
      storageQuotaMB: null,
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      connectionType: nav?.connection?.effectiveType || 'unknown',
      downlinkMbps: nav?.connection?.downlink ?? null,
      torchSupported: Boolean(nav?.mediaDevices?.getUserMedia),
      torchActive: false,
      wakeLockSupported: Boolean(nav?.wakeLock),
      wakeLockActive: false,
      userAgent: ua,
      isAndroid: /android/i.test(ua),
    };
  });

  const refreshStorage = useCallback(async () => {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        setStatus((prev) => ({
          ...prev,
          storageUsedMB: est.usage !== undefined ? Math.round((est.usage / (1024 * 1024)) * 10) / 10 : null,
          storageQuotaMB: est.quota !== undefined ? Math.round(est.quota / (1024 * 1024)) : null,
        }));
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    const nav = navigator as NavigatorWithExtras;
    let batteryRef: BatteryManagerLike | null = null;

    const updateBattery = () => {
      if (!batteryRef) return;
      setStatus((prev) => ({
        ...prev,
        batteryLevel: Math.round(batteryRef!.level * 100),
        batteryCharging: batteryRef!.charging,
        batterySupported: true,
      }));
    };

    if (nav.getBattery) {
      nav
        .getBattery()
        .then((b) => {
          batteryRef = b;
          updateBattery();
          b.addEventListener('levelchange', updateBattery);
          b.addEventListener('chargingchange', updateBattery);
        })
        .catch(() => {
          setStatus((prev) => ({ ...prev, batterySupported: false }));
        });
    }

    refreshStorage();

    const updateNetwork = () => {
      setStatus((prev) => ({
        ...prev,
        online: navigator.onLine,
        connectionType: nav.connection?.effectiveType || (navigator.onLine ? 'online' : 'offline'),
        downlinkMbps: nav.connection?.downlink ?? null,
      }));
    };

    window.addEventListener('online', updateNetwork);
    window.addEventListener('offline', updateNetwork);
    nav.connection?.addEventListener?.('change', updateNetwork);

    return () => {
      batteryRef?.removeEventListener('levelchange', updateBattery);
      batteryRef?.removeEventListener('chargingchange', updateBattery);
      window.removeEventListener('online', updateNetwork);
      window.removeEventListener('offline', updateNetwork);
      nav.connection?.removeEventListener?.('change', updateNetwork);
      torchStreamRef.current?.getTracks().forEach((t) => t.stop());
      wakeLockRef.current?.release().catch(() => {});
    };
  }, [refreshStorage]);

  const setFlashlight = useCallback(async (desired: 'on' | 'off' | 'toggle'): Promise<{ ok: boolean; active: boolean; message: string }> => {
    const shouldEnable = desired === 'toggle' ? !torchStreamRef.current : desired === 'on';

    if (!shouldEnable) {
      if (torchStreamRef.current) {
        torchStreamRef.current.getTracks().forEach((t) => t.stop());
        torchStreamRef.current = null;
      }
      setStatus((prev) => ({ ...prev, torchActive: false }));
      return { ok: true, active: false, message: 'Flashlight turned off.' };
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      return { ok: false, active: false, message: 'Camera/torch API is not available on this device or browser.' };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
      });
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };

      if (!capabilities?.torch) {
        stream.getTracks().forEach((t) => t.stop());
        setStatus((prev) => ({ ...prev, torchSupported: false, torchActive: false }));
        return {
          ok: false,
          active: false,
          message: 'This device camera does not expose hardware torch control via browser (supported on most Android Chrome devices or native APK).',
        };
      }

      await track.applyConstraints({ advanced: [{ torch: true } as MediaTrackConstraintSet] });
      torchStreamRef.current = stream;
      setStatus((prev) => ({ ...prev, torchSupported: true, torchActive: true }));
      return { ok: true, active: true, message: 'Flashlight turned on.' };
    } catch (err) {
      const name = (err as { name?: string })?.name || '';
      const msg =
        name === 'NotAllowedError'
          ? 'Camera permission denied. Allow camera access in browser/Android settings to control the flashlight.'
          : 'Could not enable flashlight on this device.';
      return { ok: false, active: false, message: msg };
    }
  }, []);

  const toggleWakeLock = useCallback(async (): Promise<{ ok: boolean; active: boolean; message: string }> => {
    const nav = navigator as NavigatorWithExtras;
    if (wakeLockRef.current) {
      await wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
      setStatus((prev) => ({ ...prev, wakeLockActive: false }));
      return { ok: true, active: false, message: 'Screen wake lock released.' };
    }
    if (!nav.wakeLock) {
      return { ok: false, active: false, message: 'Screen wake lock is not supported in this browser.' };
    }
    try {
      const lock = await nav.wakeLock.request('screen');
      wakeLockRef.current = lock;
      lock.addEventListener('release', () => {
        wakeLockRef.current = null;
        setStatus((prev) => ({ ...prev, wakeLockActive: false }));
      });
      setStatus((prev) => ({ ...prev, wakeLockActive: true }));
      return { ok: true, active: true, message: 'Screen will stay awake while ZARA is open.' };
    } catch {
      return { ok: false, active: false, message: 'Could not acquire screen wake lock.' };
    }
  }, []);

  return {
    status,
    refreshStorage,
    setFlashlight,
    toggleWakeLock,
  };
}
