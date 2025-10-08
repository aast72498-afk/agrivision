"use client";

import { useState } from 'react';
import { Header } from '@/components/agrivision/header';
import { HomePage } from '@/components/agrivision/home-page';
import { DashboardPage } from '@/components/agrivision/dashboard-page';
import { ScanCropPage } from '@/components/agrivision/scan-crop-page';
import { ProfilePage } from '@/components/agrivision/profile-page';
import { PlaceholderPage } from '@/components/agrivision/placeholder-page';
import { Footer } from '@/components/agrivision/footer';
import { AuthDialog } from '@/components/agrivision/auth-dialog';
import type { ViewType } from '@/types';

export default function Home() {
  const [activeView, setActiveView] = useState<ViewType>('home');
  const [isAuthDialogOpen, setIsAuthDialogOpen] = useState(false);

  const handleNavigate = (view: ViewType) => {
    if (view === 'profile') {
        // Since auth is disabled, we open the dialog instead of showing a profile page.
        // In a real app, you'd check if the user is logged in.
        setIsAuthDialogOpen(true);
    } else {
        setActiveView(view);
    }
  };

  const renderActiveView = () => {
    // Show profile page only if a user were logged in. 
    // For now, navigating to 'profile' opens the auth dialog.
    // If you want to see the layout, you can temporarily change this.
    const isUserLoggedIn = false; 

    switch (activeView) {
      case 'home':
        return <HomePage setActiveView={handleNavigate} />;
      case 'dashboard':
        return <DashboardPage />;
      case 'scan':
        return <ScanCropPage />;
      case 'profile':
        return isUserLoggedIn ? <ProfilePage /> : <HomePage setActiveView={handleNavigate} />;
      case 'carbon':
      case 'leaderboard':
      case 'weather':
        return <PlaceholderPage view={activeView} />;
      default:
        return <HomePage setActiveView={handleNavigate} />;
    }
  }

  return (
    <>
      <div className="flex flex-col min-h-screen bg-background">
        <Header activeView={activeView} setActiveView={handleNavigate} />
        <main className="flex-grow">
          {renderActiveView()}
        </main>
        <Footer />
      </div>
      <AuthDialog open={isAuthDialogOpen} onOpenChange={setIsAuthDialogOpen} />
    </>
  );
}
