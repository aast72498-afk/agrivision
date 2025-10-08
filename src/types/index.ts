import type { User, Auth } from 'firebase/auth';

export type UserProfile = {
  fullName: string;
  farmName: string;
  location: string;
  phone: string;
  farmSize: number;
  email: string;
};

export type UserPreferences = {
  unitSystem: 'metric' | 'imperial';
  notifications: {
    sms: boolean;
    email: boolean;
    push: boolean;
  };
};

export type ScanResult = {
  id: string;
  timestamp: string; // ISO string
  cropName: string;
  diagnosis: string;
  advice: string;
  imageThumbnail: string;
};

export type AnalyzeCropImageAndProvideAdviceOutput = {
  cropName: string;
  diagnosis: string;
  advice: string;
};

export type ViewType = 'home' | 'dashboard' | 'scan' | 'profile' | 'carbon' | 'leaderboard' | 'weather';

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  appId: string;
  auth: Auth | null;
}
