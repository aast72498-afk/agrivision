"use client";

import React, { useState, useEffect, createContext } from 'react';
import { getAuth, onAuthStateChanged, signInAnonymously, User, Auth } from 'firebase/auth';
import { firebaseApp } from '@/firebase/client';
import type { AuthContextType } from '@/types';

export const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  appId: '',
  auth: null,
});

export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [appId] = useState(process.env.NEXT_PUBLIC_APP_ID ?? '__APP_ID__');
  const [auth, setAuth] = useState<Auth | null>(null);

  useEffect(() => {
    const authInstance = getAuth(firebaseApp);
    setAuth(authInstance);

    const unsubscribe = onAuthStateChanged(authInstance, async (user) => {
      if (user) {
        setUser(user);
        setLoading(false);
      } else {
        try {
          // Try to sign in anonymously if no user is present
          const userCredential = await signInAnonymously(authInstance);
          setUser(userCredential.user);
        } catch (error) {
          console.error("Failed to sign in anonymously:", error);
        } finally {
          setLoading(false);
        }
      }
    });

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, appId, auth }}>
      {children}
    </AuthContext.Provider>
  );
}
