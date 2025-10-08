"use client";

import { useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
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
  const { toast } = useToast();

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: 'Demo User',
      farmName: 'Demo Farm',
      location: 'California, USA',
      phone: '123-456-7890',
      farmSize: 100,
      email: 'demo@example.com',
      unitSystem: 'metric',
      notifications: { sms: false, email: true, push: true },
    },
  });

  const { register, handleSubmit, reset, control, formState: { isDirty, isSubmitting } } = form;

  const onSubmit = async (data: ProfileFormValues) => {
    toast({ title: 'Success', description: 'Your profile has been updated (demo only).' });
    reset(data); // Resets the dirty state
  };

  return (
    <TooltipProvider>
      <div className="container mx-auto px-4 py-8">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>Update your personal details here. (Authentication is disabled)</CardDescription>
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
