"use client";

import { Button } from '@/components/ui/button';
import { AgriVisionLogo } from './icons';
import { cn } from '@/lib/utils';
import type { ViewType } from '@/types';

interface HeaderProps {
  activeView: ViewType;
  setActiveView: (view: ViewType) => void;
}

const navItems: { name: string; view: ViewType }[] = [
  { name: 'Home', view: 'home' },
  { name: 'Dashboard', view: 'dashboard' },
  { name: 'Scan Crop', view: 'scan' },
  { name: 'Carbon Footprint', view: 'carbon' },
  { name: 'Leaderboard', view: 'leaderboard' },
  { name: 'Weather & News', view: 'weather' },
];

export function Header({ activeView, setActiveView }: HeaderProps) {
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
        <nav className="flex-1 items-center space-x-6 text-sm font-medium hidden md:flex">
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
        <div className="flex items-center gap-4">
             <Button onClick={() => setActiveView('profile')}>
                Sign In
            </Button>
        </div>
      </div>
    </header>
  );
}
