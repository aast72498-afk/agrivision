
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
import { doc, collection, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { CarbonPractice, UserProfile, CalculateCarbonCreditsOutput } from '@/types';
import { Upload, Coins, Trophy, Leaf, Sparkles, CheckCircle, XCircle } from 'lucide-react';
import { Skeleton } from '../ui/skeleton';
import practicesData from '@/lib/carbon-practices.json';
import { calculateCarbonCredits } from '@/ai/flows/calculate-carbon-credits';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogAction } from '@/components/ui/alert-dialog';
import { errorEmitter } from '@/firebase/error-emitter';
import { FirestorePermissionError } from '@/firebase/errors';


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

  const [analysisResult, setAnalysisResult] = useState<CalculateCarbonCreditsOutput | null>(null);
  const [isResultOpen, setIsResultOpen] = useState(false);

  const userProfileRef = useMemoFirebase(() => user ? doc(firestore, 'users', user.uid) : null, [user, firestore]);
  
  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);

  const formMethods = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
  });

  const { handleSubmit, control, reset, formState: { isSubmitting } } = formMethods;

  const getFileAsDataUri = (fileList: FileList | undefined): Promise<string> => {
    return new Promise((resolve, reject) => {
        if (!fileList || fileList.length === 0) {
            resolve('');
            return;
        }
        const file = fileList[0];
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
  };

  const onSubmit = async (data: ActivityFormValues) => {
    if (!user || !firestore) {
        toast({ variant: 'destructive', title: 'Not Authenticated', description: 'You must be logged in to log an activity.' });
        return;
    }

    try {
        const [activityPhotoUrl, cropPhotoUrl, pesticidePhotoUrl] = await Promise.all([
            getFileAsDataUri(data.activityPhoto),
            getFileAsDataUri(data.cropPhoto),
            getFileAsDataUri(data.pesticidePhoto),
        ]);

        const result = await calculateCarbonCredits({
            userId: user.uid,
            activityType: data.activityType,
            area: data.area,
            pesticideUsed: data.pesticideUsed,
            pesticideAmount: data.pesticideAmount,
            notes: data.notes,
            activityPhotoUrl,
            cropPhotoUrl,
            pesticidePhotoUrl,
        });

        setAnalysisResult(result);
        setIsResultOpen(true);
        
        const batch = writeBatch(firestore);
        
        const activityData = {
            userId: user.uid,
            activityType: data.activityType,
            area: data.area || null,
            pesticideUsed: data.pesticideUsed || null,
            pesticideAmount: data.pesticideAmount || null,
            photoUrls: [activityPhotoUrl, cropPhotoUrl, pesticidePhotoUrl].filter(Boolean),
            status: result.isApproved ? 'Approved' : 'Rejected',
            createdAt: serverTimestamp(),
            calculatedCredits: result.estimatedCO2SavedKg,
            advice: result.reductionAdvice
        };
        const activityRef = doc(collection(firestore, 'activities'));
        batch.set(activityRef, activityData);
        
        const suggestionData = {
            userId: user.uid,
            relatedActivityId: activityRef.id,
            suggestionText: result.climateImpactAnalysis,
            createdAt: serverTimestamp(),
            isRead: false
        };
        const suggestionRef = doc(collection(firestore, 'suggestions'));
        batch.set(suggestionRef, suggestionData);
        
        let profileUpdateData: { totalCarbonCredits: number } | null = null;
        if (result.isApproved && userProfileRef) {
            const currentCredits = userProfile?.totalCarbonCredits || 0;
            profileUpdateData = {
                totalCarbonCredits: currentCredits + result.estimatedCO2SavedKg
            };
            batch.update(userProfileRef, profileUpdateData);
        }

        // The batch.commit() is NOT awaited. Instead, we chain a .catch() block.
        batch.commit()
            .then(() => {
                toast({
                    title: 'Activity Processed & Saved!',
                    description: `You've earned ${result.estimatedCO2SavedKg.toFixed(2)} credits.`,
                });
                reset();
            })
            .catch(async (serverError) => {
                // On failure, we construct and emit the detailed error.
                // We create a representative payload of what the batch tried to do.
                const batchPayload = {
                    activity: activityData,
                    suggestion: suggestionData,
                    profileUpdate: profileUpdateData,
                };

                const permissionError = new FirestorePermissionError({
                    // We report the error on the 'activities' collection as it's the primary write.
                    path: activityRef.path,
                    operation: 'write', // 'write' covers create/set/update in a batch
                    requestResourceData: batchPayload,
                });
        
                // Emit the error for the global listener to catch and display.
                errorEmitter.emit('permission-error', permissionError);
            });

    } catch (error) {
        console.error("Error during AI analysis or data preparation:", error);
        toast({
            variant: "destructive",
            title: "Analysis Failed",
            description: "Could not process your activity before saving. Please try again.",
        });
    }
  };
  
  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <h1 className="text-3xl font-bold">Carbon Credits Dashboard</h1>
      
      <div className="grid lg:grid-cols-2 gap-6">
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
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        <FormProvider {...formMethods}>
          <form onSubmit={handleSubmit(onSubmit)}>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Leaf /> Log a Climate-Smart Activity</CardTitle>
                <CardDescription>Submit your activities to get instant AI-powered advice and earn credits.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 max-h-[60vh] overflow-y-auto pr-3">
                <ActivityFormFields control={control} isSubmitting={isSubmitting} practices={practices} />
              </CardContent>
              <CardFooter>
                <Button type="submit" disabled={isSubmitting} className="w-full">
                  {isSubmitting ? 'Analyzing...' : 'Log Activity & Get Instant Advice'}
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
                <p>1. <strong>Log Your Activity:</strong> Fill out the form with details and upload photo proof.</p>
                <p>2. <strong>Instant Analysis:</strong> Our AI will analyze your submission in real-time.</p>
                <p>3. <strong>Get Feedback:</strong> A pop-up will instantly show your earned credits, approval status, and custom advice.</p>
                <p>4. <strong>Earn & Climb:</strong> Approved credits are automatically added to your total, and your rank is updated.</p>
            </CardContent>
          </Card>
        </div>
      </div>
       {analysisResult && (
        <AlertDialog open={isResultOpen} onOpenChange={setIsResultOpen}>
          <AlertDialogContent className="max-w-lg">
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-2xl">
                {analysisResult.isApproved 
                    ? <CheckCircle className="text-green-500"/> 
                    : <XCircle className="text-destructive"/>
                }
                Analysis Complete: {analysisResult.isApproved ? 'Approved' : 'Rejected'}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {analysisResult.verificationDetails}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="py-4 space-y-4 text-sm">
                <div className="flex justify-between items-center bg-primary/10 p-3 rounded-lg">
                    <span className="font-semibold text-primary">Carbon Credits Earned</span>
                    <span className="font-bold text-lg text-primary">{analysisResult.estimatedCO2SavedKg.toFixed(2)} kg CO₂e</span>
                </div>
                 <div>
                    <h4 className="font-semibold mb-1 flex items-center gap-2"><Sparkles className="w-4 h-4 text-accent" /> AI-Powered Advice</h4>
                    <p className="text-muted-foreground bg-muted p-3 rounded-md">{analysisResult.reductionAdvice}</p>
                 </div>
                 <div>
                    <h4 className="font-semibold mb-1">Climate Impact Analysis</h4>
                    <p className="text-muted-foreground">{analysisResult.climateImpactAnalysis}</p>
                 </div>
            </div>
            <AlertDialogFooter>
              <AlertDialogAction onClick={() => setIsResultOpen(false)}>Close</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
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
  const { formState: { errors }, register } = useFormContext();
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

    