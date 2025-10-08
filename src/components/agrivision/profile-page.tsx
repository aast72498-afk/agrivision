"use client";

import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useAuth } from '@/hooks/use-auth';
import { getFirestore, doc, onSnapshot, setDoc } from 'firebase/firestore';
import { firebaseApp } from '@/firebase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Info } from 'lucide-react';
import type { UserProfile, UserPreferences } from '@/types';

const profileSchema = z.object({
  fullName: z.string().min(1, 'Full name is required'),
  farmName: z.string().min(1, 'Farm name is required'),
  location: z.string().min(1, 'Location is required'),
  phone: z.string().min(1, 'Phone number is required'),
  farmSize: z.coerce.number().positive('Farm size must be a positive number'),
  email: z.string().email(),
  unitSystem: z.enum(['metric', 'imperial']),
  notifications: z.object({
    sms: z.boolean(),
    email: z.boolean(),
    push: z.boolean(),
  }),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export function ProfilePage() {
  const { user, appId } = useAuth();
  const { toast } = useToast();
  const db = getFirestore(firebaseApp);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: '',
      farmName: '',
      location: '',
      phone: '',
      farmSize: 0,
      email: user?.email || '',
      unitSystem: 'metric',
      notifications: { sms: false, email: true, push: true },
    },
  });

  const { register, handleSubmit, reset, control, formState: { isDirty, isSubmitting } } = form;

  useEffect(() => {
    if (!user) return;
    const profileRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profiles', 'main');
    
    const unsubscribe = onSnapshot(profileRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() as UserProfile & UserPreferences;
        reset({
          fullName: data.fullName || '',
          farmName: data.farmName || '',
          location: data.location || '',
          phone: data.phone || '',
          farmSize: data.farmSize || 0,
          email: user.email || data.email || '',
          unitSystem: data.unitSystem || 'metric',
          notifications: data.notifications || { sms: false, email: true, push: true },
        });
      }
    });

    return () => unsubscribe();
  }, [user, db, reset, appId]);

  const onSubmit = async (data: ProfileFormValues) => {
    if (!user) return;
    const profileRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profiles', 'main');
    try {
      await setDoc(profileRef, data, { merge: true });
      toast({ title: 'Success', description: 'Your profile has been updated.' });
      reset(data); // Resets the dirty state
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to update profile.' });
    }
  };

  if (!user) {
    return (
      <div className="container mx-auto px-4 py-8 text-center">
        <h1 className="text-2xl font-bold">Login Required</h1>
        <p className="text-muted-foreground">Please log in to manage your profile.</p>
      </div>
    );
  }

  return (
    <TooltipProvider>
      <div className="container mx-auto px-4 py-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>Update your personal details here.</CardDescription>
            </CardHeader>
            <CardContent className="grid md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label htmlFor="fullName">Full Name</Label>
                <Input id="fullName" {...register('fullName')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="farmName">Farm Name</Label>
                <Input id="farmName" {...register('farmName')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" {...register('email')} disabled />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" type="tel" {...register('phone')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="location">Location</Label>
                <Input id="location" {...register('location')} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="farmSize">Farm Size (Acres)</Label>
                <Input id="farmSize" type="number" {...register('farmSize')} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Preferences</CardTitle>
              <CardDescription>Adjust your application settings.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <Label htmlFor="unitSystem" className="flex items-center gap-2">
                  Unit System
                  <Tooltip>
                    <TooltipTrigger asChild><Info className="w-4 h-4 text-muted-foreground"/></TooltipTrigger>
                    <TooltipContent>
                      <p>Affects how data like temperature and farm size are displayed.</p>
                    </TooltipContent>
                  </Tooltip>
                </Label>
                 <Controller
                    control={control}
                    name="unitSystem"
                    render={({ field }) => (
                      <Select onValueChange={field.onChange} value={field.value}>
                        <SelectTrigger className="w-[180px]">
                          <SelectValue placeholder="Select system" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="metric">Metric</SelectItem>
                          <SelectItem value="imperial">Imperial</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
              </div>
              <div className="space-y-4">
                  <Label>Notification Settings</Label>
                  <div className="flex items-center justify-between p-3 rounded-md border">
                    <Label htmlFor="sms-notifications">SMS Notifications</Label>
                    <Controller control={control} name="notifications.sms" render={({ field }) => (
                        <Switch id="sms-notifications" checked={field.value} onCheckedChange={field.onChange} />
                    )} />
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-md border">
                    <Label htmlFor="email-notifications">Email Notifications</Label>
                     <Controller control={control} name="notifications.email" render={({ field }) => (
                        <Switch id="email-notifications" checked={field.value} onCheckedChange={field.onChange} />
                    )} />
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-md border">
                    <Label htmlFor="push-notifications">Push Notifications</Label>
                     <Controller control={control} name="notifications.push" render={({ field }) => (
                        <Switch id="push-notifications" checked={field.value} onCheckedChange={field.onChange} />
                    )} />
                  </div>
              </div>
            </CardContent>
          </Card>
          
          <div className="flex justify-end">
            <Button type="submit" disabled={!isDirty || isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </div>
    </TooltipProvider>
  );
}

    