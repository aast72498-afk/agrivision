'use client';

import { useState, useMemo, useRef } from 'react';
import { useForm, Controller, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import {
  useFirestore,
  useDoc,
  useCollection,
  useMemoFirebase,
  addDocumentNonBlocking,
} from '@/firebase';
import {
  collection,
  doc,
  serverTimestamp,
  query,
  orderBy,
  limit,
  runTransaction,
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type {
  ActivityLog,
  CarbonPractice,
  UserProfile,
  LeaderboardEntry,
  Suggestion,
} from '@/types';
import { calculateCarbonCredits } from '@/ai/flows/calculate-carbon-credits';
import {
  Leaf,
  Award,
  Lightbulb,
  Upload,
  Trophy,
  BarChartHorizontal,
  CheckCircle,
  Clock,
  XCircle,
  Sparkles,
} from 'lucide-react';
import { Skeleton } from '../ui/skeleton';
import { Textarea } from '../ui/textarea';
import { practices as defaultPractices } from '@/lib/carbon-practices.json';
import { cn } from '@/lib/utils';
import { Badge } from '../ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { format, formatDistanceToNow } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';

const activitySchema = z.object({
  activityName: z.string().min(1, 'Please select an activity.'),
  area: z.coerce.number().positive('Area must be a positive number.'),
  pesticideUsed: z.string().optional(),
  pesticideAmount: z.coerce.number().optional(),
  notes: z.string().optional(),
  activityPhoto: z.any().refine(files => files?.[0], 'Activity photo is required.'),
  cropPhoto: z.any().refine(files => files?.[0], 'Crop photo is required.'),
  pesticidePhoto: z.any().optional(), // Make optional as it might not always apply
});

type ActivityFormValues = z.infer<typeof activitySchema>;

export function CarbonFootprintPage() {
  const { user } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [isResultOpen, setIsResultOpen] = useState(false);

  const userProfileRef = useMemoFirebase(
    () => (user ? doc(firestore, 'users', user.uid) : null),
    [user, firestore]
  );
  const activitiesQuery = useMemoFirebase(
    () =>
      user
        ? query(
            collection(firestore, 'users', user.uid, 'activities'),
            orderBy('date', 'desc'),
            limit(5)
          )
        : null,
    [user, firestore]
  );
  const suggestionsQuery = useMemoFirebase(
    () =>
      user
        ? query(
            collection(firestore, 'users', user.uid, 'suggestions'),
            orderBy('createdAt', 'desc'),
            limit(3)
          )
        : null,
    [user, firestore]
  );
  const leaderboardQuery = useMemoFirebase(
    () =>
      firestore
        ? query(collection(firestore, 'leaderboard'), orderBy('rank', 'asc'), limit(3))
        : null,
    [firestore]
  );

  const { data: userProfile, isLoading: isProfileLoading } =
    useDoc<UserProfile>(userProfileRef);
  const { data: recentActivities, isLoading: areActivitiesLoading } =
    useCollection<ActivityLog>(activitiesQuery);
  const { data: suggestions, isLoading: areSuggestionsLoading } =
    useCollection<Suggestion>(suggestionsQuery);
  const { data: leaderboard, isLoading: isLeaderboardLoading } =
    useCollection<LeaderboardEntry>(leaderboardQuery);

  const practices: CarbonPractice[] = defaultPractices;
  const arePracticesLoading = false;

  const { rank, totalCarbonCredits } = userProfile || {};

  const form = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: {
      activityName: undefined,
      area: 0,
      pesticideUsed: '',
      pesticideAmount: 0,
      notes: '',
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors },
  } = form;

  const uploadImage = async (file: File, path: string): Promise<string> => {
    if (!file) return '';
    const storage = getStorage();
    const storageRef = ref(storage, path);
    const uploadResult = await uploadBytes(storageRef, file);
    return getDownloadURL(uploadResult.ref);
  };

  const onSubmit = async (data: ActivityFormValues) => {
    if (!user || !practices || !firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'User not logged in.' });
      return;
    }
    setIsSubmitting(true);

    const selectedPractice = practices.find(p => p.name === data.activityName);
    if (!selectedPractice) {
      toast({ variant: 'destructive', title: 'Error', description: 'Selected practice not found.' });
      setIsSubmitting(false);
      return;
    }

    try {
      toast({ title: 'Uploading images...', description: 'Please wait while we upload your evidence.' });
      const timestamp = new Date().getTime();
      const activityPhotoFile = data.activityPhoto?.[0];
      const cropPhotoFile = data.cropPhoto?.[0];
      const pesticidePhotoFile = data.pesticidePhoto?.[0];

      const [activityPhotoUrl, cropPhotoUrl, pesticidePhotoUrl] = await Promise.all([
        uploadImage(activityPhotoFile, `activities/${user.uid}/${timestamp}_activity.jpg`),
        uploadImage(cropPhotoFile, `activities/${user.uid}/${timestamp}_crop.jpg`),
        pesticidePhotoFile ? uploadImage(pesticidePhotoFile, `activities/${user.uid}/${timestamp}_pesticide.jpg`) : Promise.resolve(undefined),
      ]);
      
      toast({ title: 'Analyzing activity...', description: 'Our AI is verifying your submission. This may take a moment.' });

      const aiInput = {
        activityName: data.activityName,
        area: data.area,
        practiceFactor: selectedPractice.baseFactor,
        pesticideUsed: data.pesticideUsed,
        pesticideAmount: data.pesticideAmount,
        notes: data.notes,
        activityPhotoUrl,
        cropPhotoUrl,
        pesticidePhotoUrl,
      };

      const aiResult = await calculateCarbonCredits(aiInput);
      setResult(aiResult);
      setIsResultOpen(true);

      const activityRef = doc(collection(firestore, 'users', user.uid, 'activities'));
      const suggestionRef = doc(collection(firestore, 'users', user.uid, 'suggestions'));
      const userRef = doc(firestore, 'users', user.uid);

      await runTransaction(firestore, async (transaction) => {
        const newActivity: ActivityLog = {
          id: activityRef.id,
          userId: user.uid,
          activityName: data.activityName,
          date: serverTimestamp() as any, // Cast for RTK query type
          area: data.area,
          practiceFactor: selectedPractice.baseFactor,
          pesticideUsed: data.pesticideUsed,
          pesticideAmount: data.pesticideAmount,
          notes: data.notes,
          verificationStatus: aiResult.isApproved ? 'Verified' : 'Rejected',
          activityPhotoUrl,
          cropPhotoUrl,
          pesticidePhotoUrl,
          calculatedCredits: aiResult.estimatedCO2SavedKg,
          rewardPoints: aiResult.rewardPoints,
        };
        transaction.set(activityRef, newActivity);

        if (aiResult.reductionAdvice) {
          const newSuggestion: Partial<Suggestion> = {
            userId: user.uid,
            relatedActivityId: activityRef.id,
            suggestionText: aiResult.reductionAdvice,
            createdAt: serverTimestamp() as any,
          };
          transaction.set(suggestionRef, newSuggestion);
        }

        if (aiResult.isApproved && aiResult.rewardPoints > 0) {
          const userDoc = await transaction.get(userRef);
          const currentCredits = userDoc.data()?.totalCarbonCredits || 0;
          transaction.update(userRef, {
            totalCarbonCredits: currentCredits + aiResult.rewardPoints,
          });
        }
      });
      
      toast({
        title: `Activity ${aiResult.isApproved ? 'Verified' : 'Rejected'}`,
        description: `You've been awarded ${aiResult.rewardPoints} credits.`,
      });

      reset();
    } catch (error) {
      console.error('Failed to log activity:', error);
      toast({ variant: 'destructive', title: 'Submission Error', description: 'Could not process activity. Please try again.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="container mx-auto px-4 py-8 space-y-8">
        <h1 className="text-3xl font-bold">Carbon Credit Tracker</h1>

        <div className="grid lg:grid-cols-3 gap-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Award /> Your Stats
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4">
              <div className="text-center">
                {isProfileLoading ? (
                  <Skeleton className="h-8 w-16 mx-auto" />
                ) : (
                  <p className="text-3xl font-bold">{totalCarbonCredits || 0}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  Total Credits Earned
                </p>
              </div>
              <div className="text-center">
                {isLeaderboardLoading ? (
                  <Skeleton className="h-8 w-16 mx-auto" />
                ) : (
                  <p className="text-3xl font-bold">
                    {rank && rank > 0 ? `${rank}` : 'Unranked'}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">Current Rank</p>
              </div>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader className="pb-2">
              <CardTitle className="text-lg flex items-center gap-2">
                <Trophy /> District Leaderboard
              </CardTitle>
            </CardHeader>
            <CardContent>
              {isLeaderboardLoading ? (
                <Skeleton className="h-12 w-full" />
              ) : (
                <div className="space-y-2">
                  {leaderboard?.map(entry => (
                    <div key={entry.userId} className="flex items-center text-sm">
                      <span className="font-bold w-6">{entry.rank}.</span>
                      <span className="flex-1 truncate">{entry.fullName}</span>
                      <span className="font-semibold text-primary">
                        {entry.totalCarbonCredits} credits
                      </span>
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
                <CardTitle className="flex items-center gap-2">
                  <Leaf /> Log New Activity
                </CardTitle>
                <CardDescription>
                  Record an activity to get it verified by our AI and earn
                  carbon credits.
                </CardDescription>
              </CardHeader>
              <form onSubmit={handleSubmit(onSubmit)}>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>Activity Type</Label>
                    <Controller
                      control={control}
                      name="activityName"
                      render={({ field }) => (
                        <Select
                          onValueChange={field.onChange}
                          value={field.value}
                          disabled={arePracticesLoading || isSubmitting}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select a practice..." />
                          </SelectTrigger>
                          <SelectContent>
                            {practices?.map(p => (
                              <SelectItem key={p.id} value={p.name}>
                                {p.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {errors.activityName && (
                      <p className="text-sm text-destructive">
                        {errors.activityName.message}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="area">
                      Area ({userProfile?.unitSystem === 'metric' ? 'Hectares' : 'Acres'})
                    </Label>
                    <Input
                      id="area"
                      type="number"
                      step="0.1"
                      {...register('area')}
                      placeholder="e.g., 10.5"
                      disabled={isSubmitting}
                    />
                    {errors.area && (
                      <p className="text-sm text-destructive">
                        {errors.area.message}
                      </p>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="pesticideUsed">
                      Pesticide Used (optional)
                    </Label>
                    <Input
                      id="pesticideUsed"
                      {...register('pesticideUsed')}
                      placeholder="e.g., Neem Oil, Glysophate"
                      disabled={isSubmitting}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="pesticideAmount">
                      Pesticide Amount (L/kg, optional)
                    </Label>
                    <Input
                      id="pesticideAmount"
                      type="number"
                      step="0.1"
                      {...register('pesticideAmount')}
                      placeholder="e.g., 2.5"
                      disabled={isSubmitting}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="notes">Additional Notes (optional)</Label>
                    <Textarea
                      id="notes"
                      {...register('notes')}
                      placeholder="e.g., Applied after heavy rainfall."
                      disabled={isSubmitting}
                    />
                  </div>

                  <ImageUploadField
                    control={control}
                    name="activityPhoto"
                    label="Photo of Activity"
                    disabled={isSubmitting}
                  />
                  <ImageUploadField
                    control={control}
                    name="cropPhoto"
                    label="Photo of Crop"
                    disabled={isSubmitting}
                  />
                  <ImageUploadField
                    control={control}
                    name="pesticidePhoto"
                    label="Photo of Pesticide / Receipt (optional)"
                    disabled={isSubmitting}
                    required={false}
                  />
                </CardContent>
                <CardFooter>
                  <Button
                    type="submit"
                    disabled={isSubmitting || arePracticesLoading}
                    className="w-full"
                  >
                    {isSubmitting
                      ? 'Analyzing with AI...'
                      : 'Submit for Verification'}
                  </Button>
                </CardFooter>
              </form>
            </Card>
          </div>

          <div className="lg:col-span-1 space-y-8">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lightbulb /> AI Suggestions
                </CardTitle>
                <CardDescription>
                  Personalized tips to improve your carbon score.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {areSuggestionsLoading ? (
                  <Skeleton className="h-24 w-full" />
                ) : suggestions && suggestions.length > 0 ? (
                  <div className="space-y-3">
                    {suggestions.map(suggestion => (
                      <div
                        key={suggestion.id}
                        className="text-sm p-3 bg-accent/10 border border-accent/20 rounded-lg"
                      >
                        <p className="font-medium text-accent-foreground">
                          {suggestion.suggestionText}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Received{' '}
                          {suggestion.createdAt
                            ? formatDistanceToNow(suggestion.createdAt.toDate(), {
                                addSuffix: true,
                              })
                            : 'just now'}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center text-muted-foreground py-8">
                    <p>
                      Your AI-powered suggestions will appear here after you
                      log activities.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChartHorizontal /> Recent Activity History
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Activity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Credits</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {areActivitiesLoading ? (
                      [...Array(3)].map((_, i) => (
                        <TableRow key={i}>
                          <TableCell>
                            <Skeleton className="h-4 w-24" />
                          </TableCell>
                          <TableCell>
                            <Skeleton className="h-4 w-20" />
                          </TableCell>
                          <TableCell className="text-right">
                            <Skeleton className="h-4 w-10 ml-auto" />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : recentActivities && recentActivities.length > 0 ? (
                      recentActivities.map(activity => (
                        <TableRow key={activity.id}>
                          <TableCell className="font-medium">
                            <div>{activity.activityName}</div>
                            <div className="text-xs text-muted-foreground">
                              {activity.date
                                ? format(activity.date.toDate(), 'PP')
                                : '...'}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                activity.verificationStatus === 'Verified'
                                  ? 'secondary'
                                  : activity.verificationStatus === 'Rejected'
                                  ? 'destructive'
                                  : 'outline'
                              }
                              className="flex items-center gap-1.5"
                            >
                              {activity.verificationStatus === 'Verified' && (
                                <CheckCircle className="w-3 h-3" />
                              )}
                              {activity.verificationStatus === 'Pending' && (
                                <Clock className="w-3 h-3" />
                              )}
                              {activity.verificationStatus === 'Rejected' && (
                                <XCircle className="w-3 h-3" />
                              )}
                              {activity.verificationStatus}
                            </Badge>
                          </TableCell>
                          <TableCell
                            className={cn(
                              'text-right font-semibold',
                              (activity.rewardPoints ?? 0) > 0
                                ? 'text-green-600'
                                : 'text-muted-foreground'
                            )}
                          >
                            {(activity.rewardPoints ?? 0) > 0
                              ? `+${activity.rewardPoints}`
                              : activity.rewardPoints ?? '...'}
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="h-24 text-center text-muted-foreground"
                        >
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
      <Dialog open={isResultOpen} onOpenChange={setIsResultOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className={cn("flex items-center gap-2 text-2xl", result?.isApproved ? 'text-green-600' : 'text-destructive')}>
                {result?.isApproved ? <CheckCircle /> : <XCircle />}
                Activity {result?.isApproved ? 'Approved' : 'Rejected'}
            </DialogTitle>
            <DialogDescription>
                Here is the summary of the AI verification for your activity.
            </DialogDescription>
          </DialogHeader>
          {result && (
              <div className="space-y-4">
                  <div>
                      <h3 className="font-semibold text-lg">Verification Details</h3>
                      <p className="text-sm text-muted-foreground">{result.verificationDetails}</p>
                  </div>
                  <div>
                      <h3 className="font-semibold text-lg">Climate Impact Analysis</h3>
                      <p className="text-sm text-muted-foreground">{result.climateImpactAnalysis}</p>
                  </div>
                   <div className="p-4 bg-accent/20 rounded-lg">
                      <h3 className="font-semibold text-lg flex items-center gap-2 text-accent-foreground"><Sparkles className="w-5 h-5 text-accent" /> AI Advice</h3>
                      <p className="text-sm text-accent-foreground/90">{result.reductionAdvice}</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-4">
                      <div className="text-center p-3 bg-muted rounded-md">
                          <p className="text-2xl font-bold">{result.estimatedCO2SavedKg.toFixed(2)}</p>
                          <p className="text-xs text-muted-foreground">Est. CO2 Saved (kg)</p>
                      </div>
                      <div className="text-center p-3 bg-muted rounded-md">
                          <p className="text-2xl font-bold text-green-600">+{result.rewardPoints}</p>
                          <p className="text-xs text-muted-foreground">Reward Points</p>
                      </div>
                  </div>
              </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

const ImageUploadField = ({
  name,
  control,
  label,
  disabled,
  required = true,
}: {
  name: keyof ActivityFormValues;
  control: any;
  label: string;
  disabled: boolean;
  required?: boolean;
}) => {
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
            <Label htmlFor={name} className={cn(disabled && 'text-muted-foreground')}>
              {label}
            </Label>
            {hasFile ? (
              <Badge variant="secondary" className="border-green-500 text-green-600">
                Uploaded
              </Badge>
            ) : required ? (
              <Badge variant="outline">Required</Badge>
            ) : (
              <Badge variant="outline" className='border-dashed'>Optional</Badge>
            )}
          </div>
          <Input
            id={name}
            type="file"
            accept="image/*"
            className="hidden"
            ref={fileInputRef}
            onBlur={onBlur}
            onChange={e => onChange(e.target.files)}
            disabled={disabled}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleButtonClick}
            className="w-full"
            disabled={disabled}
          >
            <Upload className="mr-2 h-4 w-4" />
            {hasFile ? 'Change file' : 'Choose file'}
          </Button>
          {hasFile && (
            <p className="text-xs text-muted-foreground truncate">
              Selected: {value[0].name}
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error.message as string}</p>}
        </div>
      )}
    />
  );
};
