
"use client";

import { useState, useMemo, useRef, useEffect } from 'react';
import { useForm, Controller, useWatch } from 'react-hook-form';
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
import { getStorage, ref, uploadString, getDownloadURL } from 'firebase/storage';
import type { ActivityLog, CarbonPractice, UserProfile, LeaderboardEntry, CalculateCarbonCreditsOutput } from '@/types';
import { Leaf, Award, BarChart, PlusCircle, Lightbulb, Image as ImageIcon, CheckCircle, XCircle, Upload, TrendingUp, Info } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { calculateCarbonCredits } from '@/ai/flows/calculate-carbon-credits';
import { Skeleton } from '../ui/skeleton';
import { Textarea } from '../ui/textarea';
import { practices as defaultPractices } from '@/lib/carbon-practices.json';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '../ui/tooltip';
import { cn } from '@/lib/utils';
import { Badge } from '../ui/badge';
import { Bar, ResponsiveContainer, XAxis, YAxis, Tooltip as RechartsTooltip, BarChart as RechartsBarChart } from 'recharts';


const activitySchema = z.object({
  activityName: z.string().min(1, 'Please select an activity.'),
  area: z.coerce.number().positive('Area must be a positive number.'),
  pesticideUsed: z.string().optional(),
  pesticideAmount: z.coerce.number().optional(),
  notes: z.string().optional(),
  activityPhoto: z.any().refine(files => files?.length > 0, 'Activity photo is required.'),
  cropPhoto: z.any().refine(files => files?.length > 0, 'Crop photo is required.'),
  pesticidePhoto: z.any().refine(files => files?.length > 0, 'Pesticide photo or receipt is required.'),
});

type ActivityFormValues = z.infer<typeof activitySchema>;

const fileToDataUri = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
};

export function CarbonFootprintPage() {
  const { user } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [latestAdvice, setLatestAdvice] = useState<CalculateCarbonCreditsOutput | null>(null);

  const userProfileRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid, 'profiles', 'main') : null, [user, firestore]);
  const activitiesRef = useMemoFirebase(() => user ? collection(firestore, 'users', user.uid, 'activities') : null, [user, firestore]);
  const activitiesQuery = useMemoFirebase(() => activitiesRef ? query(activitiesRef, orderBy('date', 'desc'), limit(5)) : null, [activitiesRef]);
  const leaderboardRef = useMemoFirebase(() => firestore ? collection(firestore, 'leaderboard') : null, [firestore]);
  const leaderboardQuery = useMemoFirebase(() => leaderboardRef ? query(leaderboardRef, orderBy('carbonCredits', 'desc'), limit(5)) : null, [leaderboardRef]);
  
  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: activities, isLoading: areActivitiesLoading } = useCollection<ActivityLog>(activitiesQuery);
  const { data: leaderboard, isLoading: isLeaderboardLoading } = useCollection<LeaderboardEntry>(leaderboardQuery);

  const practices: CarbonPractice[] = defaultPractices;
  const arePracticesLoading = false;
  
  const form = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: {
      activityName: undefined,
      area: 0,
      pesticideUsed: '',
      pesticideAmount: 0,
      notes: ''
    }
  });

  const { register, handleSubmit, reset, control, formState: { errors, isSubmitting } } = form;

  const uploadImage = async (file: File, path: string): Promise<string | null> => {
      if (!file) return null;
      try {
        const storage = getStorage();
        const storageRef = ref(storage, path);
        const dataUri = await fileToDataUri(file);
        await uploadString(storageRef, dataUri, 'data_url');
        return getDownloadURL(storageRef);
      } catch (error) {
        console.error("Upload Error:", error);
        toast({
          variant: 'destructive',
          title: 'Image Upload Failed',
          description: 'Could not upload image. Please check storage permissions.'
        });
        return null;
      }
  };

  const onSubmit = async (data: ActivityFormValues) => {
    if (!user || !userProfile || !practices) return;

    const selectedPractice = practices.find(p => p.name === data.activityName);
    if (!selectedPractice) {
      toast({ variant: 'destructive', title: 'Error', description: 'Selected practice not found.' });
      return;
    }

    try {
        const activityPhotoFile = data.activityPhoto?.[0];
        const cropPhotoFile = data.cropPhoto?.[0];
        const pesticidePhotoFile = data.pesticidePhoto?.[0];
        
        if (!activityPhotoFile || !cropPhotoFile || !pesticidePhotoFile) {
            toast({ variant: 'destructive', title: 'Missing Images', description: 'Please upload all three required images.' });
            return;
        }

        const [activityPhotoUri, cropPhotoUri, pesticidePhotoUri] = await Promise.all([
            fileToDataUri(activityPhotoFile),
            fileToDataUri(cropPhotoFile),
            fileToDataUri(pesticidePhotoFile),
        ]);
        
        if (!activityPhotoUri || !cropPhotoUri || !pesticidePhotoUri) {
             toast({ variant: 'destructive', title: 'Image Processing Failed', description: 'Could not process images for analysis. Please try again.' });
             return;
        }

      const calculationResult = await calculateCarbonCredits({
        activityName: data.activityName,
        area: data.area,
        practiceFactor: selectedPractice.baseFactor,
        pesticideUsed: data.pesticideUsed,
        pesticideAmount: data.pesticideAmount,
        notes: data.notes,
        activityPhoto: activityPhotoUri,
        cropPhoto: cropPhotoUri,
        pesticidePhoto: pesticidePhotoUri,
      });

      setLatestAdvice(calculationResult);

      const timestamp = new Date().getTime();
      const [activityPhotoUrl, cropPhotoUrl, pesticidePhotoUrl] = await Promise.all([
          uploadImage(activityPhotoFile, `activities/${user.uid}/${timestamp}_activity.jpg`),
          uploadImage(cropPhotoFile, `activities/${user.uid}/${timestamp}_crop.jpg`),
          uploadImage(pesticidePhotoFile, `activities/${user.uid}/${timestamp}_pesticide.jpg`),
      ]);
      
      if (!activityPhotoUrl || !cropPhotoUrl || !pesticidePhotoUrl) {
          toast({ variant: 'destructive', title: 'Upload Incomplete', description: 'One or more images failed to upload. The activity was not logged.' });
          return;
      }

      const newActivity: Omit<ActivityLog, 'id'> = {
        userId: user.uid,
        activityName: data.activityName,
        date: serverTimestamp(),
        estimatedCO2SavedKg: calculationResult.estimatedCO2SavedKg,
        rewardPoints: calculationResult.rewardPoints,
        verificationStatus: calculationResult.isApproved ? 'Verified' : 'Rejected',
        activityPhotoUrl,
        cropPhotoUrl,
        pesticidePhotoUrl,
      };

      if (activitiesRef) {
        addDocumentNonBlocking(activitiesRef, newActivity);
      }
      
      if (calculationResult.isApproved && calculationResult.rewardPoints > 0) {
        const newTotalCredits = (userProfile.carbonCredits || 0) + calculationResult.rewardPoints;
        if (userProfileRef) {
            setDocumentNonBlocking(userProfileRef, { carbonCredits: newTotalCredits }, { merge: true });
        }
        
        const leaderboardDocRef = doc(firestore, 'leaderboard', user.uid);
        setDocumentNonBlocking(leaderboardDocRef, {
            userId: user.uid,
            fullName: userProfile.fullName,
            carbonCredits: newTotalCredits
        }, { merge: true });
      }

      toast({ 
        title: calculationResult.isApproved ? `Success! ${calculationResult.rewardPoints} credits earned.` : 'Activity Logged', 
        description: calculationResult.verificationDetails,
      });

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

  const isLoading = isProfileLoading || areActivitiesLoading || isLeaderboardLoading;
  
  const userRank = useMemo(() => {
    if (!user || !leaderboard || leaderboard.length === 0) return 'N/A';
    const rank = leaderboard.findIndex(u => u.userId === user.uid) + 1;
    return rank > 0 ? `#${rank}` : 'Unranked';
  }, [leaderboard, user]);

  const recentSavingsData = useMemo(() => {
    if (!activities) return [];
    return activities.map(act => ({
      name: act.activityName.split(' ')[0],
      savings: act.estimatedCO2SavedKg,
    })).reverse();
  }, [activities]);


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
            <div className="lg:col-span-1 space-y-8">
                <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><PlusCircle /> Log New Activity</CardTitle>
                        <CardDescription>Record a climate-smart activity to earn credits. Add photos for AI verification.</CardDescription>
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

                            <ImageUploadField control={control} name="activityPhoto" label="Photo of Activity" />
                            <ImageUploadField control={control} name="cropPhoto" label="Photo of Crop" />
                            <ImageUploadField control={control} name="pesticidePhoto" label="Photo of Pesticide / Receipt" />

                        </CardContent>
                        <CardFooter>
                            <Button type="submit" disabled={isSubmitting || arePracticesLoading} className="w-full">
                                {isSubmitting ? 'Submitting...' : 'Log Activity & Get Advice'}
                            </Button>
                        </CardFooter>
                    </form>
                </Card>
            </div>
            
            <div className="lg:col-span-2 space-y-8">
                {latestAdvice && (
                <Card className={cn("border-2", latestAdvice.isApproved ? "border-green-500 bg-green-50 dark:bg-green-900/20" : "border-red-500 bg-red-50 dark:bg-red-900/20")}>
                    <CardHeader>
                        <CardTitle className={cn("flex items-center gap-2", latestAdvice.isApproved ? "text-green-700 dark:text-green-300" : "text-red-700 dark:text-red-300")}>
                           {latestAdvice.isApproved ? <CheckCircle /> : <XCircle />} AI Verification & Advice
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div>
                            <h4 className="font-semibold flex items-center gap-2"><Info /> Verification Details</h4>
                            <p className="text-sm text-muted-foreground">{latestAdvice.verificationDetails}</p>
                        </div>
                        <div>
                            <h4 className="font-semibold flex items-center gap-2"><TrendingUp /> Climate Impact Analysis</h4>
                            <p className="text-sm text-muted-foreground">{latestAdvice.climateImpactAnalysis}</p>
                        </div>
                        <div>
                            <h4 className="font-semibold flex items-center gap-2"><Lightbulb /> Personalized Advice</h4>
                            <p className="text-sm text-muted-foreground">{latestAdvice.reductionAdvice}</p>
                        </div>
                    </CardContent>
                </Card>
                )}
                
                <Card>
                    <CardHeader>
                        <CardTitle>Recent CO₂ Savings</CardTitle>
                        <CardDescription>A look at the savings from your last 5 activities.</CardDescription>
                    </CardHeader>
                    <CardContent className="h-64">
                         <ResponsiveContainer width="100%" height="100%">
                            <RechartsBarChart data={recentSavingsData}>
                                <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} axisLine={false} />
                                <YAxis stroke="#888888" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(value) => `${value} kg`} />
                                <RechartsTooltip 
                                    contentStyle={{ 
                                        backgroundColor: 'hsl(var(--background))', 
                                        border: '1px solid hsl(var(--border))',
                                        borderRadius: 'var(--radius)',
                                    }}
                                    cursor={{fill: 'hsl(var(--muted))'}}
                                />
                                <Bar dataKey="savings" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                            </RechartsBarChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>
                
                <div className="grid md:grid-cols-2 gap-8">
                    <Card>
                        <CardHeader>
                            <CardTitle>District Leaderboard</CardTitle>
                            <CardDescription>Top carbon savers in your area.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Rank</TableHead>
                                        <TableHead>Farmer</TableHead>
                                        <TableHead className="text-right">Credits</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {isLeaderboardLoading ? (
                                        <TableSkeleton rows={4} cols={3}/> 
                                    ) : leaderboard && leaderboard.length > 0 ? (
                                        leaderboard.map((u, index) => (
                                            <TableRow key={u.userId} className={cn(u.userId === user?.uid && 'bg-accent/50')}>
                                                <TableCell className="font-bold">#{index + 1}</TableCell>
                                                <TableCell>{u.fullName} {u.userId === user?.uid && '(You)'}</TableCell>
                                                <TableCell className="text-right">{u.carbonCredits?.toFixed(1)}</TableCell>
                                            </TableRow>
                                        )) 
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={3} className="text-center h-24">
                                                Leaderboard data is not available yet.
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader>
                            <CardTitle>Recent Activity History</CardTitle>
                            <CardDescription>A log of your latest climate-smart activities.</CardDescription>
                        </CardHeader>
                        <CardContent>
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Activity</TableHead>
                                        <TableHead>Date</TableHead>
                                        <TableHead>Status</TableHead>
                                        <TableHead className="text-right">Credits</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {areActivitiesLoading ? (
                                        <TableSkeleton rows={3} cols={4} />
                                    ) : activities && activities.length > 0 ? (
                                        activities.map(activity => (
                                            <TableRow key={activity.id}>
                                                <TableCell className="font-medium">{activity.activityName}</TableCell>
                                                <TableCell>{activity.date ? formatDistanceToNow(new Date(activity.date.seconds * 1000), { addSuffix: true }) : 'N/A'}</TableCell>
                                                <TableCell>
                                                    <Tooltip>
                                                        <TooltipTrigger>
                                                            <span className={cn('px-2 py-1 text-xs font-semibold rounded-full', {
                                                                'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300': activity.verificationStatus === 'Pending',
                                                                'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300': activity.verificationStatus === 'Verified',
                                                                'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300': activity.verificationStatus === 'Rejected',
                                                            })}>
                                                                {activity.verificationStatus}
                                                            </span>
                                                        </TooltipTrigger>
                                                        <TooltipContent>
                                                            {activity.verificationStatus === 'Pending' && <p>This activity is awaiting verification.</p>}
                                                            {activity.verificationStatus === 'Verified' && <p>This activity has been verified by our system.</p>}
                                                            {activity.verificationStatus === 'Rejected' && <p>This activity was rejected during verification.</p>}
                                                        </TooltipContent>
                                                    </Tooltip>
                                                </TableCell>
                                                <TableCell className="text-right">{activity.rewardPoints}</TableCell>
                                            </TableRow>
                                        ))
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={4} className="h-24 text-center">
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
        </div>
    </TooltipProvider>
  );
}

const ImageUploadField = ({ name, control, label }: { name: keyof ActivityFormValues, control: any, label: string }) => {
    const fileInputRef = useRef<HTMLInputElement>(null);
    const files = useWatch({ control, name });
    const hasFile = files && files.length > 0;

    const handleButtonClick = () => {
        fileInputRef.current?.click();
    };

    return (
        <Controller
            control={control}
            name={name}
            render={({ field: { onChange, onBlur, value, ref }, fieldState: { error } }) => (
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                         <Label htmlFor={name}>{label}</Label>
                         {hasFile ? (
                             <Badge variant="secondary" className="border-green-500 text-green-600">Uploaded</Badge>
                         ) : (
                             <Badge variant="outline">Required</Badge>
                         )}
                    </div>
                    <Input
                        id={name}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        ref={fileInputRef}
                        onBlur={onBlur}
                        onChange={(e) => onChange(e.target.files)}
                    />
                    <Button type="button" variant="outline" size="sm" onClick={handleButtonClick} className="w-full">
                        <Upload className="mr-2 h-4 w-4" />
                        {hasFile ? 'Change file' : 'Choose file'}
                    </Button>
                    {hasFile && <p className="text-xs text-muted-foreground truncate">Selected: {value[0].name}</p>}
                    {error && <p className="text-sm text-destructive">{error.message as string}</p>}
                </div>
            )}
        />
    );
};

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

const TableSkeleton = ({ rows = 3, cols = 3 }: { rows?: number, cols?: number }) => (
    [...Array(rows)].map((_, i) => (
        <TableRow key={i}>
            {[...Array(cols)].map((_, j) => (
                <TableCell key={j}><Skeleton className="h-5 w-full" /></TableCell>
            ))}
        </TableRow>
    ))
);

    

    