"use client";

import { Button } from '@/components/ui/button';
import { AgriVisionLogo } from './icons';
import { useAuth } from '@/hooks/use-auth';
import { getAuth, signOut } from 'firebase/auth';
import { cn } from '@/lib/utils';
import type { ViewType } from '@/types';
import { UserCircle, LogOut } from 'lucide-react';

interface HeaderProps {
  activeView: ViewType;
  setActiveView: (view: ViewType) => void;
  setAuthDialogOpen: (open: boolean) => void;
}

const navItems: { name: string; view: ViewType }[] = [
  { name: 'Home', view: 'home' },
  { name: 'Dashboard', view: 'dashboard' },
  { name: 'Scan Crop', view: 'scan' },
  { name: 'Carbon Footprint', view: 'carbon' },
  { name: 'Leaderboard', view: 'leaderboard' },
  { name: 'Weather & News', view: 'weather' },
];

export function Header({ activeView, setActiveView, setAuthDialogOpen }: HeaderProps) {
  const { user } = useAuth();
  const auth = getAuth();

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveView('home');
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container flex h-16 items-center">
        <div className="mr-4 flex items-center">
          <button onClick={() => setActiveView('home')} className="flex items-center gap-2">
            <AgriVisionLogo className="h-8 w-auto text-primary" />
            <span className="hidden font-bold sm:inline-block text-lg text-primary">
              AgriVision
            </span>
          </button>
        </div>
        <nav className="hidden md:flex items-center space-x-6 text-sm font-medium">
          {navItems.map((item) => (
            <button
              key={item.name}
              onClick={() => setActiveView(item.view)}
              className={cn(
                'transition-colors hover:text-primary',
                activeView === item.view ? 'text-primary font-semibold' : 'text-muted-foreground'
              )}
            >
              {item.name}
            </button>
          ))}
        </nav>
        <div className="flex flex-1 items-center justify-end space-x-2">
          {user ? (
            <>
              <Button variant="ghost" onClick={() => setActiveView('profile')}>
                <UserCircle className="mr-2 h-4 w-4" />
                Profile
              </Button>
              <Button variant="outline" onClick={handleSignOut}>
                 <LogOut className="mr-2 h-4 w-4" />
                Sign Out
              </Button>
            </>
          ) : (
            <Button onClick={() => setAuthDialogOpen(true)}>Login / Sign Up</Button>
          )}
        </div>
      </div>
    </header>
  );
}
