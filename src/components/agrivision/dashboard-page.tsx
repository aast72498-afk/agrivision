"use client"

import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { Droplets, Thermometer, Tractor, Wheat, Info } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useDoc } from "@/firebase/firestore/use-doc";
import { useCollection } from "@/firebase/firestore/use-collection";
import { doc, collection } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import type { UserProfile, Crop } from '@/types';
import { Skeleton } from "../ui/skeleton";

// Mock data generation functions
const generateYieldData = (farmSize: number) => {
  const baseYield = farmSize * 30;
  return [
    { name: 'Jan', yield: baseYield * (Math.random() * 0.2 + 0.8) },
    { name: 'Feb', yield: baseYield * (Math.random() * 0.2 + 0.7) },
    { name: 'Mar', yield: baseYield * (Math.random() * 0.2 + 1.0) },
    { name: 'Apr', yield: baseYield * (Math.random() * 0.2 + 0.9) },
    { name: 'May', yield: baseYield * (Math.random() * 0.2 + 1.1) },
    { name: 'Jun', yield: baseYield * (Math.random() * 0.2 + 1.05) },
  ].map(d => ({...d, yield: Math.round(d.yield)}));
};

const COLORS = ['#388E3C', '#AEEA00', '#FBC02D', '#FF7043', '#0288D1', '#673AB7'];

export function DashboardPage() {
  const { user, loading: isAuthLoading } = useAuth();
  const firestore = useFirestore();

  const userProfileRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return doc(firestore, 'users', user.uid);
  }, [user, firestore]);

  const cropsRef = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return collection(firestore, 'users', user.uid, 'crops');
  }, [user, firestore]);

  const { data: userProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);
  const { data: activeCrops, isLoading: areCropsLoading } = useCollection<Crop>(cropsRef);

  const isLoading = isAuthLoading || isProfileLoading || areCropsLoading;

  const cropDistributionData = useMemo(() => {
    if (!activeCrops || activeCrops.length === 0) {
      return [
        { name: 'Wheat', value: 40 },
        { name: 'Corn', value: 30 },
        { name: 'Soybean', value: 20 },
        { name: 'Other', value: 10 },
      ];
    }

    const distributionMap = new Map<string, number>();
    activeCrops.forEach(crop => {
      const currentArea = distributionMap.get(crop.name) || 0;
      distributionMap.set(crop.name, currentArea + crop.areaPlanted);
    });

    return Array.from(distributionMap.entries()).map(([name, value]) => ({
      name,
      value,
    }));
  }, [activeCrops]);
  
  const activeCropsData = useMemo(() => {
    if (activeCrops && activeCrops.length > 0) {
      return activeCrops;
    }
    // Return mock data if firestore is empty
    return [
      { id: '1', name: 'Wheat', areaPlanted: 50, plantingDate: new Date('2023-11-15').toISOString(), status: 'Growing' },
      { id: '2', name: 'Corn', areaPlanted: 75, plantingDate: new Date('2024-05-20').toISOString(), status: 'Planted' },
      { id: '3', name: 'Soybean', areaPlanted: 40, plantingDate: new Date('2024-06-01').toISOString(), status: 'Planted' },
    ]
  }, [activeCrops]);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (!userProfile?.farmName) {
    return (
        <div className="container mx-auto px-4 py-8 text-center">
            <Card className="max-w-lg mx-auto">
                <CardHeader>
                    <CardTitle>Welcome to Your Dashboard!</CardTitle>
                    <CardDescription>
                        Please complete your profile to see personalized insights for your farm.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <Info className="h-12 w-12 text-primary mx-auto mb-4" />
                    <p className="text-muted-foreground mb-6">
                        Your farm information helps us generate accurate yield predictions, crop distribution analysis, and more.
                    </p>
                </CardContent>
            </Card>
        </div>
    );
  }

  const statCards = [
    { title: "Soil Moisture", value: "45%", icon: Droplets, color: "text-blue-500" },
    { title: "Avg. Temperature", value: "24.5°C", icon: Thermometer, color: "text-orange-500" },
    { title: "Avg. Humidity", value: "68%", icon: Droplets, color: "text-green-500" },
    { title: "Farm Size", value: `${userProfile.farmSize || 0} Acres`, icon: Tractor, color: "text-yellow-600" },
  ];

  const yieldData = generateYieldData(userProfile.farmSize || 100);

  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <h1 className="text-3xl font-bold text-gray-800 dark:text-white">Dashboard for {userProfile.farmName}</h1>
      
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <Card key={card.title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{card.title}</CardTitle>
              <card.icon className={`h-5 w-5 ${card.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{card.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Yield Prediction (Tons)</CardTitle>
          </CardHeader>
          <CardContent className="h-[300px] w-full">
            <ResponsiveContainer>
              <AreaChart data={yieldData}>
                <defs>
                  <linearGradient id="colorYield" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.8}/>
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <XAxis dataKey="name" stroke="hsl(var(--foreground))" opacity={0.8} fontSize={12} />
                <YAxis stroke="hsl(var(--foreground))" opacity={0.8} fontSize={12} />
                <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}/>
                <Area type="monotone" dataKey="yield" stroke="hsl(var(--primary))" fillOpacity={1} fill="url(#colorYield)" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Crop Distribution</CardTitle>
            <CardDescription>Based on area planted</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px] w-full">
             {cropDistributionData.length > 0 ? (
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={cropDistributionData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label>
                      {cropDistributionData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Legend />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))' }}/>
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground text-center">
                    <p>No crop data to display.<br/>Add crops in "My Crops" to see distribution.</p>
                </div>
              )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Active Crops</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Crop Name</TableHead>
                <TableHead>Area Planted ({userProfile.unitSystem === 'metric' ? 'Hectares' : 'Acres'})</TableHead>
                <TableHead>Planting Date</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeCropsData.map((crop) => (
                <TableRow key={crop.id}>
                  <TableCell className="font-medium flex items-center gap-2"><Wheat className="w-4 h-4 text-primary" /> {crop.name}</TableCell>
                  <TableCell>{crop.areaPlanted}</TableCell>
                  <TableCell>{new Date(crop.plantingDate).toLocaleDateString()}</TableCell>
                  <TableCell>{crop.status}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}


function DashboardSkeleton() {
    return (
        <div className="container mx-auto px-4 py-8 space-y-8">
            <Skeleton className="h-8 w-64" />
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                <Card><CardHeader><Skeleton className="h-5 w-24" /></CardHeader><CardContent><Skeleton className="h-8 w-20" /></CardContent></Card>
                <Card><CardHeader><Skeleton className="h-5 w-24" /></CardHeader><CardContent><Skeleton className="h-8 w-20" /></CardContent></Card>
                <Card><CardHeader><Skeleton className="h-5 w-24" /></CardHeader><CardContent><Skeleton className="h-8 w-20" /></CardContent></Card>
                <Card><CardHeader><Skeleton className="h-5 w-24" /></CardHeader><CardContent><Skeleton className="h-8 w-20" /></CardContent></Card>
            </div>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-5">
                <Card className="lg:col-span-3">
                    <CardHeader><Skeleton className="h-6 w-48" /></CardHeader>
                    <CardContent className="h-[300px] w-full"><Skeleton className="h-full w-full" /></CardContent>
                </Card>
                <Card className="lg:col-span-2">
                    <CardHeader><Skeleton className="h-6 w-40" /></CardHeader>
                    <CardContent className="h-[300px] w-full"><Skeleton className="h-full w-full" /></CardContent>
                </Card>
            </div>
            <Card>
                <CardHeader><Skeleton className="h-6 w-32" /></CardHeader>
                <CardContent className="space-y-2">
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                    <Skeleton className="h-10 w-full" />
                </CardContent>
            </Card>
        </div>
    );
}

    