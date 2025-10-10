"use client";

import { useState, useEffect, useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { useFirestore, useCollection, useDoc, useMemoFirebase, addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase';
import { collection, doc, serverTimestamp, query, orderBy, limit } from 'firebase/firestore';
import type { ActivityLog, CarbonPractice, UserProfile } from '@/types';
import { Leaf, Award, BarChart, PlusCircle } from 'lucide-react';
import { format } from 'date-fns';
import { calculateCarbonCredits } from '@/ai/flows/calculate-carbon-credits';
import { Skeleton } from '../ui/skeleton';

const activitySchema = z.object({
  activityName: z.string().min(1, 'Please select an activity.'),
  area: z.coerce.number().positive('Area must be a positive number.'),
});
type ActivityFormValues = z.infer<typeof activitySchema>;

export function CarbonFootprintPage() {
  const { user } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid, 'profiles', 'main') : null, [user, firestore]);
  const activitiesRef = useMemoFirebase(() => user ? collection(firestore, 'users', user.uid, 'activities') : null, [user, firestore]);
  const practicesRef = useMemoFirebase(() => collection(firestore, 'carbonPractices'), [firestore]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: activities, isLoading: areActivitiesLoading } = useCollection<ActivityLog>(activitiesRef);
  const { data: practices, isLoading: arePracticesLoading } = useCollection<CarbonPractice>(practicesRef);
  
  // For now, the leaderboard is disabled to prevent permission errors.
  // A more robust solution would involve a separate public collection for leaderboard data.
  const [leaderboard, setLeaderboard] = useState<{ fullName: string, carbonCredits: number, userId: string }[]>([]);
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);


  const { register, handleSubmit, reset, control, formState: { errors, isSubmitting } } = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
  });

  const onSubmit = async (data: ActivityFormValues) => {
    if (!user || !userProfile || !practices) return;

    const selectedPractice = practices.find(p => p.name === data.activityName);
    if (!selectedPractice) {
      toast({ variant: 'destructive', title: 'Error', description: 'Selected practice not found.' });
      return;
    }

    try {
      const calculationResult = await calculateCarbonCredits({
        activityName: data.activityName,
        area: data.area,
        practiceFactor: selectedPractice.baseFactor,
      });

      const newActivity: Omit<ActivityLog, 'id'> = {
        userId: user.uid,
        activityName: data.activityName,
        date: serverTimestamp(),
        estimatedCO2SavedKg: calculationResult.estimatedCO2SavedKg,
        rewardPoints: calculationResult.rewardPoints,
        verificationStatus: 'Pending',
      };

      await addDocumentNonBlocking(activitiesRef!, newActivity);

      const newTotalCredits = (userProfile.carbonCredits || 0) + calculationResult.rewardPoints;
      await setDocumentNonBlocking(userProfileRef!, { carbonCredits: newTotalCredits }, { merge: true });

      toast({ title: 'Success', description: `Activity logged! You've earned ${calculationResult.rewardPoints} credits.` });
      reset();
    } catch (error) {
      console.error('Failed to log activity:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not log activity.' });
    }
  };

  const carbonSavedThisMonth = useMemo(() => {
    if (!activities) return 0;
    const currentMonth = new Date().getMonth();
    return activities
      .filter(act => act.date && new Date(act.date.seconds * 1000).getMonth() === currentMonth)
      .reduce((sum, act) => sum + act.estimatedCO2SavedKg, 0);
  }, [activities]);

  const isLoading = isProfileLoading || areActivitiesLoading || arePracticesLoading || isLeaderboardLoading;
  
  const userRank = useMemo(() => {
    if (!user || leaderboard.length === 0) return 'N/A';
    const rank = leaderboard.findIndex(u => u.userId === user.uid) + 1;
    return rank > 0 ? `#${rank}` : 'N/A';
  }, [leaderboard, user]);


  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <h1 className="text-3xl font-bold">Carbon Credit Tracker</h1>
      
      {isLoading ? <DashboardSkeleton /> : (
        <div className="grid gap-6 md:grid-cols-3">
            <StatCard title="Carbon Saved This Month" value={`${carbonSavedThisMonth.toFixed(1)} kg`} icon={Leaf} />
            <StatCard title="Total Credits Earned" value={`${(userProfile?.carbonCredits || 0).toFixed(1)}`} icon={Award} />
            <StatCard title="Leaderboard Position" value={userRank} icon={BarChart} />
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-8 items-start">
        <Card className="lg:col-span-1">
            <CardHeader>
                <CardTitle className="flex items-center gap-2"><PlusCircle /> Log New Activity</CardTitle>
                <CardDescription>Record a climate-smart activity to earn credits.</CardDescription>
            </CardHeader>
            <form onSubmit={handleSubmit(onSubmit)}>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label>Activity Type</Label>
                        <Controller
                            control={control}
                            name="activityName"
                            render={({ field }) => (
                                <Select onValueChange={field.onChange} value={field.value} disabled={arePracticesLoading}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select a practice..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {practices?.map(p => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            )}
                        />
                        {errors.activityName && <p className="text-sm text-destructive">{errors.activityName.message}</p>}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="area">Area ({userProfile?.unitSystem === 'metric' ? 'Hectares' : 'Acres'})</Label>
                        <Input id="area" type="number" {...register('area')} placeholder="e.g., 10.5" />
                         {errors.area && <p className="text-sm text-destructive">{errors.area.message}</p>}
                    </div>
                </CardContent>
                <CardFooter>
                    <Button type="submit" disabled={isSubmitting || arePracticesLoading} className="w-full">
                        {isSubmitting ? 'Submitting...' : 'Log Activity & Earn Credits'}
                    </Button>
                </CardFooter>
            </form>
        </Card>
        
        <div className="lg:col-span-2 space-y-8">
            <Card>
                <CardHeader>
                    <CardTitle>Activity History</CardTitle>
                    <CardDescription>Your recent climate-smart activities.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Activity</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>CO₂ Saved (kg)</TableHead>
                                <TableHead>Credits</TableHead>
                                <TableHead>Status</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {areActivitiesLoading ? <TableSkeleton /> : activities && activities.length > 0 ? activities.map(act => (
                                <TableRow key={act.id}>
                                    <TableCell>{act.activityName}</TableCell>
                                    <TableCell>{act.date ? format(new Date(act.date.seconds * 1000), 'PPP') : 'N/A'}</TableCell>
                                    <TableCell>{act.estimatedCO2SavedKg.toFixed(2)}</TableCell>
                                    <TableCell>{act.rewardPoints}</TableCell>
                                    <TableCell>{act.verificationStatus}</TableCell>
                                </TableRow>
                            )) : <TableRow><TableCell colSpan={5} className="text-center h-24">No activities logged yet.</TableCell></TableRow>}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
             <Card>
                <CardHeader>
                    <CardTitle>District Leaderboard</CardTitle>
                    <CardDescription>Top carbon savers in your area. (Coming Soon)</CardDescription>
                </CardHeader>
                <CardContent>
                     <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Rank</TableHead>
                                <TableHead>Farmer</TableHead>
                                <TableHead>Carbon Credits</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                             {isLeaderboardLoading ? <TableSkeleton /> : leaderboard.length > 0 ? leaderboard.map((u, index) => (
                                <TableRow key={u.userId}>
                                    <TableCell>#{index + 1}</TableCell>
                                    <TableCell>{u.fullName}</TableCell>
                                    <TableCell>{u.carbonCredits?.toFixed(1)}</TableCell>
                                </TableRow>
                            )) : <TableRow><TableCell colSpan={3} className="text-center h-24">Leaderboard data is not available right now.</TableCell></TableRow>}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}

const StatCard = ({ title, value, icon: Icon }: { title: string, value: string, icon: React.ElementType }) => (
    <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">{title}</CardTitle>
            <Icon className="h-5 w-5 text-muted-foreground" />
        </CardHeader>
        <CardContent>
            <div className="text-2xl font-bold">{value}</div>
        </CardContent>
    </Card>
);

const DashboardSkeleton = () => (
    <div className="grid gap-6 md:grid-cols-3">
        {[...Array(3)].map((_, i) => (
             <Card key={i}><CardHeader><Skeleton className="h-5 w-3/4" /></CardHeader><CardContent><Skeleton className="h-8 w-1/2" /></CardContent></Card>
        ))}
    </div>
);

const TableSkeleton = () => (
    [...Array(3)].map((_, i) => (
        <TableRow key={i}>
            <TableCell><Skeleton className="h-5 w-full" /></TableCell>
            <TableCell><Skeleton className="h-5 w-full" /></TableCell>
            <TableCell><Skeleton className="h-5 w-full" /></TableCell>
            <TableCell><Skeleton className="h-5 w-full" /></TableCell>
            <TableCell><Skeleton className="h-5 w-full" /></TableCell>
        </TableRow>
    ))
);

    