'use client';

import { useState, useMemo, useRef } from 'react';
import { useForm, Controller, useWatch, useFormContext, FormProvider } from 'react-hook-form';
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
  where,
} from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type {
  ActivityLog,
  CarbonPractice,
  UserProfile,
  LeaderboardEntry,
  Suggestion,
} from '@/types';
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

const activitySchema = z.object({
  activityType: z.string().min(1, 'Please select an activity.'),
  area: z.coerce.number().positive('Area must be a positive number.'),
  pesticideUsed: z.string().optional(),
  pesticideAmount: z.coerce.number().optional(),
  notes: z.string().optional(),
  activityPhoto: z.any().refine(files => files?.[0], 'Activity photo is required.'),
  cropPhoto: z.any().refine(files => files?.[0], 'Crop photo is required.'),
  pesticidePhoto: z.any().optional(),
});

type ActivityFormValues = z.infer<typeof activitySchema>;

export function CarbonFootprintPage() {
  const { user } = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const userProfileRef = useMemoFirebase(
    () => (user ? doc(firestore, 'users', user.uid) : null),
    [user, firestore]
  );
  
  // Queries the global activities collection for activities by the current user
  const activitiesQuery = useMemoFirebase(
    () => user ? query(collection(firestore, 'activities'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'), limit(5)) : null,
    [user, firestore]
  );
  
  // Queries the global suggestions collection for suggestions for the current user
  const suggestionsQuery = useMemoFirebase(
      () => user ? query(collection(firestore, 'suggestions'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'), limit(3)) : null,
      [user, firestore]
  );
  
  const leaderboardQuery = useMemoFirebase(
    () =>
      firestore
        ? query(collection(firestore, 'leaderboard'), orderBy('rank', 'asc'), limit(5))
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

  const { rank, totalCarbonCredits } = userProfile || {};

  const form = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: {
      activityType: undefined,
      area: 0,
      pesticideUsed: '',
      pesticideAmount: 0,
      notes: '',
    },
  });

  const {
    handleSubmit,
    reset,
    control,
  } = form;

  const uploadImage = async (file: File, path: string): Promise<string> => {
    if (!file) return '';
    const storage = getStorage();
    const storageRef = ref(storage, path);
    await uploadBytes(storageRef, file);
    return getDownloadURL(storageRef);
  };

  const onSubmit = async (data: ActivityFormValues) => {
    if (!user || !firestore) {
      toast({ variant: 'destructive', title: 'Error', description: 'User not logged in.' });
      return;
    }
    setIsSubmitting(true);
    const activityId = doc(collection(firestore, 'activities')).id; // Pre-generate ID

    try {
      toast({ title: 'Uploading images...', description: 'Please wait while we upload your evidence.' });
      
      const photoUrls = await Promise.all([
        uploadImage(data.activityPhoto?.[0], `proof/${user.uid}/${activityId}/activity.jpg`),
        uploadImage(data.cropPhoto?.[0], `proof/${user.uid}/${activityId}/crop.jpg`),
        data.pesticidePhoto?.[0] ? uploadImage(data.pesticidePhoto?.[0], `proof/${user.uid}/${activityId}/pesticide.jpg`) : Promise.resolve(null),
      ]);

      const newActivity = {
        userId: user.uid,
        activityType: data.activityType,
        area: data.area,
        pesticideUsed: data.pesticideUsed || '',
        pesticideAmount: data.pesticideAmount || 0,
        notes: data.notes || '',
        createdAt: serverTimestamp(),
        status: 'Pending', // Status is pending until backend function runs
        calculatedCredits: 0,
        photoUrls: photoUrls.filter(url => url !== null) as string[],
      };
      
      // Use addDocumentNonBlocking to write to the global activities collection
      await addDocumentNonBlocking(collection(firestore, 'activities'), newActivity);
      
      toast({
        title: 'Activity Logged!',
        description: 'Your activity is being processed. Credits and advice will appear shortly.',
      });

      reset();
    } catch (error) {
      console.error('Failed to log activity:', error);
      toast({ variant: 'destructive', title: 'Submission Error', description: 'Could not log activity. Please try again.' });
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
                {isProfileLoading ? (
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
                <div className="space-y-2">
                    {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-6 w-full" />)}
                </div>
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
                  Record an activity to get it verified and earn carbon credits.
                </CardDescription>
              </CardHeader>
              <FormProvider {...form}>
                <form onSubmit={handleSubmit(onSubmit)}>
                  <CardContent className="space-y-4">
                    <ActivityFormFields control={control} isSubmitting={isSubmitting} practices={practices} />
                  </CardContent>
                  <CardFooter>
                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="w-full"
                    >
                      {isSubmitting ? 'Logging Activity...' : 'Log Activity & Get Advice'}
                    </Button>
                  </CardFooter>
                </form>
              </FormProvider>
            </Card>
          </div>

          <div className="lg:col-span-1 space-y-8">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lightbulb /> AI Suggestions
                </CardTitle>
                <CardDescription>
                  Personalized tips to improve your carbon score, updated in real-time.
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
                            ? formatDistanceToNow(suggestion.createdAt.toDate(), { addSuffix: true })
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
                            <div>{activity.activityType}</div>
                            <div className="text-xs text-muted-foreground">
                              {activity.createdAt
                                ? format(activity.createdAt.toDate(), 'PP')
                                : '...'}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                activity.status === 'Approved' ? 'secondary' : activity.status === 'Rejected' ? 'destructive' : 'outline'
                              }
                              className="flex items-center gap-1.5"
                            >
                              {activity.status === 'Approved' && <CheckCircle className="w-3 h-3" />}
                              {activity.status === 'Pending' && <Clock className="w-3 h-3 animate-spin" />}
                              {activity.status === 'Rejected' && <XCircle className="w-3 h-3" />}
                              {activity.status}
                            </Badge>
                          </TableCell>
                          <TableCell
                            className={cn(
                              'text-right font-semibold',
                              (activity.calculatedCredits ?? 0) > 0 ? 'text-green-600' : 'text-muted-foreground'
                            )}
                          >
                            {(activity.calculatedCredits ?? 0) > 0 ? `+${activity.calculatedCredits}` : activity.calculatedCredits ?? '...'}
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
    </>
  );
}

const ActivityFormFields = ({ control, isSubmitting, practices }: { control: any, isSubmitting: boolean, practices: CarbonPractice[] }) => {
    const {formState: { errors }, register} = useFormContext();
    return (
        <>
            <div className="space-y-2">
                <Label>Activity Type</Label>
                <Controller
                    control={control}
                    name="activityType"
                    render={({ field }) => (
                    <Select onValueChange={field.onChange} value={field.value} disabled={isSubmitting}>
                        <SelectTrigger><SelectValue placeholder="Select a practice..." /></SelectTrigger>
                        <SelectContent>
                        {practices?.map(p => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
                        </SelectContent>
                    </Select>
                    )}
                />
                {errors.activityType && <p className="text-sm text-destructive">{errors.activityType.message as string}</p>}
            </div>
            <div className="space-y-2">
                <Label htmlFor="area">Area (Hectares)</Label>
                <Input id="area" type="number" step="0.1" {...register('area')} placeholder="e.g., 10.5" disabled={isSubmitting} />
                {errors.area && <p className="text-sm text-destructive">{errors.area.message as string}</p>}
            </div>
            <div className="space-y-2">
                <Label htmlFor="pesticideUsed">Pesticide Used (optional)</Label>
                <Input id="pesticideUsed" {...register('pesticideUsed')} placeholder="e.g., Neem Oil, Glysophate" disabled={isSubmitting} />
            </div>
             <div className="space-y-2">
                <Label htmlFor="pesticideAmount">Pesticide Amount (L/kg, optional)</Label>
                <Input id="pesticideAmount" type="number" step="0.1" {...register('pesticideAmount')} placeholder="e.g., 2.5" disabled={isSubmitting} />
            </div>
            <div className="space-y-2">
                <Label htmlFor="notes">Additional Notes (optional)</Label>
                <Textarea id="notes" {...register('notes')} placeholder="e.g., Applied after heavy rainfall." disabled={isSubmitting} />
            </div>
            <ImageUploadField control={control} name="activityPhoto" label="Photo of Activity" disabled={isSubmitting} />
            <ImageUploadField control={control} name="cropPhoto" label="Photo of Crop" disabled={isSubmitting} />
            <ImageUploadField control={control} name="pesticidePhoto" label="Photo of Pesticide / Receipt (optional)" disabled={isSubmitting} required={false} />
        </>
    )
}


const ImageUploadField = ({
  name,
  control,
  label,
  disabled,
  required = true,
}: {
  name: string;
  control: any;
  label: string;
  disabled: boolean;
  required?: boolean;
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const files = useWatch({ control, name });
  const hasFile = files && files.length > 0;
  const { formState: { errors } } = useFormContext();
  const error = errors[name];

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, onBlur, value } }) => (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor={name} className={cn(disabled && 'text-muted-foreground')}>
              {label}
            </Label>
            {hasFile ? (
              <Badge variant="secondary" className="border-green-500 text-green-600">Uploaded</Badge>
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
            onClick={() => fileInputRef.current?.click()}
            className="w-full"
            disabled={disabled}
          >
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
