"use client";

import { useState, useRef, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { analyzeCropImageAndProvideAdvice } from '@/ai/flows/analyze-crop-image-and-provide-advice';
import { analyzeSandImageAndProvideAdvice } from '@/ai/flows/analyze-sand-image-and-provide-advice';
import { storeAIScanResults } from '@/ai/flows/store-ai-scan-results';
import { useAuth } from '@/hooks/use-auth';
import { Skeleton } from '@/components/ui/skeleton';
import { Upload, List, Sparkles, AlertTriangle, Leaf, Camera, Info, VideoOff } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import type { AnalyzeCropImageAndProvideAdviceOutput, AnalyzeSandImageAndProvideAdviceOutput, ScanResult } from '@/types';
import { useFirestore, useCollection, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";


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
  const [cropAnalysisResult, setCropAnalysisResult] = useState<AnalyzeCropImageAndProvideAdviceOutput | null>(null);
  const [sandAnalysisResult, setSandAnalysisResult] = useState<AnalyzeSandImageAndProvideAdviceOutput | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'crop' | 'sand'>('crop');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const { toast } = useToast();
  const { user } = useAuth();
  const firestore = useFirestore();

  const scanHistoryRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return collection(firestore, `users/${user.uid}/scans`);
  }, [user, firestore]);

  const { data: scanHistory, isLoading: isHistoryLoading } = useCollection<ScanResult>(scanHistoryRef);

  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
      setIsCameraOpen(false);
    }
  }, []);

  const startCamera = useCallback(async () => {
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true });
        setHasCameraPermission(true);
        setIsCameraOpen(true);
        setPreview(null);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (error) {
        console.error('Error accessing camera:', error);
        setHasCameraPermission(false);
        setIsCameraOpen(false);
        toast({
          variant: 'destructive',
          title: 'Camera Access Denied',
          description: 'Please enable camera permissions in your browser settings.',
        });
      }
    }
  }, [toast]);

  useEffect(() => {
    // Cleanup camera on component unmount
    return () => {
      stopCamera();
    };
  }, [stopCamera]);
  
  const handleTabChange = (value: string) => {
      setActiveTab(value as 'crop' | 'sand');
      setPreview(null);
      setCropAnalysisResult(null);
      setSandAnalysisResult(null);
      stopCamera();
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      stopCamera();
      setCropAnalysisResult(null);
      setSandAnalysisResult(null);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };
  
  const handleCapture = () => {
    if (isCameraOpen && videoRef.current) {
        const canvas = document.createElement('canvas');
        canvas.width = videoRef.current.videoWidth;
        canvas.height = videoRef.current.videoHeight;
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
            const dataUri = canvas.toDataURL('image/jpeg');
            setPreview(dataUri);
            stopCamera();
        }
    }
  };

  const handleAnalyze = async () => {
    if (!preview) {
      toast({ variant: 'destructive', title: 'No image selected', description: 'Please select an image to analyze.' });
      return;
    }
    
    setIsLoading(true);
    setCropAnalysisResult(null);
    setSandAnalysisResult(null);

    try {
        if (activeTab === 'crop') {
            const result = await analyzeCropImageAndProvideAdvice({ photoDataUri: preview });
            setCropAnalysisResult(result);
            toast({ title: 'Crop Analysis Complete', description: 'AI diagnosis and advice are ready.' });
      
            if(user) {
              const thumbnail = await resizeImageFromDataUri(preview, 200);
      
              await storeAIScanResults({
                userId: user.uid,
                timestamp: new Date().toISOString(),
                cropName: result.cropName,
                diagnosis: result.diagnosis,
                advice: result.advice,
                imageThumbnail: thumbnail,
              });
            }
        } else {
            const result = await analyzeSandImageAndProvideAdvice({ photoDataUri: preview });
            setSandAnalysisResult(result);
            toast({ title: 'Sand Analysis Complete', description: 'AI recommendations are ready.' });
        }

    } catch (error) {
      toast({ variant: 'destructive', title: 'Analysis Failed', description: 'An error occurred during analysis.' });
    } finally {
      setIsLoading(false);
    }
  };
  
  const resizeImageFromDataUri = (dataUri: string, maxSize: number): Promise<string> => {
      return new Promise((resolve, reject) => {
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
              resolve(canvas.toDataURL('image/jpeg'));
          };
          img.onerror = reject;
          img.src = dataUri;
      });
  };

  const AnalysisResultContent = () => (
    <div className="space-y-6 text-sm">
        {cropAnalysisResult && (
            <>
                <InfoBlock title="Scan Crop" content={cropAnalysisResult.cropName} icon={Leaf} />
                <InfoBlock title="Diagnosis" content={cropAnalysisResult.diagnosis} icon={AlertTriangle} destructive />
                <InfoBlock title="AI-Powered Advice" content={cropAnalysisResult.advice} icon={Sparkles} />
                <InfoBlock title="Climate Prediction" content={cropAnalysisResult.climatePrediction} icon={Info} />
                <InfoBlock title="Climate Effect" content={cropAnalysisResult.climateAffect} icon={Info} />
                <InfoBlock title="Pesticides in India" content={cropAnalysisResult.pesticidesInIndia} icon={Info} />
                <InfoBlock title="Pesticide Uses" content={cropAnalysisResult.pesticideUses} icon={Info} />
                <InfoBlock title="Summary" content={cropAnalysisResult.summary} icon={Info} />
            </>
        )}
        {sandAnalysisResult && (
            <>
                <InfoBlock title="Scan Sand" content="Soil Analysis" icon={Leaf} />
                <InfoBlock title="Capacity to Grow" content={sandAnalysisResult.capacityToGrow} icon={Info} />
                <InfoPesticides title="Pesticides for Growth" content={sandAnalysisResult.pesticidesForGrowth} icon={Info} />
                <InfoBlock title="Water Needed" content={sandAnalysisResult.waterNeeded} icon={Info} />
                <InfoBlock title="Water Percentage" content={sandAnalysisResult.waterPercentage} icon={Info} />
            </>
        )}
    </div>
  );

  const InfoBlock = ({ title, content, icon: Icon, destructive = false }: { title: string, content?: string, icon: React.ElementType, destructive?: boolean }) => (
    <div>
        <h3 className={`font-semibold text-lg flex items-center gap-2 ${destructive ? 'text-destructive' : 'text-primary'}`}>
            <Icon className="w-5 h-5" /> {title}
        </h3>
        <p className="text-muted-foreground mt-1 whitespace-pre-wrap">{content || 'N/A'}</p>
    </div>
  );
  
  const InfoPesticides = ({ title, content, icon: Icon }: { title: string, content?: string, icon: React.ElementType }) => (
    <div>
        <h3 className="font-semibold text-lg flex items-center gap-2 text-primary">
            <Icon className="w-5 h-5" /> {title}
        </h3>
        <p className="text-muted-foreground mt-1 whitespace-pre-wrap">{content || 'N/A'}</p>
    </div>
    );

  const ScanView = () => (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="crop">Scan Crop</TabsTrigger>
            <TabsTrigger value="sand">Scan Sand</TabsTrigger>
        </TabsList>
        <TabsContent value="crop">
            <ScanInterface />
        </TabsContent>
        <TabsContent value="sand">
            <ScanInterface />
        </TabsContent>
    </Tabs>
  );

  const ScanInterface = () => (
    <div className="grid md:grid-cols-2 gap-8 mt-4">
    <Card>
      <CardHeader>
        <CardTitle>1. Capture Image</CardTitle>
        <CardDescription>Upload a photo or use your camera to scan.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col items-center justify-center gap-4">
        <div className="w-full h-64 rounded-lg border-2 border-dashed flex items-center justify-center bg-muted/50 overflow-hidden">
          {preview ? (
            <Image src={preview} alt="Preview" width={256} height={256} className="max-h-full w-auto object-contain rounded-md" />
          ) : isCameraOpen ? (
            <video ref={videoRef} className="w-full h-full object-cover" autoPlay muted playsInline />
          ) : (
            <div className="text-center text-muted-foreground p-4">
              <Camera className="mx-auto h-12 w-12" />
              <p>Enable camera access or upload an image.</p>
            </div>
          )}
        </div>
        {hasCameraPermission === false && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>Camera Access Denied</AlertTitle>
            <AlertDescription>
              Please enable camera permissions in your browser settings to use the camera feature.
            </AlertDescription>
          </Alert>
        )}
        <Input type="file" accept="image/*" ref={fileInputRef} onChange={handleFileChange} className="hidden" id="file-upload" />
        <div className="flex gap-4">
            <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Upload className="mr-2 h-4 w-4" /> Select Image
            </Button>
            {!isCameraOpen ? (
                <Button onClick={startCamera}>
                    <Camera className="mr-2 h-4 w-4" /> Use Camera
                </Button>
            ) : (
                <Button onClick={stopCamera} variant="destructive">
                    <VideoOff className="mr-2 h-4 w-4" /> Close Camera
                </Button>
            )}
        </div>
        {isCameraOpen && (
             <Button onClick={handleCapture} disabled={!isCameraOpen}>
                <Camera className="mr-2 h-4 w-4" /> Capture
            </Button>
        )}
      </CardContent>
      <CardFooter>
        <Button onClick={handleAnalyze} disabled={isLoading || !preview} className="w-full">
          {isLoading ? 'Analyzing...' : <><Sparkles className="mr-2 h-4 w-4" /> Analyze {activeTab === 'crop' ? 'Crop' : 'Sand'}</>}
        </Button>
      </CardFooter>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle>2. Analysis Results</CardTitle>
        <CardDescription>AI-driven insights will appear here.</CardDescription>
      </CardHeader>
      <CardContent className="min-h-[400px] max-h-[500px] overflow-y-auto">
        {isLoading && (
          <div className="space-y-4 pt-4">
            <Skeleton className="h-4 w-[100px]" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-[150px]" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-4 w-[120px]" />
            <Skeleton className="h-16 w-full" />
          </div>
        )}
        {!isLoading && (cropAnalysisResult || sandAnalysisResult) && <AnalysisResultContent />}
        {!isLoading && !cropAnalysisResult && !sandAnalysisResult && (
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
        {isHistoryLoading ? (
            <p>Loading scan history...</p>
        ) : !user ? (
          <div className="text-center text-muted-foreground py-12">
            <p>Please sign in to view your scan history.</p>
          </div>
        ) : scanHistory && scanHistory.length > 0 ? (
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
        <h1 className="text-3xl font-bold text-gray-800 dark:text-white">Agri-Scanner</h1>
        <Button variant="outline" onClick={() => setView(view === 'scan' ? 'history' : 'scan')}>
          {view === 'scan' ? <><List className="mr-2 h-4 w-4"/> View Scan History</> : <><Sparkles className="mr-2 h-4 w-4"/> New Scan</>}
        </Button>
      </div>
      {view === 'scan' ? <ScanView /> : <HistoryView />}
    </div>
  );
}

    