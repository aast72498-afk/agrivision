"use client";

import React, { useState, useEffect, createContext, useMemo } from 'react';
import type { User, Auth } from 'firebase/auth';
import type { AuthContextType } from '@/types';

export const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  appId: '',
  auth: null,
});

export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(false); // Changed to false to avoid loading state
  const [appId] = useState(process.env.NEXT_PUBLIC_APP_ID ?? '__APP_ID__');
  const [auth, setAuth] = useState<Auth | null>(null);

  const value = useMemo(() => ({ user, loading, appId, auth }), [user, loading, appId, auth]);

  // Firebase auth logic has been removed to prevent sign-in errors.
  // The app will now function as if no user is logged in.

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
