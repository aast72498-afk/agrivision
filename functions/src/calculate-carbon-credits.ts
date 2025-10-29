'use server';
/**
 * @fileOverview An AI flow to calculate carbon credits and provide reduction advice.
 * This is designed to be called by a Cloud Function, not the client.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

// Input schema for the carbon credit calculation flow
const ActivityDataSchema = z.object({
  activityType: z.string().describe('The name of the farming activity performed, e.g., "Organic Farming".'),
  area: z.number().positive().describe('The area (in acres or hectares) over which the activity was performed.'),
  pesticideUsed: z.string().optional().describe('The name of the pesticide used, if any.'),
  pesticideAmount: z.number().optional().describe('The amount of pesticide used, if applicable.'),
  notes: z.string().optional().describe("Any additional notes from the farmer about the activity."),
  photoUrls: z.array(z.string().url()).optional().describe("Public URLs to photos of the activity."),
});
export type ActivityData = z.infer<typeof ActivityDataSchema>;

// Output schema for the AI analysis
const AIAnalysisOutputSchema = z.object({
  estimatedCO2SavedKg: z.number().describe('The estimated kilograms of CO2 saved, based on the AI\'s analysis.'),
  reductionAdvice: z.string().describe('One concise, actionable suggestion (under 50 words) to help them improve their carbon footprint or farm sustainability.'),
  climateImpactAnalysis: z.string().describe('A brief analysis of the positive and negative climate impacts of the logged activity.'),
});
export type AIAnalysisOutput = z.infer<typeof AIAnalysisOutputSchema>;

/**
 * Analyzes a farming activity and returns AI-generated savings and advice.
 * @param input - The details of the farming activity.
 * @returns A promise that resolves to the AI's analysis.
 */
export async function calculateCarbonCredits(
  input: ActivityData
): Promise<AIAnalysisOutput> {
  return carbonAdvisorFlow(input);
}

// Define the prompt for the AI model
const carbonAdvisorPrompt = ai.definePrompt({
    name: 'carbonAdvisorPrompt',
    input: { schema: ActivityDataSchema },
    output: { schema: AIAnalysisOutputSchema },
    prompt: `You are an expert agricultural advisor specializing in sustainable farming and climate change prevention.
A farmer has just logged the following activity:
- Practice Type: {{{activityType}}}
- Area: {{{area}}} hectares
- Pesticide: {{{pesticideUsed}}}, {{{pesticideAmount}}} L
- Notes: {{{notes}}}

Based only on this entry, provide:
1.  **estimatedCO2SavedKg**: A numerical estimate of the carbon footprint saved (in kg CO₂e).
2.  **reductionAdvice**: One concise, actionable suggestion (under 50 words) to help them improve their carbon footprint or farm sustainability. Do not greet the user, just provide the suggestion.
3.  **climateImpactAnalysis**: A brief analysis of the positive and negative climate impacts of this activity.

Respond with the final JSON object.`,
});


// The Genkit flow definition
const carbonAdvisorFlow = ai.defineFlow(
  {
    name: 'carbonAdvisorFlow',
    inputSchema: ActivityDataSchema,
    outputSchema: AIAnalysisOutputSchema,
  },
  async (input) => {
    // Use the AI to generate the full response, including calculation and advice.
    const { output } = await carbonAdvisorPrompt(input);
    return output!;
  }
);

    