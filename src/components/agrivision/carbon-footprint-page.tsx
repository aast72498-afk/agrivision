"use client";

import { Wrench } from 'lucide-react';

export function CarbonFootprintPage() {
  return (
    <div className="container mx-auto px-4 py-16 flex flex-col items-center justify-center text-center h-full">
      <Wrench className="h-16 w-16 text-primary mb-6" />
      <h1 className="text-3xl font-bold text-gray-800 dark:text-white">Carbon Footprint</h1>
      <p className="mt-4 max-w-md text-muted-foreground">
        This feature is currently under construction. Check back soon for exciting updates!
      </p>
    </div>
  );
}
