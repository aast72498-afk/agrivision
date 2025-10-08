"use client"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { Droplets, Thermometer, Tractor, Wheat } from "lucide-react";

const statCards = [
  { title: "Irrigation Saved", value: "1.2M L", icon: Droplets, color: "text-blue-500" },
  { title: "Avg. Temperature", value: "24.5°C", icon: Thermometer, color: "text-orange-500" },
  { title: "Avg. Humidity", value: "68%", icon: Droplets, color: "text-green-500" },
  { title: "Farm Size", value: "120 Acres", icon: Tractor, color: "text-yellow-600" },
];

const yieldData = [
  { name: 'Jan', yield: 4000 },
  { name: 'Feb', yield: 3000 },
  { name: 'Mar', yield: 5000 },
  { name: 'Apr', yield: 4500 },
  { name: 'May', yield: 6000 },
  { name: 'Jun', yield: 5500 },
];

const cropDistributionData = [
  { name: 'Corn', value: 400 },
  { name: 'Wheat', value: 300 },
  { name: 'Soybeans', value: 300 },
  { name: 'Potatoes', value: 200 },
];
const COLORS = ['#388E3C', '#AEEA00', '#FBC02D', '#FF7043'];

const activeCrops = [
    { name: 'Corn', type: 'Grain', health: 92, status: 'Healthy' },
    { name: 'Wheat', type: 'Grain', health: 85, status: 'Healthy' },
    { name: 'Soybeans', type: 'Legume', health: 95, status: 'Flowering' },
    { name: 'Potatoes', type: 'Tuber', health: 78, status: 'Needs Attention' },
];

export function DashboardPage() {
  return (
    <div className="container mx-auto px-4 py-8 space-y-8">
      <h1 className="text-3xl font-bold text-gray-800 dark:text-white">Dashboard</h1>
      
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
          </CardHeader>
          <CardContent className="h-[300px] w-full">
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
                <TableHead>Type</TableHead>
                <TableHead>Health Score</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {activeCrops.map((crop) => (
                <TableRow key={crop.name}>
                  <TableCell className="font-medium flex items-center gap-2"><Wheat className="w-4 h-4 text-primary" /> {crop.name}</TableCell>
                  <TableCell>{crop.type}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Progress value={crop.health} className="w-[100px]" />
                      <span>{crop.health}%</span>
                    </div>
                  </TableCell>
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
