'use client';

import { useEffect } from 'react';
import { getAnalytics, isSupported } from 'firebase/analytics';
import { app } from '@/lib/firebase/client';

export function FirebaseAnalytics() {
  useEffect(() => {
    const firebaseApp = app;
    if (!firebaseApp) return;

    void isSupported()
      .then((supported) => {
        if (supported) getAnalytics(firebaseApp);
      })
      .catch((error: unknown) => {
        console.error('Firebase Analytics initialization failed:', error);
      });
  }, []);

  return null;
}
