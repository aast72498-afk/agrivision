
'use client';

import { useState, useEffect, useMemo } from 'react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardFooter,
} from '@/components/ui/card';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import {
  Droplets,
  Thermometer,
  Eye,
  Leaf,
  ArrowDown,
  ArrowUp,
  RefreshCw,
  Download,
  Plus,
  Scan,
  Wheat,
  FlaskConical,
  Award,
  CheckCircle,
  Sparkles,
  TestTube,
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import { useDoc, useCollection, useMemoFirebase } from '@/firebase';
import { doc, collection, serverTimestamp, query, where, addDoc } from 'firebase/firestore';
import type { UserProfile, Crop, PesticideInsight, ViewType, CarbonPractice, CalculateCarbonCreditsOutput, ActivityLog, PesticideLog } from '@/types';
import { Skeleton } from '../ui/skeleton';
import { Button } from '../ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import Image from 'next/image';
import { format } from 'date-fns';
import { getPesticideInsights } from '@/ai/flows/get-pesticide-insights';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../ui/dialog';
import { useForm, Controller, FormProvider, useFormContext } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { useToast } from '@/hooks/use-toast';
import practicesData from '@/lib/carbon-practices.json';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
import { Textarea } from '../ui/textarea';
import { Upload } from 'lucide-react';
import { calculateCarbonCredits } from '@/ai/flows/calculate-carbon-credits';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"


// Define the props for DashboardPage to accept setActiveView
interface DashboardPageProps {
  setActiveView: (view: ViewType) => void;
}

const stats = [
    {
      title: 'Soil Moisture',
      value: '32%',
      change: '-2%',
      changeType: 'decrease' as const,
      icon: RefreshCw,
    },
    {
      title: 'Temperature',
      value: '28°C',
      change: '+1°C',
      changeType: 'increase' as const,
      icon: Thermometer,
    },
    {
      title: 'Humidity',
      value: '65%',
      change: '+5%',
      changeType: 'increase' as const,
      icon: Eye,
    },
    {
      title: 'Predicted Yield',
      value: '2.4t',
      change: '+8%',
      changeType: 'increase' as const,
      icon: Leaf,
    },
  ];

const yieldPrediction = [
    { name: 'Jan', yield: 1.9 },
    { name: 'Feb', yield: 2.0 },
    { name: 'Mar', yield: 2.2 },
    { name: 'Apr', yield: 2.3 },
  ];

const DISTRIBUTION_COLORS = [
  '#2E7D32', // Dark Green
  '#4CAF50', // Green
  '#8BC34A', // Light Green
  '#CDDC39', // Lime
  '#FFEB3B', // Yellow
  '#FFC107', // Amber
  '#FF9800', // Orange
  '#795548', // Brown
];

export function DashboardPage({ setActiveView }: DashboardPageProps) {
  const { user, loading: isAuthLoading } = useAuth();
  const firestore = useFirestore();
  const [pesticideData, setPesticideData] = useState<{ insights: PesticideInsight[]; overallAdvice: string } | null>(null);
  const [isPesticideDataLoading, setIsPesticideDataLoading] = useState(false);
  const [isLogActivityOpen, setIsLogActivityOpen] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<CalculateCarbonCreditsOutput | null>(null);
  const [isResultOpen, setIsResultOpen] = useState(false);
  const { toast } = useToast();

  const userProfileQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return doc(firestore, 'users', user.uid);
  }, [user, firestore]);
  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileQuery);

  const cropsRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return collection(firestore, `users/${user.uid}/crops`);
  }, [user, firestore]);
  const { data: crops, isLoading: areCropsLoading } = useCollection<Crop>(cropsRef);

  const pesticideLogsRef = useMemoFirebase(() => {
      if (!user || !firestore) return null;
      return collection(firestore, `users/${user.uid}/pesticideLogs`);
  }, [user, firestore]);
  const { data: pesticideLogs, isLoading: arePesticideLogsLoading } = useCollection<PesticideLog>(pesticideLogsRef);

  useEffect(() => {
    if (pesticideLogs) {
        const fetchPesticideData = async () => {
            setIsPesticideDataLoading(true);
            try {
                // Aggregate data from pesticideLogs
                const insightsMap = new Map<string, { organic: number, chemical: number }>();
                pesticideLogs.forEach(log => {
                    const entry = insightsMap.get(log.cropName) ?? { organic: 0, chemical: 0 };
                    if (log.pesticideType === 'Organic') {
                        entry.organic += 1;
                    } else {
                        entry.chemical += 1;
                    }
                    insightsMap.set(log.cropName, entry);
                });

                const insights: PesticideInsight[] = Array.from(insightsMap.entries()).map(([cropName, counts]) => ({
                    cropName,
                    ...counts,
                }));
                
                // Get AI advice based on the aggregated data
                 const result = await getPesticideInsights({ cropNames: Array.from(insightsMap.keys()) });

                setPesticideData({ insights, overallAdvice: result.overallAdvice });
            } catch (error) {
                console.error("Failed to fetch pesticide insights:", error);
                setPesticideData(null);
            } finally {
                setIsPesticideDataLoading(false);
            }
        };

        if (pesticideLogs.length > 0) {
            fetchPesticideData();
        } else {
            setPesticideData(null);
        }
    }
  }, [pesticideLogs]);

  const cropDistributionData = useMemo(() => {
    if (!crops || crops.length === 0) return [];
    
    const areaByCrop = crops.reduce<Record<string, number>>((acc, crop) => {
        acc[crop.name] = (acc[crop.name] || 0) + crop.areaPlanted;
        return acc;
    }, {});

    return Object.entries(areaByCrop).map(([name, value]) => ({
        name,
        value,
    }));

  }, [crops]);

  const handleExportCSV = () => {
    if (!crops || crops.length === 0) {
      toast({
        variant: "destructive",
        title: "No Data to Export",
        description: "Please add crops to your portfolio first.",
      });
      return;
    }

    const headers = ["Crop Name", "Planting Date", "Area Planted (acres)", "Status", "Expected Yield (tons)"];
    const csvRows = [
      headers.join(','),
      ...crops.map(crop => [
        `"${crop.name}"`,
        `"${format(new Date(crop.plantingDate), 'yyyy-MM-dd')}"`,
        crop.areaPlanted,
        `"${crop.status}"`,
        crop.expectedYield ?? 'N/A'
      ].join(','))
    ];

    const csvString = csvRows.join('\n');
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `agrivision_crops_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast({ title: "Export Successful", description: "Your crop data has been downloaded." });
  };


  const isLoading = isAuthLoading || isProfileLoading || areCropsLoading || arePesticideLogsLoading;
  
  if (isLoading) {
    return <DashboardSkeleton />;
  }

  const hasCrops = crops && crops.length > 0;
  const hasPesticideData = pesticideData && pesticideData.insights.length > 0;

  return (
    <div className="bg-muted/30 min-h-screen">
      <div className="container mx-auto px-4 py-8 space-y-8">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <div>
                <h1 className="text-3xl font-bold">Dashboard</h1>
                <p className="text-muted-foreground">
                Welcome, {userProfile?.fullName || 'Farmer'}. Monitor your crops, environment, and farming analytics.
                </p>
            </div>
            <div className='flex items-center gap-2'>
                <Select defaultValue='all-crops'>
                    <SelectTrigger className="w-[180px] bg-card">
                        <SelectValue placeholder="Select crops" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="all-crops">All Crops</SelectItem>
                        {crops?.map(crop => (
                            <SelectItem key={crop.id} value={crop.name.toLowerCase()}>{crop.name}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                <Select defaultValue='30-days'>
                    <SelectTrigger className="w-[180px] bg-card">
                        <SelectValue placeholder="Select time range" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="7-days">Last 7 Days</SelectItem>
                        <SelectItem value="30-days">Last 30 Days</SelectItem>
                        <SelectItem value="90-days">Last 90 Days</SelectItem>
                    </SelectContent>
                </Select>
                <Button onClick={() => setActiveView('crops')}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add Crop
                </Button>
            </div>
        </header>

        {/* Stat Cards */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat, index) => (
            <Card key={index}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">
                  {stat.title}
                </CardTitle>
                <stat.icon className="h-5 w-5 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{stat.value}</div>
                <p
                  className={`text-xs flex items-center ${
                    stat.changeType === 'increase'
                      ? 'text-green-600'
                      : 'text-red-600'
                  }`}
                >
                  {stat.changeType === 'increase' ? (
                    <ArrowUp className="h-3 w-3 mr-1" />
                  ) : (
                    <ArrowDown className="h-3 w-3 mr-1" />
                  )}
                  {stat.change} vs last week
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Yield Prediction */}
          <Card>
            <CardHeader>
              <CardTitle>Yield Prediction</CardTitle>
              <CardDescription>Predicted vs actual yield over time</CardDescription>
            </CardHeader>
            <CardContent className="h-[300px] w-full pr-6">
              {hasCrops ? (
                <ResponsiveContainer>
                  <AreaChart data={yieldPrediction}>
                    <defs>
                      <linearGradient id="colorYield" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="name" stroke="hsl(var(--foreground))" opacity={0.8} fontSize={12} axisLine={false} tickLine={false} />
                    <YAxis stroke="hsl(var(--foreground))" opacity={0.8} fontSize={12} axisLine={false} tickLine={false} unit="t" />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}/>
                    <Area type="monotone" dataKey="yield" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#colorYield)" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-muted-foreground">
                  Add a crop to see yield predictions.
                </div>
              )}
            </CardContent>
          </Card>
          
          {/* Crop Distribution */}
          <Card>
              <CardHeader>
                  <CardTitle>Crop Distribution</CardTitle>
                  <CardDescription>Percentage by area</CardDescription>
              </CardHeader>
              <CardContent className="h-[300px] w-full flex items-center justify-center">
                  {areCropsLoading ? (
                    <Skeleton className="h-[200px] w-[200px] rounded-full" />
                  ) : hasCrops ? (
                    <ResponsiveContainer>
                        <PieChart>
                            <Pie
                                data={cropDistributionData}
                                dataKey="value"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={80}
                                paddingAngle={5}
                                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                            >
                                {cropDistributionData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={DISTRIBUTION_COLORS[index % DISTRIBUTION_COLORS.length]} />
                                ))}
                            </Pie>
                            <Tooltip
                              formatter={(value, name) => [`${value} acres`, name]}
                              content={({ active, payload }) => {
                                if (active && payload && payload.length) {
                                  return (
                                    <div className="bg-card border border-border p-2 rounded-md shadow-lg">
                                      <p className="label">{`${payload[0].name} : ${payload[0].value} acres`}</p>
                                    </div>
                                  );
                                }
                                return null;
                              }}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <p className="text-muted-foreground text-center">Add a crop to see its distribution.</p>
                  )}
              </CardContent>
          </Card>

        </div>

        <div className="grid gap-6">
            {/* Active Crops */}
            <Card>
              <CardHeader className="flex flex-row justify-between items-center">
                <div>
                    <CardTitle>Active Crops</CardTitle>
                    <CardDescription>Monitor crop health and growth stages</CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={handleExportCSV}>
                    <Download className="h-4 w-4 mr-2" />
                    Export
                </Button>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {areCropsLoading ? (
                    [...Array(3)].map((_, i) => <Skeleton key={i} className="h-16 w-full" />)
                  ) : hasCrops ? (
                    crops.map((crop) => (
                      <div key={crop.id} className="flex items-center gap-4 p-3 rounded-lg hover:bg-muted/50">
                          <div className="w-10 h-10 flex items-center justify-center bg-muted rounded-full">
                            <Wheat className="h-6 w-6 text-muted-foreground" />
                          </div>
                          <div className="flex-1">
                              <p className="font-semibold">{crop.name}</p>
                              <p className="text-sm text-muted-foreground">{crop.status} - {crop.areaPlanted} acres</p>
                          </div>
                          <div className="text-right">
                            <div className="font-semibold text-sm">
                                Planted on
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">{format(new Date(crop.plantingDate), 'PP')}</p>
                          </div>
                      </div>
                    ))
                  ) : (
                     <div className="text-center text-muted-foreground py-12">
                        <p>No crops added yet.</p>
                        <Button variant="link" onClick={() => setActiveView('crops')}>Add your first crop</Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
        </div>

        {/* Pesticide Applications */}
        <Card>
            <CardHeader>
            <CardTitle>Pesticide Applications & Insights</CardTitle>
            <CardDescription>Breakdown by crop and type this month, with AI-powered advice.</CardDescription>
            </CardHeader>
            <CardContent className="h-[350px] w-full">
            {isPesticideDataLoading ? (
                <div className="flex h-full items-center justify-center text-muted-foreground">
                    <p>Loading AI-powered insights...</p>
                </div>
            ) : hasPesticideData ? (
                <ResponsiveContainer>
                <BarChart data={pesticideData.insights} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                    <XAxis dataKey="cropName" stroke="hsl(var(--foreground))" opacity={0.8} fontSize={12} axisLine={false} tickLine={false} />
                    <YAxis stroke="hsl(var(--foreground))" opacity={0.8} fontSize={12} axisLine={false} tickLine={false}/>
                    <Tooltip cursor={{fill: 'hsl(var(--muted))'}} contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}/>
                    <Legend />
                    <Bar dataKey="organic" stackId="a" fill="hsl(var(--chart-1))" name="Organic" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="chemical" stackId="a" fill="hsl(var(--chart-2))" name="Chemical" radius={[4, 4, 0, 0]} />
                </BarChart>
                </ResponsiveContainer>
            ) : (
                <div className="flex h-full items-center justify-center text-muted-foreground">
                <p>No pesticide data available. Log an application to see insights.</p>
                </div>
            )}
            </CardContent>
            {pesticideData && (
                <CardFooter className="text-sm text-muted-foreground border-t pt-4">
                  <p><span className="font-semibold text-foreground">AI-Powered Advice:</span> {pesticideData.overallAdvice}</p>
                </CardFooter>
              )}
        </Card>
        
        {/* Quick Actions */}
        <Card>
            <CardHeader>
                <CardTitle>Quick Actions</CardTitle>
            </CardHeader>
            <CardContent className='grid md:grid-cols-3 gap-4'>
                <Button size="lg" onClick={() => setActiveView('scan')}>
                    <Scan className="mr-2"/>
                    Scan Crop
                </Button>
                <Button size="lg" variant="outline" onClick={() => setActiveView('pesticide')}>
                    <Plus className="mr-2"/>
                    Log Pesticide Use
                </Button>
                <Button size="lg" variant="outline" onClick={handleExportCSV}>
                    <Download className="mr-2"/>
                    Export CSV
                </Button>
            </CardContent>
        </Card>

      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
        <header className="flex justify-between items-center">
            <div>
                <Skeleton className="h-8 w-48 mb-2" />
                <Skeleton className="h-4 w-64" />
            </div>
            <div className='flex items-center gap-2'>
                <Skeleton className="h-10 w-[180px]" />
                <Skeleton className="h-10 w-[180px]" />
                <Skeleton className="h-10 w-28" />
            </div>
        </header>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {[...Array(4)].map((_, i) => (
            <Card key={i}>
                <CardHeader><Skeleton className="h-5 w-24" /></CardHeader>
                <CardContent><Skeleton className="h-8 w-20" /></CardContent>
            </Card>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><Skeleton className="h-6 w-48" /></CardHeader>
          <CardContent className="h-[300px] w-full">
            <Skeleton className="h-full w-full" />
          </CardContent>
        </Card>
        <Card>
            <CardHeader><Skeleton className="h-6 w-40" /></CardHeader>
            <CardContent className="h-[300px] w-full">
                <Skeleton className="h-full w-full" />
            </CardContent>
        </Card>
      </div>
      <div className="grid gap-6">
        <Card>
            <CardHeader><Skeleton className="h-6 w-32" /></CardHeader>
            <CardContent className="space-y-4">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
            </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><Skeleton className="h-6 w-32" /></CardHeader>
        <CardContent className='grid md:grid-cols-3 gap-4'>
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}
