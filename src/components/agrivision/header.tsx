"use client";

import { Button } from '@/components/ui/button';
import { AgriVisionLogo } from './icons';
import { cn } from '@/lib/utils';
import type { ViewType } from '@/types';
import { useAuth } from '@/hooks/use-auth';
import { getAuth, signOut } from 'firebase/auth';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { User as UserIcon, LogOut, Languages } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '../ui/avatar';
import { ThemeToggle } from './theme-toggle';


interface HeaderProps {
  activeView: ViewType;
  setActiveView: (view: ViewType) => void;
  onSignInClick: () => void;
}

const navItems: { name: string; view: ViewType }[] = [
  { name: 'Home', view: 'home' },
  { name: 'Dashboard', view: 'dashboard' },
  { name: 'Scan Crop & Sand (Analyze Risk)', view: 'scan' },
  { name: 'My Crops', view: 'crops'},
  { name: 'Carbon Footprint', view: 'carbon' },
  { name: 'Leaderboard', view: 'leaderboard' },
  { name: 'Weather & News', view: 'weather' },
];

export function Header({ activeView, setActiveView, onSignInClick }: HeaderProps) {
  const { user, auth } = useAuth();

  const handleSignOut = () => {
    if (auth) {
      signOut(auth);
      setActiveView('home');
    }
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
        <div className="flex items-center gap-2">
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon">
                  <Languages className="h-[1.2rem] w-[1.2rem]" />
                  <span className="sr-only">Change language</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem>English</DropdownMenuItem>
                <DropdownMenuItem>हिन्दी</DropdownMenuItem>
                <DropdownMenuItem>मराठी</DropdownMenuItem>
                <DropdownMenuItem>தமிழ்</DropdownMenuItem>
                <DropdownMenuItem>ગુજરાતી</DropdownMenuItem>
                <DropdownMenuItem>മലയാളം</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            {user ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="relative h-8 w-8 rounded-full">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={user.photoURL ?? undefined} alt={user.displayName ?? "User"} />
                      <AvatarFallback>{user.email?.charAt(0).toUpperCase() ?? 'U'}</AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-56" align="end" forceMount>
                  <DropdownMenuLabel className="font-normal">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-medium leading-none">{user.displayName ?? 'Agri-User'}</p>
                      <p className="text-xs leading-none text-muted-foreground">
                        {user.email}
                      </p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setActiveView('profile')}>
                    <UserIcon className="mr-2 h-4 w-4" />
                    <span>Profile</span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleSignOut}>
                    <LogOut className="mr-2 h-4 w-4" />
                    <span>Log out</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button onClick={onSignInClick}>
                  Sign In
              </Button>
            )}
        </div>
      </div>
    </header>
  );
}
