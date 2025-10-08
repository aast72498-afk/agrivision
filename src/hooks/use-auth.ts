"use client";

import { useContext } from 'react';
import { AuthContext } from '@/components/providers';

// This is a mock hook.
// To re-enable Firebase Authentication, you will need to
// 1. Enable Email/Password and Anonymous sign-in providers in your Firebase console.
// 2. Restore the original `use-auth.ts`, `providers.tsx`, and other related files.
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    // This is a fallback and should not be hit in normal operation
    // if the AuthProvider is correctly wrapping the app.
    return { user: null, loading: false, appId: '', auth: null };
  }
  return context;
};
