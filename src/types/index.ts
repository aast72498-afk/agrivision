import type { User, Auth } from 'firebase/auth';

export type UserProfile = {
  id: string;
  userId: string;
  fullName: string;
  farmName: string;
  location: string;
  phone: string;
  farmSize: number;
  unitSystem: 'metric' | 'imperial';
  smsNotificationsEnabled: boolean;
  emailNotificationsEnabled: boolean;
  pushNotificationsEnabled: boolean;
};

export type ScanResult = {
  id: string;
  userId: string;
  timestamp: string; // ISO string
  cropName: string;
  diagnosis: string;
  advice: string;
  imageThumbnail: string;
};

export type AnalyzeCropImageAndProvideAdviceOutput = {
  cropName: string;
  diagnosis: string;
  healthScore: number;
  advice: string;
  climatePrediction: string;
  climateAffect: string;
  pesticidesInIndia: string;
  pesticideUses: string;
  summary: string;
};

export type AnalyzeSandImageAndProvideAdviceOutput = {
  capacityToGrow: string;
  pesticidesForGrowth: string;
  waterNeeded: string;
  waterPercentage: number;
  nutrientLevel: number;
};

export type ViewType = 'home' | 'dashboard' | 'scan' | 'profile' | 'carbon' | 'leaderboard' | 'weather';

export interface AuthContextType {
  user: User | null;
  loading: boolean;
  appId: string;
  auth: Auth | null;
}

    
