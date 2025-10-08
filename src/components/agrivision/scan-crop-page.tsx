"use client";

import { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { analyzeCropImageAndProvideAdvice } from '@/ai/flows/analyze-crop-image-and-provide-advice';
import { storeAIScanResults } from '@/ai/flows/store-ai-scan-results';
import { useAuth } from '@/hooks/use-auth';
import { Skeleton } from '@/components/ui/skeleton';
import { Upload, List, Sparkles, AlertTriangle, Leaf } from 'lucide-react';
import { getFirestore, collection, query, onSnapshot, orderBy } from 'firebase/firestore';
import { firebaseApp } from '@/firebase/client';
import { formatDistanceToNow } from 'date-fns';
import type { AnalyzeCropImageAndProvideAdviceOutput, ScanResult } from '@/types';

// Utility to resize image
const resizeImage = (file: File, maxSize: number): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = document.createElement('img');
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height) {
          if (width > maxSize) {
            height *= maxSize / width;
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width *= maxSize / height;
            height = maxSize;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Could not get canvas context'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL(file.type));
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export function ScanCropPage() {
  const [view, setView] = useState<'scan' | 'history'>('scan');
  const [preview, setPreview] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalyzeCropImageAndProvideAdviceOutput | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [scanHistory, setScanHistory] = useState<ScanResult[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { user, appId } = useAuth();
  const db = getFirestore(firebaseApp);

  useEffect(() => {
    if (!user || view !== 'history') return;
    const q = query(collection(db, 'artifacts', appId, 'users', user.uid, 'scans'), orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const history: ScanResult[] = [];
      querySnapshot.forEach((doc) => {
        history.push({ id: doc.id, ...doc.data() } as ScanResult);
      });
      setScanHistory(history);
    });
    return () => unsubscribe();
  }, [user, db, view, appId]);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setAnalysisResult(null);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAnalyze = async () => {
    if (!preview) {
      toast({ variant: 'destructive', title: 'No image selected', description: 'Please select an image to analyze.' });
      return;
    }
    if (!user) {
        toast({ variant: 'destructive', title: 'Authentication required', description: 'Please log in to save and view scan history.' });
    }

    setIsLoading(true);
    try {
      const result = await analyzeCropImageAndProvideAdvice({ photoDataUri: preview });
      setAnalysisResult(result);
      toast({ title: 'Analysis Complete', description: 'AI diagnosis and advice are ready.' });

      if(user) {
        const file = fileInputRef.current?.files?.[0];
        if (!file) return;
        const thumbnail = await resizeImage(file, 200);

        await storeAIScanResults({
          userId: user.uid,
          timestamp: new Date().toISOString(),
          cropName: result.cropName,
          diagnosis: result.diagnosis,
          advice: result.advice,
          imageThumbnail: thumbnail,
        });
      }

    } catch (error) {
      toast({ variant: 'destructive', title: 'Analysis Failed', description: 'An error occurred during analysis.' });
    } finally {
      setIsLoading(false);
    }
  };

  const AnalysisResultContent = () => (
    <div className="space-y-6">
      <div>
        <h3 className="font-semibold text-lg flex items-center gap-2"><Leaf className="text-primary"/> Crop Name</h3>
        <p className="text-muted-foreground">{analysisResult?.cropName}</p>
      </div>
      <div>
        <h3 className="font-semibold text-lg flex items-center gap-2"><AlertTriangle className="text-destructive"/> Diagnosis</h3>
        <p className="text-muted-foreground whitespace-pre-wrap">{analysisResult?.diagnosis}</p>
      </div>
      <div>
        <h3 className="font-semibold text-lg flex items-center gap-2"><Sparkles className="text-accent-foreground"/> AI-Powered Advice</h3>
        <p className="text-muted-foreground whitespace-pre-wrap">{analysisResult?.advice}</p>
      </div>
    </div>
  );

  const ScanView = () => (
    <div className="grid md:grid-cols-2 gap-8">
      <Card>
        <CardHeader>
          <CardTitle>1. Capture Image</CardTitle>
          <CardDescription>Upload a clear photo of the crop for analysis.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center justify-center gap-4">
          <div className="w-full h-64 rounded-lg border-2 border-dashed flex items-center justify-center bg-muted/50">
            {preview ? (
              <Image src={preview} alt="Crop preview" width={256} height={256} className="max-h-full w-auto object-contain rounded-md" />
            ) : (
              <div className="text-center text-muted-foreground">
                <Upload className="mx-auto h-12 w-12" />
                <p>Image preview will appear here</p>
              </div>
            )}
          </div>
          <Input type="file" accept="image/*" ref={fileInputRef} onChange={handleFileChange} className="hidden" id="file-upload" />
          <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" /> Select Image
          </Button>
        </CardContent>
        <CardFooter>
          <Button onClick={handleAnalyze} disabled={isLoading || !preview} className="w-full">
            {isLoading ? 'Analyzing...' : <><Sparkles className="mr-2 h-4 w-4" /> Analyze Crop</>}
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. Analysis Results</CardTitle>
          <CardDescription>AI-driven diagnosis and actionable advice will appear here.</CardDescription>
        </CardHeader>
        <CardContent className="min-h-64">
          {isLoading && (
            <div className="space-y-4">
              <Skeleton className="h-4 w-[100px]" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-[150px]" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-4 w-[120px]" />
              <Skeleton className="h-16 w-full" />
            </div>
          )}
          {!isLoading && analysisResult && <AnalysisResultContent />}
          {!isLoading && !analysisResult && (
            <div className="text-center text-muted-foreground pt-16">Results will be displayed here.</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
  
  const HistoryView = () => (
    <Card>
      <CardHeader>
        <CardTitle>Scan History</CardTitle>
        <CardDescription>A log of all your previous crop scans.</CardDescription>
      </CardHeader>
      <CardContent>
        {scanHistory.length > 0 ? (
          <ul className="space-y-4">
            {scanHistory.map(scan => (
              <li key={scan.id} className="flex items-center gap-4 p-3 border rounded-lg hover:bg-muted/50">
                <Image src={scan.imageThumbnail} alt={scan.cropName} width={64} height={64} className="rounded-md object-cover"/>
                <div className="flex-grow">
                  <p className="font-semibold">{scan.cropName}</p>
                  <p className="text-sm text-muted-foreground">{scan.diagnosis}</p>
                </div>
                <div className="text-sm text-muted-foreground text-right">
                  {formatDistanceToNow(new Date(scan.timestamp), { addSuffix: true })}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="text-center text-muted-foreground py-12">
            <p>No scans found.</p>
            <p>Your saved scan history will appear here.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold text-gray-800 dark:text-white">Scan Crop</h1>
        <Button variant="outline" onClick={() => setView(view === 'scan' ? 'history' : 'scan')}>
          {view === 'scan' ? <><List className="mr-2 h-4 w-4"/> View Scan History</> : <><Sparkles className="mr-2 h-4 w-4"/> New Scan</>}
        </Button>
      </div>
      {view === 'scan' ? <ScanView /> : <HistoryView />}
    </div>
  );
}
