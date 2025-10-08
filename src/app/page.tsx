"use client";

import { useState } from 'react';
import { Header } from '@/components/agrivision/header';
import { HomePage } from '@/components/agrivision/home-page';
import { DashboardPage } from '@/components/agrivision/dashboard-page';
import { ScanCropPage } from '@/components/agrivision/scan-crop-page';
import { ProfilePage } from '@/components/agrivision/profile-page';
import { PlaceholderPage } from '@/components/agrivision/placeholder-page';
import { Footer } from '@/components/agrivision/footer';
import type { ViewType } from '@/types';

export default function Home() {
  const [activeView, setActiveView] = useState<ViewType>('home');

  const handleNavigate = (view: ViewType) => {
    setActiveView(view);
  };

  return (
    <>
      <div className="flex flex-col min-h-screen bg-background">
        <Header activeView={activeView} setActiveView={handleNavigate} />
        <main className="flex-grow">
          {activeView === 'home' && <HomePage setActiveView={handleNavigate} />}
          {activeView === 'dashboard' && <DashboardPage />}
          {activeView === 'scan' && <ScanCropPage />}
          {activeView === 'profile' && <ProfilePage />}
          {(activeView === 'carbon' || activeView === 'leaderboard' || activeView === 'weather') && (
            <PlaceholderPage view={activeView} />
          )}
        </main>
        <Footer />
      </div>
    </>
  );
}
