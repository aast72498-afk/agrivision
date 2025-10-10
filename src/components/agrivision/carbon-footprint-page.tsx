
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
import { collection, doc, serverTimestamp, query, orderBy, limit, writeBatch } from 'firebase/firestore';
import type { ActivityLog, CarbonPractice, UserProfile } from '@/types';
import { Leaf, Award, BarChart, PlusCircle } from 'lucide-react';
import { format } from 'date-fns';
import { calculateCarbonCredits } from '@/ai/flows/calculate-carbon-credits';
import { Skeleton } from '../ui/skeleton';
import { Textarea } from '../ui/textarea';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert';
import { practices as defaultPractices } from '@/lib/carbon-practices.json';
import { FirestorePermissionError } from '@/firebase/errors';
import { errorEmitter } from '@/firebase/error-emitter';


const activitySchema = z.object({
  activityName: z.string().min(1, 'Please select an activity.'),
  area: z.coerce.number().positive('Area must be a positive number.'),
  pesticideUsed: z.string().optional(),
  pesticideAmount: z.coerce.number().optional(),
  notes: z.string().optional(),
});
type ActivityFormValues = z.infer<typeof activitySchema>;

export function CarbonFootprintPage() {
  const { user } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();

  const userProfileRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid, 'profiles', 'main') : null, [user, firestore]);
  const activitiesRef = useMemoFirebase(() => user ? collection(firestore, 'users', user.uid, 'activities') : null, [user, firestore]);
  const practicesRef = useMemoFirebase(() => firestore ? collection(firestore, 'carbonPractices') : null, [firestore]);
  
  const activitiesQuery = useMemoFirebase(() => activitiesRef ? query(activitiesRef, orderBy('date', 'desc')) : null, [activitiesRef]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: activities, isLoading: areActivitiesLoading } = useCollection<ActivityLog>(activitiesQuery);
  const { data: practices, isLoading: arePracticesLoading } = useCollection<CarbonPractice>(practicesRef);
  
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

  useEffect(() => {
    // Bootstrap default practices if the collection is empty
    if (firestore && practices?.length === 0 && !arePracticesLoading) {
        const batch = writeBatch(firestore);
        defaultPractices.forEach(practice => {
            const docRef = doc(firestore, 'carbonPractices', practice.id);
            batch.set(docRef, practice);
        });
        
        batch.commit().then(() => {
            toast({ title: "Setup Complete", description: "Default carbon practices have been loaded." });
        }).catch(error => {
            const permissionError = new FirestorePermissionError({
              path: '/carbonPractices', // Path for batch write might not be specific to one doc
              operation: 'write',
              requestResourceData: defaultPractices,
            });
            errorEmitter.emit('permission-error', permissionError);
            toast({ variant: "destructive", title: "Setup Failed", description: "Could not load default practices." });
        });
    }
}, [practices, arePracticesLoading, firestore, toast]);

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
        description: (
            <Alert className="mt-2 border-0 px-0">
                <AlertTitle className="font-semibold">AI Advice:</AlertTitle>
                <AlertDescription>
                    {calculationResult.reductionAdvice}
                </AlertDescription>
            </Alert>
        ),
        duration: 9000,
      });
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

    

    