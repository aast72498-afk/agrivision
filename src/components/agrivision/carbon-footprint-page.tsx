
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
import { collection, doc, serverTimestamp, query, orderBy } from 'firebase/firestore';
import type { ActivityLog, CarbonPractice, UserProfile } from '@/types';
import { Leaf, Award, BarChart, PlusCircle, Lightbulb, Info } from 'lucide-react';
import { format } from 'date-fns';
import { calculateCarbonCredits, type CalculateCarbonCreditsOutput } from '@/ai/flows/calculate-carbon-credits';
import { Skeleton } from '../ui/skeleton';
import { Textarea } from '../ui/textarea';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { practices as defaultPractices } from '@/lib/carbon-practices.json';


const activitySchema = z.object({
  activityName: z.string().min(1, 'Please select an activity.'),
  area: z.coerce.number().positive('Area must be a positive number.'),
  pesticideUsed: z.string().optional(),
  pesticideAmount: z.coerce.number().optional(),
  notes: z.string().optional(),
});
type ActivityFormValues = z.infer<typeof activitySchema>;

const statusExplanations = {
  Pending: "This activity is awaiting verification by an expert or an automated system.",
  Verified: "This activity has been verified and the carbon credits are confirmed.",
  Rejected: "This activity was reviewed and could not be verified.",
};

export function CarbonFootprintPage() {
  const { user } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [latestAdvice, setLatestAdvice] = useState<string | null>(null);

  const userProfileRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid, 'profiles', 'main') : null, [user, firestore]);
  const activitiesRef = useMemoFirebase(() => user ? collection(firestore, 'users', user.uid, 'activities') : null, [user, firestore]);
  
  const activitiesQuery = useMemoFirebase(() => activitiesRef ? query(activitiesRef, orderBy('date', 'desc')) : null, [activitiesRef]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: activities, isLoading: areActivitiesLoading } = useCollection<ActivityLog>(activitiesQuery);
  
  const practices: CarbonPractice[] = defaultPractices;
  const arePracticesLoading = false;
  
  const [leaderboard, setLeaderboard] = useState<{ fullName: string, carbonCredits: number, userId: string }[]>([]);
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);


  const { register, handleSubmit, reset, control, formState: { errors, isSubmitting } } = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: {
        activityName: undefined,
        area: 0,
        pesticideUsed: '',
        pesticideAmount: 0,
        notes: ''
    }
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
        pesticideUsed: data.pesticideUsed,
        pesticideAmount: data.pesticideAmount,
        notes: data.notes,
      });

      const newActivity: Omit<ActivityLog, 'id'> = {
        userId: user.uid,
        activityName: data.activityName,
        date: serverTimestamp(),
        estimatedCO2SavedKg: calculationResult.estimatedCO2SavedKg,
        rewardPoints: calculationResult.rewardPoints,
        verificationStatus: 'Pending',
      };

      if (activitiesRef) {
        addDocumentNonBlocking(activitiesRef, newActivity);
      }
      
      const newTotalCredits = (userProfile.carbonCredits || 0) + calculationResult.rewardPoints;
      if(userProfileRef) {
        setDocumentNonBlocking(userProfileRef, { carbonCredits: newTotalCredits }, { merge: true });
      }

      toast({ 
        title: `Success! ${calculationResult.rewardPoints} credits earned.`, 
        description: "Your new advice is now available on the dashboard.",
      });

      setLatestAdvice(calculationResult.reductionAdvice);
      reset({ activityName: undefined, area: 0, pesticideUsed: '', pesticideAmount: 0, notes: ''});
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

  const isLoading = isProfileLoading || areActivitiesLoading || isLeaderboardLoading;
  
  const userRank = useMemo(() => {
    if (!user || leaderboard.length === 0) return 'N/A';
    const rank = leaderboard.findIndex(u => u.userId === user.uid) + 1;
    return rank > 0 ? `#${rank}` : 'N/A';
  }, [leaderboard, user]);


  return (
    <TooltipProvider>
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
                <CardDescription>Record a climate-smart activity to earn credits and get AI-powered advice.</CardDescription>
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
                        <Input id="area" type="number" step="0.1" {...register('area')} placeholder="e.g., 10.5" />
                         {errors.area && <p className="text-sm text-destructive">{errors.area.message}</p>}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="pesticideUsed">Pesticide Used (optional)</Label>
                        <Input id="pesticideUsed" {...register('pesticideUsed')} placeholder="e.g., Neem Oil, Glysophate" />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="pesticideAmount">Pesticide Amount (L/kg, optional)</Label>
                        <Input id="pesticideAmount" type="number" step="0.1" {...register('pesticideAmount')} placeholder="e.g., 2.5" />
                    </div>
                     <div className="space-y-2">
                        <Label htmlFor="notes">Additional Notes (optional)</Label>
                        <Textarea id="notes" {...register('notes')} placeholder="e.g., Applied after heavy rainfall." />
                    </div>
                </CardContent>
                <CardFooter>
                    <Button type="submit" disabled={isSubmitting || arePracticesLoading} className="w-full">
                        {isSubmitting ? 'Submitting...' : 'Log Activity & Get Advice'}
                    </Button>
                </CardFooter>
            </form>
        </Card>
        
        <div className="lg:col-span-2 space-y-8">
            {latestAdvice && (
              <Card className="bg-accent/10 border-accent">
                  <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-accent-foreground"><Lightbulb /> Your New AI-Powered Advice</CardTitle>
                  </CardHeader>
                  <CardContent>
                      <p className="text-accent-foreground/90">{latestAdvice}</p>
                  </CardContent>
              </Card>
            )}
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
            <Card>
                <CardHeader>
                    <CardTitle>Activity History</CardTitle>
                    <CardDescription>A log of your recent climate-smart activities.</CardDescription>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Activity</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>CO2 Saved (kg)</TableHead>
                                <TableHead>Credits Earned</TableHead>
                                <TableHead className="flex items-center gap-1">
                                  Status <Info className="w-4 h-4 text-muted-foreground" />
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                             {areActivitiesLoading ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">Loading history...</TableCell>
                                </TableRow>
                             ) : activities && activities.length > 0 ? (
                                activities.map(activity => (
                                    <TableRow key={activity.id}>
                                        <TableCell className="font-medium">{activity.activityName}</TableCell>
                                        <TableCell>{activity.date ? format(new Date(activity.date.seconds * 1000), 'MMM d, yyyy') : 'N/A'}</TableCell>
                                        <TableCell>{activity.estimatedCO2SavedKg.toFixed(2)}</TableCell>
                                        <TableCell>{activity.rewardPoints}</TableCell>
                                        <TableCell>
                                          <Tooltip>
                                            <TooltipTrigger>
                                              <span className={`px-2 py-1 text-xs rounded-full ${
                                                  activity.verificationStatus === 'Verified' ? 'bg-green-100 text-green-800' 
                                                : activity.verificationStatus === 'Rejected' ? 'bg-red-100 text-red-800'
                                                : 'bg-yellow-100 text-yellow-800'
                                              }`}>
                                                  {activity.verificationStatus}
                                              </span>
                                            </TooltipTrigger>
                                            <TooltipContent>
                                              <p>{statusExplanations[activity.verificationStatus]}</p>
                                            </TooltipContent>
                                          </Tooltip>
                                        </TableCell>
                                    </TableRow>
                                ))
                             ) : (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-24 text-center">
                                        You haven't logged any activities yet.
                                    </TableCell>
                                </TableRow>
                             )}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>
        </div>
      </div>
    </div>
    </TooltipProvider>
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
        </TableRow>
    ))
);

    