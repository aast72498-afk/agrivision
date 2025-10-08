"use client";

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { AgriVisionLogo } from './icons';
import { useAuth as useFirebaseAuth } from '@/hooks/use-auth';

const authSchema = z.object({
  email: z.string().email({ message: 'Invalid email address.' }),
  password: z.string().min(6, { message: 'Password must be at least 6 characters.' }),
});

type AuthFormValues = z.infer<typeof authSchema>;

interface AuthDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoginSuccess?: () => void;
}

export function AuthDialog({ open, onOpenChange, onLoginSuccess }: AuthDialogProps) {
  const [isLoginView, setIsLoginView] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const { toast } = useToast();
  const { auth } = useFirebaseAuth();

  const { register, handleSubmit, formState: { errors }, reset } = useForm<AuthFormValues>({
    resolver: zodResolver(authSchema),
  });

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) {
      reset();
      setIsLoginView(true);
    }
    onOpenChange(isOpen);
  };

  const onSubmit = async (data: AuthFormValues) => {
    setIsLoading(true);
    if (!auth) {
      toast({
        variant: "destructive",
        title: "Authentication Failed",
        description: "Firebase Auth is not initialized.",
      });
      setIsLoading(false);
      return;
    }
    try {
      if (isLoginView) {
        await signInWithEmailAndPassword(auth, data.email, data.password);
        toast({ title: "Login Successful", description: "Welcome back to AgriVision!" });
      } else {
        await createUserWithEmailAndPassword(auth, data.email, data.password);
        toast({ title: "Sign Up Successful", description: "Your account has been created." });
      }
      onLoginSuccess?.();
      handleOpenChange(false);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Authentication Failed",
        description: error.message || "An unexpected error occurred.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader className="items-center text-center">
          <AgriVisionLogo className="h-10 w-auto text-primary" />
          <DialogTitle className="text-2xl font-bold">{isLoginView ? 'Welcome Back' : 'Create an Account'}</DialogTitle>
          <DialogDescription>
            {isLoginView ? "Log in to access your personalized dashboard." : "Sign up to get started with AgriVision."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" placeholder="name@example.com" {...register('email')} />
            {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" {...register('password')} />
            {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
          </div>
          <Button type="submit" disabled={isLoading} className="w-full">
            {isLoading ? 'Processing...' : (isLoginView ? 'Log In' : 'Sign Up')}
          </Button>
        </form>
        <div className="text-center text-sm">
          {isLoginView ? "Don't have an account? " : "Already have an account? "}
          <Button variant="link" className="p-0 h-auto" onClick={() => setIsLoginView(!isLoginView)}>
            {isLoginView ? 'Sign Up' : 'Log In'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
