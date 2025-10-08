"use client";

import React, { useState, useEffect, createContext } from 'react';
import { getAuth, onAuthStateChanged, signInAnonymously, signInWithCustomToken, User } from 'firebase/auth';
import { firebaseApp } from '@/firebase/client';
import type { AuthContextType } from '@/types';

export const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  appId: '',
});

export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [appId] = useState(process.env.NEXT_PUBLIC_APP_ID ?? '__APP_ID__');

  useEffect(() => {
    const auth = getAuth(firebaseApp);
    const initialAuthToken = process.env.NEXT_PUBLIC_INITIAL_AUTH_TOKEN;

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });

    const signIn = async () => {
      if (auth.currentUser) {
        setUser(auth.currentUser);
        setLoading(false);
        return;
      }

      try {
        if (initialAuthToken) {
          await signInWithCustomToken(auth, initialAuthToken);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Failed to sign in:", error);
      } finally {
        setLoading(false);
      }
    };

    signIn();

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, appId }}>
      {children}
    </AuthContext.Provider>
  );
}
