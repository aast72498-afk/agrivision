"use client";

import { useState, useMemo, useRef } from 'react';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { useFirestore, useDoc, useCollection, useMemoFirebase, addDocumentNonBlocking, setDocumentNonBlocking } from '@/firebase';
import { collection, doc, serverTimestamp, query, orderBy, limit } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type { ActivityLog, CarbonPractice, UserProfile, LeaderboardEntry, CalculateCarbonCreditsOutput } from '@/types';
import { Leaf, Award, BarChart, PlusCircle, Lightbulb, Image as ImageIcon, CheckCircle, XCircle, Upload, TrendingUp, Info, Trophy, BarChartHorizontal } from 'lucide-react';
import { calculateCarbonCredits } from '@/ai/flows/calculate-carbon-credits';
import { Skeleton } from '../ui/skeleton';
import { Textarea } from '../ui/textarea';
import { practices as defaultPractices } from '@/lib/carbon-practices.json';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '../ui/tooltip';
import { cn } from '@/lib/utils';
import { Badge } from '../ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../ui/table';
import { format } from 'date-fns';

const activitySchema = z.object({
  activityName: z.string().min(1, 'Please select an activity.'),
  area: z.coerce.number().positive('Area must be a positive number.'),
  pesticideUsed: z.string().optional(),
  pesticideAmount: z.coerce.number().optional(),
  notes: z.string().optional(),
  activityPhoto: z.any().refine(files => files?.[0], 'Activity photo is required.'),
  cropPhoto: z.any().refine(files => files?.[0], 'Crop photo is required.'),
  pesticidePhoto: z.any().refine(files => files?.[0], 'Pesticide photo or receipt is required.'),
});

type ActivityFormValues = z.infer<typeof activitySchema>;

type SubmissionStatus = 'idle' | 'submitting' | 'finalizing'

export function CarbonFootprintPage() {
  const { user } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [submissionStatus, setSubmissionStatus] = useState<SubmissionStatus>('idle');
  const [latestAdvice, setLatestAdvice] = useState<CalculateCarbonCreditsOutput | null>(null);

  const userProfileRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid, 'profiles', 'main') : null, [user, firestore]);
  const activitiesQuery = useMemoFirebase(() => user ? query(collection(firestore, 'users', user.uid, 'activities'), orderBy('date', 'desc'), limit(5)) : null, [user, firestore]);
  const leaderboardQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'leaderboard'), orderBy('carbonCredits', 'desc')) : null, [firestore]);
  
  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: recentActivities, isLoading: areActivitiesLoading } = useCollection<ActivityLog>(activitiesQuery);
  const { data: leaderboard, isLoading: isLeaderboardLoading } = useCollection<LeaderboardEntry>(leaderboardQuery);

  const practices: CarbonPractice[] = defaultPractices;
  const arePracticesLoading = false;

  const { rank, totalParticipants } = useMemo(() => {
    if (!leaderboard || !user) return { rank: 0, totalParticipants: 0 };
    const userRank = leaderboard.findIndex(entry => entry.userId === user.uid) + 1;
    return { rank: userRank, totalParticipants: leaderboard.length };
  }, [leaderboard, user]);
  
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

  const { register, handleSubmit, reset, control, formState: { errors } } = form;
  const isSubmitting = submissionStatus !== 'idle';

  const uploadImage = async (file: File, path: string): Promise<string> => {
    if (!file) return '';
    const storage = getStorage();
    const storageRef = ref(storage, path);
    const uploadResult = await uploadBytes(storageRef, file);
    return getDownloadURL(uploadResult.ref);
  };

  const onSubmit = async (data: ActivityFormValues) => {
    if (!user || !userProfile || !practices) {
      toast({ variant: 'destructive', title: 'Error', description: 'User profile not loaded.' });
      return;
    }
    setSubmissionStatus('submitting');
    setLatestAdvice(null);

    const selectedPractice = practices.find(p => p.name === data.activityName);
    if (!selectedPractice) {
      toast({ variant: 'destructive', title: 'Error', description: 'Selected practice not found.' });
      setSubmissionStatus('idle');
      return;
    }

    try {
      const timestamp = new Date().getTime();
      const activityPhotoFile = data.activityPhoto?.[0];
      const cropPhotoFile = data.cropPhoto?.[0];
      const pesticidePhotoFile = data.pesticidePhoto?.[0];

      // Upload images in parallel
      const [activityPhotoUrl, cropPhotoUrl, pesticidePhotoUrl] = await Promise.all([
        uploadImage(activityPhotoFile, `activities/${user.uid}/${timestamp}_activity.jpg`),
        uploadImage(cropPhotoFile, `activities/${user.uid}/${timestamp}_crop.jpg`),
        uploadImage(pesticidePhotoFile, `activities/${user.uid}/${timestamp}_pesticide.jpg`)
      ]);
      
      const calculationResult = await calculateCarbonCredits({
        activityName: data.activityName,
        area: data.area,
        practiceFactor: selectedPractice.baseFactor,
        pesticideUsed: data.pesticideUsed,
        pesticideAmount: data.pesticideAmount,
        notes: data.notes,
        activityPhotoUrl,
        cropPhotoUrl,
        pesticidePhotoUrl,
      });
      
      setLatestAdvice(calculationResult);
      setSubmissionStatus('finalizing');

      const activitiesRef = collection(firestore, 'users', user.uid, 'activities');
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
      
      const addActivityPromise = addDocumentNonBlocking(activitiesRef, newActivity);
      
      let updatePromises: Promise<void>[] = [];
      if (calculationResult.isApproved && calculationResult.rewardPoints > 0) {
        const newTotalCredits = (userProfile.carbonCredits || 0) + calculationResult.rewardPoints;
        const leaderboardDocRef = doc(firestore, 'leaderboard', user.uid);
        
        updatePromises.push(
            setDocumentNonBlocking(userProfileRef!, { carbonCredits: newTotalCredits }, { merge: true }),
            setDocumentNonBlocking(leaderboardDocRef, {
                userId: user.uid,
                fullName: userProfile.fullName,
                carbonCredits: newTotalCredits
            }, { merge: true })
        );
      }

      await Promise.all([addActivityPromise, ...updatePromises]);

      toast({ 
        title: calculationResult.isApproved ? `Success! ${calculationResult.rewardPoints} credits earned.` : 'Activity Logged', 
        description: calculationResult.verificationDetails,
      });

      reset();

    } catch (error) {
      console.error('Failed to log activity:', error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not log activity. Please check console for details.' });
    } finally {
        setSubmissionStatus('idle');
    }
  };

  const buttonText = {
    idle: 'Log Activity & Get Advice',
    submitting: 'Submitting...',
    finalizing: 'Finalizing...',
  };

  return (
    <TooltipProvider>
        <div className="container mx-auto px-4 py-8 space-y-8">
        <h1 className="text-3xl font-bold">Carbon Credit Tracker</h1>

        <div className="grid lg:grid-cols-3 gap-6">
            <Card>
                <CardHeader className='pb-2'>
                    <CardTitle className="text-lg flex items-center gap-2"><Award /> Your Stats</CardTitle>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-4">
                    <div className='text-center'>
                        {isProfileLoading ? <Skeleton className='h-8 w-16 mx-auto' /> : <p className="text-3xl font-bold">{userProfile?.carbonCredits || 0}</p>}
                        <p className="text-xs text-muted-foreground">Total Credits Earned</p>
                    </div>
                     <div className='text-center'>
                        {isLeaderboardLoading ? <Skeleton className='h-8 w-16 mx-auto' /> : <p className="text-3xl font-bold">{rank > 0 ? `${rank}/${totalParticipants}` : 'Unranked'}</p>}
                        <p className="text-xs text-muted-foreground">Leaderboard Position</p>
                    </div>
                </CardContent>
            </Card>
            <Card className="lg:col-span-2">
                <CardHeader className='pb-2'>
                    <CardTitle className="text-lg flex items-center gap-2"><Trophy /> District Leaderboard</CardTitle>
                </CardHeader>
                <CardContent>
                    {isLeaderboardLoading ? <Skeleton className='h-12 w-full' /> : (
                        <div className="space-y-2">
                            {leaderboard?.slice(0, 3).map((entry, index) => (
                                <div key={entry.userId} className="flex items-center text-sm">
                                    <span className="font-bold w-6">{index + 1}.</span>
                                    <span className="flex-1 truncate">{entry.fullName}</span>
                                    <span className="font-semibold text-primary">{entry.carbonCredits} credits</span>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>


        <div className="grid lg:grid-cols-2 gap-8 items-start">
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
                                        <Select onValueChange={field.onChange} value={field.value} disabled={arePracticesLoading || isSubmitting}>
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
                                <Input id="area" type="number" step="0.1" {...register('area')} placeholder="e.g., 10.5" disabled={isSubmitting} />
                                {errors.area && <p className="text-sm text-destructive">{errors.area.message}</p>}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="pesticideUsed">Pesticide Used (optional)</Label>
                                <Input id="pesticideUsed" {...register('pesticideUsed')} placeholder="e.g., Neem Oil, Glysophate" disabled={isSubmitting}/>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="pesticideAmount">Pesticide Amount (L/kg, optional)</Label>
                                <Input id="pesticideAmount" type="number" step="0.1" {...register('pesticideAmount')} placeholder="e.g., 2.5" disabled={isSubmitting}/>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="notes">Additional Notes (optional)</Label>
                                <Textarea id="notes" {...register('notes')} placeholder="e.g., Applied after heavy rainfall." disabled={isSubmitting}/>
                            </div>

                            <ImageUploadField control={control} name="activityPhoto" label="Photo of Activity" disabled={isSubmitting} />
                            <ImageUploadField control={control} name="cropPhoto" label="Photo of Crop" disabled={isSubmitting} />
                            <ImageUploadField control={control} name="pesticidePhoto" label="Photo of Pesticide / Receipt" disabled={isSubmitting} />

                        </CardContent>
                        <CardFooter>
                            <Button type="submit" disabled={isSubmitting || arePracticesLoading} className="w-full">
                                {buttonText[submissionStatus]}
                            </Button>
                        </CardFooter>
                    </form>
                </Card>
            </div>
            
            <div className="lg:col-span-1 space-y-8">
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
                    <CardFooter>
                        <Badge variant={latestAdvice.isApproved ? "secondary" : "destructive"}>
                            {latestAdvice.rewardPoints} credits {latestAdvice.isApproved ? "earned" : "rejected"}
                        </Badge>
                    </CardFooter>
                </Card>
                )}
                
                 <Card>
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2"><BarChartHorizontal /> Recent Activity History</CardTitle>
                    </CardHeader>
                    <CardContent>
                         <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Activity</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead className="text-right">Credits</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {areActivitiesLoading ? (
                                    [...Array(3)].map((_, i) => (
                                        <TableRow key={i}>
                                            <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                                            <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                                            <TableCell className="text-right"><Skeleton className="h-4 w-10 ml-auto" /></TableCell>
                                        </TableRow>
                                    ))
                                ) : recentActivities && recentActivities.length > 0 ? (
                                    recentActivities.map(activity => (
                                        <TableRow key={activity.id}>
                                            <TableCell className="font-medium">{activity.activityName}</TableCell>
                                            <TableCell className="text-muted-foreground">
                                                {activity.date ? format(activity.date.toDate(), 'PP') : '...'}
                                            </TableCell>
                                            <TableCell className={cn("text-right font-semibold", activity.rewardPoints > 0 ? 'text-green-600' : 'text-muted-foreground')}>
                                                {activity.rewardPoints > 0 ? `+${activity.rewardPoints}` : activity.rewardPoints}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                                            Your recent activities will appear here.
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

const ImageUploadField = ({ name, control, label, disabled }: { name: keyof ActivityFormValues, control: any, label: string, disabled: boolean }) => {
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
                         <Label htmlFor={name} className={cn(disabled && "text-muted-foreground")}>{label}</Label>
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
                        disabled={disabled}
                    />
                    <Button type="button" variant="outline" size="sm" onClick={handleButtonClick} className="w-full" disabled={disabled}>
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
