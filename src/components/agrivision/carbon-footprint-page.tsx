
"use client";

import { useState } from 'react';
import { useForm, Controller, FormProvider, useFormContext } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/use-auth';
import { useFirestore, useDoc, useMemoFirebase } from '@/firebase';
import { collection, query, where, orderBy, limit, doc } from 'firebase/firestore';
import type { ActivityLog, CarbonPractice, UserProfile } from '@/types';
import { Upload, Coins, Trophy, Activity, Leaf } from 'lucide-react';
import { Skeleton } from '../ui/skeleton';
import practicesData from '@/lib/carbon-practices.json';
import { addDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { serverTimestamp } from 'firebase/firestore';

const activitySchema = z.object({
  activityType: z.string().min(1, 'Please select a practice.'),
  area: z.coerce.number().optional(),
  pesticideUsed: z.string().optional(),
  pesticideAmount: z.coerce.number().optional(),
  notes: z.string().optional(),
  activityPhoto: z.any().optional(),
  cropPhoto: z.any().optional(),
  pesticidePhoto: z.any().optional(),
});

type ActivityFormValues = z.infer<typeof activitySchema>;

export function CarbonFootprintPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const firestore = useFirestore();
  const practices: CarbonPractice[] = practicesData.practices;

  const userProfileRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid) : null, [user, firestore]);
  
  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);

  const formMethods = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
  });

  const { handleSubmit, control, reset, formState: { isSubmitting } } = formMethods;

  const getFileAsDataUri = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  };

  const onSubmit = async (data: ActivityFormValues) => {
    if (!user) {
        toast({ variant: 'destructive', title: 'Not Authenticated', description: 'You must be logged in to log an activity.' });
        return;
    }

    try {
        const activityPhotoUrl = data.activityPhoto?.[0] ? await getFileAsDataUri(data.activityPhoto[0]) : '';
        const cropPhotoUrl = data.cropPhoto?.[0] ? await getFileAsDataUri(data.cropPhoto[0]) : '';
        const pesticidePhotoUrl = data.pesticidePhoto?.[0] ? await getFileAsDataUri(data.pesticidePhoto[0]) : '';

        const activityRef = collection(firestore, 'activities');
        await addDocumentNonBlocking(activityRef, {
            userId: user.uid,
            activityType: data.activityType,
            area: data.area || null,
            pesticideUsed: data.pesticideUsed || null,
            pesticideAmount: data.pesticideAmount || null,
            notes: data.notes || null,
            photoUrls: [activityPhotoUrl, cropPhotoUrl, pesticidePhotoUrl].filter(Boolean),
            status: 'Pending',
            createdAt: serverTimestamp(),
            calculatedCredits: 0,
            advice: 'Your activity is being processed. Advice will appear shortly.'
        });

        toast({
            title: 'Activity Logged!',
            description: 'Your activity is being processed. Credits and advice will appear shortly.',
        });
        reset();

    } catch (error) {
        console.error("Error logging activity:", error);
        toast({
            variant: "destructive",
            title: "Submission Failed",
            description: "Could not log your activity. Please try again.",
        });
    }
  };
  
  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <h1 className="text-3xl font-bold">Carbon Credits Dashboard</h1>
      
      <div className="grid lg:grid-cols-3 gap-6">
        <StatCard 
          title="Your Total Credits" 
          value={userProfile?.totalCarbonCredits?.toFixed(2) || '0'} 
          icon={Coins} 
          isLoading={isProfileLoading}
        />
        <StatCard 
          title="Your Rank" 
          value={`#${userProfile?.rank || 'N/A'}`} 
          description="in your district" 
          icon={Trophy} 
          isLoading={isProfileLoading}
        />
        <StatCard 
          title="Activities Logged" 
          value={'0'} 
          icon={Activity} 
          isLoading={isProfileLoading}
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        <FormProvider {...formMethods}>
          <form onSubmit={handleSubmit(onSubmit)}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Leaf /> Log a Climate-Smart Activity</CardTitle>
                <CardDescription>Submit your activities to earn credits and get AI-powered advice.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 max-h-[60vh] overflow-y-auto pr-3">
                <ActivityFormFields control={control} isSubmitting={isSubmitting} practices={practices} />
              </CardContent>
              <CardFooter>
                <Button type="submit" disabled={isSubmitting} className="w-full">
                  {isSubmitting ? 'Submitting...' : 'Log Activity & Get Advice'}
                </Button>
              </CardFooter>
            </Card>
          </form>
        </FormProvider>

        <div className="space-y-8">
          <Card className="h-full">
            <CardHeader>
              <CardTitle>How it Works</CardTitle>
            </CardHeader>
            <CardContent className="text-muted-foreground space-y-4">
                <p>1. <strong>Log Your Activity:</strong> Fill out the form on the left with details about a climate-smart practice you've performed.</p>
                <p>2. <strong>Provide Proof:</strong> Upload a photo of the activity as proof. Optional photos for crops or materials can also be added.</p>
                <p>3. <strong>AI Analysis:</strong> Our AI will analyze your submission and calculate the carbon credits you've earned.</p>
                <p>4. <strong>Earn Credits:</strong> Once approved, the credits will be added to your total, and your rank will be updated.</p>
                <p>Your recent activities and AI-generated advice will appear here once you've logged them.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

const StatCard = ({ title, value, description, icon: Icon, isLoading }: { title: string, value: string, description?: string, icon: React.ElementType, isLoading: boolean }) => (
  <Card>
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-medium">{title}</CardTitle>
      <Icon className="h-4 w-4 text-muted-foreground" />
    </CardHeader>
    <CardContent>
      {isLoading ? <Skeleton className="h-8 w-24" /> : (
        <>
          <div className="text-2xl font-bold">{value}</div>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </>
      )}
    </CardContent>
  </Card>
);

const ActivityFormFields = ({ control, isSubmitting, practices }: { control: any, isSubmitting: boolean, practices: CarbonPractice[] }) => {
    const {formState: { errors }, register} = useFormContext();
    return (
        <>
            <div className="space-y-2">
                <Label htmlFor="activityType">Climate-Smart Practice</Label>
                <Controller
                    name="activityType"
                    control={control}
                    render={({ field }) => (
                        <Select onValueChange={field.onChange} value={field.value} disabled={isSubmitting}>
                            <SelectTrigger id="activityType">
                                <SelectValue placeholder="Select a practice" />
                            </SelectTrigger>
                            <SelectContent>
                                {practices.map(p => <SelectItem key={p.id} value={p.name}>{p.name}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    )}
                />
                {errors.activityType && <p className="text-sm text-destructive">{errors.activityType.message?.toString()}</p>}
            </div>

            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                    <Label htmlFor="area">Area (Acres)</Label>
                    <Input id="area" type="number" placeholder="e.g., 10" {...register('area')} disabled={isSubmitting} />
                </div>
                <div className="space-y-2">
                    <Label htmlFor="pesticideAmount">Pesticide Amount (L)</Label>
                    <Input id="pesticideAmount" type="number" placeholder="e.g., 2.5" {...register('pesticideAmount')} disabled={isSubmitting} />
                </div>
            </div>

            <div className="space-y-2">
                <Label htmlFor="pesticideUsed">Pesticide Used (optional)</Label>
                <Input id="pesticideUsed" placeholder="e.g., Neem Oil" {...register('pesticideUsed')} disabled={isSubmitting} />
            </div>

            <div className="space-y-2">
                <Label htmlFor="notes">Notes (optional)</Label>
                <Textarea id="notes" placeholder="Add any relevant notes about the activity..." {...register('notes')} disabled={isSubmitting} />
            </div>
            
            <FileUploadField name="activityPhoto" label="Activity Photo (Proof)" control={control} disabled={isSubmitting} />
            <FileUploadField name="cropPhoto" label="Crop Photo (Optional)" control={control} disabled={isSubmitting} />
            <FileUploadField name="pesticidePhoto" label="Pesticide/Receipt Photo (Optional)" control={control} disabled={isSubmitting} />
        </>
    )
};


const FileUploadField = ({ name, label, control, disabled }: { name: string, label: string, control: any, disabled: boolean }) => {
  const { formState: { errors } } = useFormContext();
  const [fileName, setFileName] = useState('');

  return (
    <div className="space-y-2">
        <Label>{label}</Label>
        <div className="flex items-center gap-2">
             <Controller
                name={name}
                control={control}
                render={({ field }) => (
                    <Input
                        id={name}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                            field.onChange(e.target.files);
                            setFileName(e.target.files?.[0]?.name || '');
                        }}
                        disabled={disabled}
                    />
                )}
            />
            <Button asChild variant="outline" size="sm" disabled={disabled}>
                <label htmlFor={name} className="cursor-pointer">
                    <Upload className="w-4 h-4 mr-2" />
                    Choose File
                </label>
            </Button>
            {fileName && <span className="text-sm text-muted-foreground truncate">{fileName}</span>}
        </div>
        {errors[name] && <p className="text-sm text-destructive">{errors[name]?.message?.toString()}</p>}
    </div>
  );
};

    