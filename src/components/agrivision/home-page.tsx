"use client";

import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Users, BarChart2, ShieldCheck, Leaf, Cpu, Droplets, Sun } from 'lucide-react';
import { PlaceHolderImages } from '@/lib/placeholder-images';
import type { ViewType } from '@/types';

interface HomePageProps {
  setActiveView: (view: ViewType) => void;
}

const heroImage = PlaceHolderImages.find(p => p.id === "homeHero");

const metrics = [
  { value: "10K+", label: "Farmers Empowered", icon: Users },
  { value: "98%", label: "Productivity Increase", icon: BarChart2 },
  { value: "5M+", label: "Acres Scanned", icon: ShieldCheck },
];

const objectives = [
  { icon: Leaf, title: "Enhance Crop Health", description: "Utilize AI to detect diseases and nutrient deficiencies early." },
  { icon: Cpu, title: "Optimize Yields", description: "Provide data-driven insights for better resource management." },
  { icon: ShieldCheck, title: "Promote Sustainability", description: "Help farmers reduce waste and environmental impact." },
];

const solutions = [
    { icon: Cpu, title: "AI-Powered Diagnostics", description: "Instant crop analysis from a single image." },
    { icon: Droplets, title: "Smart Irrigation", description: "Optimize water usage based on real-time data." },
    { icon: Sun, title: "Yield Forecasting", description: "Predict future harvests with high accuracy." },
];

export function HomePage({ setActiveView }: HomePageProps) {
  return (
    <div className="w-full">
      {/* Hero Section */}
      <section className="relative h-[60vh] md:h-[70vh] flex items-center justify-center text-center text-white">
        {heroImage && (
             <Image
                src={heroImage.imageUrl}
                alt={heroImage.description}
                fill
                className="object-cover"
                priority
                data-ai-hint={heroImage.imageHint}
            />
        )}
        <div className="absolute inset-0 bg-black/50" />
        <div className="relative z-10 p-4">
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight">
            Smarter Farming, Greener Future
          </h1>
          <p className="mt-4 max-w-2xl mx-auto text-lg md:text-xl text-neutral-200">
            AgriVision provides cutting-edge AI tools to help you maximize yield, improve crop health, and build a sustainable farm.
          </p>
          <div className="mt-8 flex justify-center gap-4">
            <Button size="lg" onClick={() => setActiveView('dashboard')}>
              Go to Dashboard
            </Button>
            <Button size="lg" variant="secondary" onClick={() => setActiveView('scan')}>
              Scan a Crop
            </Button>
          </div>
        </div>
      </section>

      {/* Metrics Section */}
      <section className="-mt-16 relative z-20 container mx-auto px-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {metrics.map((metric) => (
                <Card key={metric.label} className="shadow-lg">
                    <CardContent className="p-6 flex flex-col items-center text-center">
                        <metric.icon className="h-10 w-10 text-primary mb-3" />
                        <span className="text-3xl font-bold">{metric.value}</span>
                        <p className="text-muted-foreground mt-1">{metric.label}</p>
                    </CardContent>
                </Card>
            ))}
        </div>
      </section>

      {/* Core Objectives Section */}
      <section className="py-16 md:py-24 bg-background">
        <div className="container mx-auto px-4 text-center">
          <h2 className="text-3xl font-bold">Our Core Objectives</h2>
          <p className="mt-2 max-w-2xl mx-auto text-muted-foreground">We are committed to revolutionizing agriculture through technology.</p>
          <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-8 text-left">
            {objectives.map((obj) => (
                <div key={obj.title} className="flex gap-4 items-start">
                    <div className="flex-shrink-0">
                        <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                            <obj.icon className="w-6 h-6 text-primary" />
                        </div>
                    </div>
                    <div>
                        <h3 className="text-lg font-semibold">{obj.title}</h3>
                        <p className="mt-1 text-muted-foreground">{obj.description}</p>
                    </div>
                </div>
            ))}
          </div>
        </div>
      </section>

      {/* Integrated Solution Section */}
      <section className="py-16 md:py-24 bg-white dark:bg-card">
        <div className="container mx-auto px-4">
            <div className="grid md:grid-cols-2 gap-12 items-center">
                <div className="order-2 md:order-1">
                    <h2 className="text-3xl font-bold">An Integrated Solution</h2>
                    <p className="mt-4 text-muted-foreground">AgriVision combines multiple powerful tools into a single, easy-to-use platform, giving you a complete overview of your farming operations.</p>
                    <ul className="mt-8 space-y-6">
                        {solutions.map((sol) => (
                             <li key={sol.title} className="flex items-start">
                                <sol.icon className="h-6 w-6 text-primary mr-4 mt-1 flex-shrink-0" />
                                <div>
                                    <h4 className="font-semibold">{sol.title}</h4>
                                    <p className="text-muted-foreground text-sm">{sol.description}</p>
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
                <div className="order-1 md:order-2">
                  {PlaceHolderImages.find(p => p.id === "integratedSolution") && (
                    <Image
                        src={PlaceHolderImages.find(p => p.id === "integratedSolution")!.imageUrl}
                        alt={PlaceHolderImages.find(p => p.id === "integratedSolution")!.description}
                        width={600}
                        height={400}
                        className="rounded-lg shadow-xl"
                        data-ai-hint={PlaceHolderImages.find(p => p.id === "integratedSolution")!.imageHint}
                    />
                  )}
                </div>
            </div>
        </div>
      </section>
    </div>
  );
}
