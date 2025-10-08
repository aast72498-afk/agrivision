'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Newspaper, Sun, Cloud, CloudRain, Wind, Droplets, AlertTriangle, BookOpen } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { fetchAgriNewsAndWeather } from '@/ai/flows/fetch-agri-news-and-weather';
import type { AgriNewsAndWeatherOutput, NewsArticle, WeatherData } from '@/types';

const indianStates = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", 
  "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", 
  "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", 
  "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", 
  "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
];

const WeatherIcon = ({ condition }: { condition: string }) => {
    if (condition.toLowerCase().includes('rain')) return <CloudRain className="w-8 h-8 text-blue-500" />;
    if (condition.toLowerCase().includes('cloud')) return <Cloud className="w-8 h-8 text-gray-400" />;
    return <Sun className="w-8 h-8 text-yellow-500" />;
};


export function WeatherNewsPage() {
    const [selectedState, setSelectedState] = useState<string>('Maharashtra');
    const [data, setData] = useState<AgriNewsAndWeatherOutput | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const loadData = async (state: string) => {
        setIsLoading(true);
        setData(null);
        try {
            const result = await fetchAgriNewsAndWeather({ location: state });
            setData(result);
        } catch (error) {
            console.error("Failed to fetch news and weather:", error);
            // In a real app, you'd show a toast notification here
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        loadData(selectedState);
    }, [selectedState]);

    const climateNews = data?.news.filter(article => article.category === 'Climate News') ?? [];
    const diseaseAlerts = data?.news.filter(article => article.category === 'Crop Disease Alerts') ?? [];

    return (
        <div className="container mx-auto px-4 py-8 space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <h1 className="text-3xl font-bold text-gray-800 dark:text-white flex items-center gap-3">
                    <Newspaper className="w-8 h-8 text-primary" />
                    Weather & News
                </h1>
                <div className="flex items-center gap-2">
                    <label htmlFor="state-select" className="text-sm font-medium">Select State:</label>
                    <Select value={selectedState} onValueChange={setSelectedState}>
                        <SelectTrigger id="state-select" className="w-[200px]">
                            <SelectValue placeholder="Select a state" />
                        </SelectTrigger>
                        <SelectContent>
                            {indianStates.map(state => (
                                <SelectItem key={state} value={state}>{state}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Weather Section */}
                <div className="lg:col-span-1">
                    <Card>
                        <CardHeader>
                            <CardTitle>Current Weather</CardTitle>
                            <CardDescription>Weather in {selectedState}</CardDescription>
                        </CardHeader>
                        <CardContent>
                            {isLoading ? <WeatherSkeleton /> : data && <WeatherDisplay weather={data.weather} />}
                        </CardContent>
                    </Card>
                </div>

                {/* News Section */}
                <div className="lg:col-span-2 space-y-8">
                    {isLoading ? <NewsSkeleton /> : (
                        <>
                            <NewsSection title="Climate News" icon={BookOpen} articles={climateNews} />
                            <NewsSection title="Crop Disease Alerts" icon={AlertTriangle} articles={diseaseAlerts} />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

const WeatherDisplay = ({ weather }: { weather: WeatherData }) => (
    <div className="space-y-4">
        <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
                <WeatherIcon condition={weather.condition} />
                <div>
                    <p className="text-4xl font-bold">{weather.temperature}</p>
                    <p className="text-muted-foreground">{weather.condition}</p>
                </div>
            </div>
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="flex items-center gap-2">
                <Droplets className="w-4 h-4 text-muted-foreground" />
                <span>Humidity: {weather.humidity}</span>
            </div>
            <div className="flex items-center gap-2">
                <Wind className="w-4 h-4 text-muted-foreground" />
                <span>Wind: {weather.wind}</span>
            </div>
        </div>
    </div>
);

const NewsSection = ({ title, icon: Icon, articles }: { title: string, icon: React.ElementType, articles: NewsArticle[] }) => (
    <div>
        <h2 className="text-2xl font-semibold flex items-center gap-3 mb-4">
            <Icon className="w-6 h-6 text-primary" /> {title}
        </h2>
        <div className="space-y-4">
            {articles.length > 0 ? articles.map(article => (
                <Card key={article.id} className="hover:shadow-md transition-shadow">
                    <CardHeader>
                        <CardTitle className="text-lg">{article.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <p className="text-sm text-muted-foreground">{article.summary}</p>
                    </CardContent>
                    <CardFooter className="text-xs text-muted-foreground flex justify-between">
                        <span>Source: {article.source}</span>
                        <span>{format(parseISO(article.publishedDate), 'MMM d, yyyy')}</span>
                    </CardFooter>
                </Card>
            )) : <p className="text-muted-foreground">No news available for this category.</p>}
        </div>
    </div>
);

const WeatherSkeleton = () => (
    <div className="space-y-4">
        <div className="flex items-center gap-4">
            <Skeleton className="w-12 h-12 rounded-full" />
            <div className="space-y-2">
                <Skeleton className="h-8 w-24" />
                <Skeleton className="h-4 w-32" />
            </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-6 w-full" />
        </div>
    </div>
);

const NewsSkeleton = () => (
    <div className="space-y-8">
        <div>
            <Skeleton className="h-8 w-48 mb-4" />
            <div className="space-y-4">
                {[...Array(2)].map((_, i) => (
                    <Card key={i}>
                        <CardHeader><Skeleton className="h-6 w-3/4" /></CardHeader>
                        <CardContent><Skeleton className="h-10 w-full" /></CardContent>
                        <CardFooter><Skeleton className="h-4 w-1/2" /></CardFooter>
                    </Card>
                ))}
            </div>
        </div>
        <div>
            <Skeleton className="h-8 w-56 mb-4" />
            <div className="space-y-4">
                <Card>
                    <CardHeader><Skeleton className="h-6 w-3/4" /></CardHeader>
                    <CardContent><Skeleton className="h-10 w-full" /></CardContent>
                    <CardFooter><Skeleton className="h-4 w-1/2" /></CardFooter>
                </Card>
            </div>
        </div>
    </div>
);
