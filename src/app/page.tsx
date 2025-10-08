"use client";

import { useState } from 'react';
import { Header } from '@/components/agrivision/header';
import { HomePage } from '@/components/agrivision/home-page';
import { DashboardPage } from '@/components/agrivision/dashboard-page';
import { ScanCropPage } from '@/components/agrivision/scan-crop-page';
import { ProfilePage } from '@/components/agrivision/profile-page';
import { PlaceholderPage } from '@/components/agrivision/placeholder-page';
import { Footer } from '@/components/agrivision/footer';
import { useAuth } from '@/hooks/use-auth';
import { AuthDialog } from '@/components/agrivision/auth-dialog';
import type { ViewType } from '@/types';

export default function Home() {
  const [activeView, setActiveView] = useState<ViewType>('home');
  const { user, loading } = useAuth();
  const [isAuthDialogOpen, setAuthDialogOpen] = useState(false);

  const handleNavigate = (view: ViewType) => {
    if (view === 'profile' && !user) {
      setAuthDialogOpen(true);
    } else {
      setActiveView(view);
    }
  };

  return (
    <>
      <div className="flex flex-col min-h-screen bg-background">
        <Header activeView={activeView} setActiveView={handleNavigate} setAuthDialogOpen={setAuthDialogOpen} />
        <main className="flex-grow">
          {activeView === 'home' && <HomePage setActiveView={handleNavigate} />}
          {activeView === 'dashboard' && <DashboardPage />}
          {activeView === 'scan' && <ScanCropPage />}
          {activeView === 'profile' && user && <ProfilePage />}
          {(activeView === 'carbon' || activeView === 'leaderboard' || activeView === 'weather') && (
            <PlaceholderPage view={activeView} />
          )}
        </main>
        <Footer />
      </div>
      <AuthDialog open={isAuthDialogOpen} onOpenChange={setAuthDialogOpen} onLoginSuccess={() => setActiveView('profile')} />
    </>
  );
}
