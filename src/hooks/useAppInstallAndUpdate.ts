import { useCallback, useEffect, useRef, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallOutcome = 'prompted' | 'ios-guide' | 'manual-guide';

export function useAppInstallAndUpdate() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });
  const [isIOS, setIsIOS] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const initialVersionRef = useRef<string | null>(null);
  const hadControllerRef = useRef<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const checkStandalone = () => {
      setIsStandalone(
        standaloneQuery.matches ||
          (window.navigator as unknown as { standalone?: boolean }).standalone === true
      );
    };
    checkStandalone();
    standaloneQuery.addEventListener('change', checkStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIOSDevice =
      /iphone|ipad|ipod/.test(ua) ||
      (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    setIsIOS(isIOSDevice);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      standaloneQuery.removeEventListener('change', checkStandalone);
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkServerVersion = async () => {
      try {
        const res = await fetch('/api/version', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { version?: string };
        if (!data.version) return;
        if (initialVersionRef.current === null) {
          initialVersionRef.current = data.version;
        } else if (initialVersionRef.current !== data.version) {
          setUpdateAvailable(true);
        }
      } catch {
        // Offline or network transient; skip silently
      }
    };

    checkServerVersion();

    let regRef: ServiceWorkerRegistration | null = null;

    if ('serviceWorker' in navigator) {
      hadControllerRef.current = Boolean(navigator.serviceWorker.controller);

      const onControllerChange = () => {
        if (hadControllerRef.current) {
          setUpdateAvailable(true);
        } else {
          hadControllerRef.current = true;
        }
      };

      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          regRef = reg;
          reg.update().catch(() => {});
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setUpdateAvailable(true);
              }
            });
          });
        })
        .catch(() => {});

      const onVisibilityChange = () => {
        if (document.visibilityState === 'visible') {
          regRef?.update().catch(() => {});
          checkServerVersion();
        }
      };

      document.addEventListener('visibilitychange', onVisibilityChange);
      const interval = window.setInterval(() => {
        regRef?.update().catch(() => {});
        checkServerVersion();
      }, 45000);

      return () => {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        window.clearInterval(interval);
      };
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        checkServerVersion();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    const interval = window.setInterval(checkServerVersion, 45000);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(interval);
    };
  }, []);

  const triggerInstall = useCallback(async (): Promise<InstallOutcome> => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsStandalone(true);
        setDeferredPrompt(null);
      }
      return 'prompted';
    }
    if (isIOS) {
      return 'ios-guide';
    }
    return 'manual-guide';
  }, [deferredPrompt, isIOS]);

  const applyUpdate = useCallback(() => {
    window.location.reload();
  }, []);

  return {
    isStandalone,
    isIOS,
    hasNativePrompt: Boolean(deferredPrompt),
    updateAvailable,
    triggerInstall,
    applyUpdate,
  };
}
