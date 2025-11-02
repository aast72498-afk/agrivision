
"use client";

import React, { useEffect, useState, useMemo } from 'react';
import { collection, query, orderBy, onSnapshot, Query, DocumentData } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { useAuth } from '@/hooks/use-auth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertCircle, CheckCircle, XCircle, ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ViewType } from '@/types';

// This type should ideally be in your types/index.ts file
type Activity = {
    id: string;
    name: string;
    email: string;
    carbonScore: number;
    verified: boolean;
    userId: string; // Assuming you have userId to compare against logged-in user
};

interface LeaderboardPageProps {
  setActiveView: (view: ViewType) => void;
}

export function LeaderboardPage({ setActiveView }: LeaderboardPageProps) {
  const [leaderboardData, setLeaderboardData] = useState<Activity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const { user } = useAuth();
  const firestore = useFirestore();

  const activitiesQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return query(collection(firestore, 'activities'), orderBy('carbonScore', 'asc'));
  }, [firestore]);


  useEffect(() => {
    if (!activitiesQuery) {
        setIsLoading(false);
        setError("Firestore is not available.");
        return;
    }

    const unsubscribe = onSnapshot(activitiesQuery, 
        (snapshot) => {
            const data = snapshot.docs.map(doc => ({
                id: doc.id,
                ...doc.data()
            } as Activity));
            setLeaderboardData(data);
            setIsLoading(false);
            setError(null);
        },
        (err) => {
            console.error(err);
            if (err.code === 'permission-denied') {
                setError("Leaderboard data is protected. Please adjust Firestore rules to allow read access to /activities.");
            } else {
                setError("An error occurred while fetching the leaderboard.");
            }
            setIsLoading(false);
        }
    );

    return () => unsubscribe();
  }, [activitiesQuery]);

  return (
    <div className="container mx-auto px-4 py-8">
      <Card className="animate-fade-in">
        <CardHeader>
          <div className="flex justify-between items-center">
            <CardTitle>Live Carbon Footprint Leaderboard</CardTitle>
            <Button variant="outline" onClick={() => setActiveView('carbon')}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Tracker
            </Button>
          </div>
          <CardDescription>
            See who is leading the way in reducing their carbon footprint. Scores are ordered from lowest to highest.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && (
            <div className="space-y-2">
              <p className='text-center text-muted-foreground'>Loading leaderboard...</p>
              {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Permission Error</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {!isLoading && !error && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[50px]">Rank</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead className="text-right">Carbon Score (kg CO₂)</TableHead>
                  <TableHead className="text-center">Verified</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {leaderboardData.map((entry, index) => (
                  <TableRow
                    key={entry.id}
                    className={cn(user && entry.userId === user.uid ? 'bg-primary/10' : '')}
                  >
                    <TableCell className="font-bold">{index + 1}</TableCell>
                    <TableCell>{entry.name}</TableCell>
                    <TableCell>{entry.email}</TableCell>
                    <TableCell className="text-right font-mono">{entry.carbonScore.toFixed(2)}</TableCell>
                    <TableCell className="text-center">
                      {entry.verified ? (
                        <CheckCircle className="h-5 w-5 text-green-500 mx-auto" />
                      ) : (
                        <XCircle className="h-5 w-5 text-red-500 mx-auto" />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
