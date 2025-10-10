'use server';
/**
 * @fileOverview An AI flow to calculate carbon credits for a given farming activity.
 *
 * This flow is designed to be called from the client-side after a user logs a new activity.
 * It will eventually be enhanced to use a tool to fetch calculation factors from Firestore.
 * For now, it uses a simplified calculation.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

// Input schema for the carbon credit calculation flow
const CalculateCarbonCreditsInputSchema = z.object({
  activityName: z.string().describe('The name of the farming activity performed, e.g., "Organic Farming".'),
  area: z.number().positive().describe('The area (in acres or hectares) over which the activity was performed.'),
  // In the future, a tool would fetch the practice factor from Firestore.
  // For now, we simulate this by accepting it as input.
  practiceFactor: z.number().positive().describe('A simulated practice factor for calculation.'),
});
export type CalculateCarbonCreditsInput = z.infer<typeof CalculateCarbonCreditsInputSchema>;

// Output schema for the carbon credit calculation flow
const CalculateCarbonCreditsOutputSchema = z.object({
  estimatedCO2SavedKg: z.number().describe('The estimated kilograms of CO2 saved.'),
  rewardPoints: z.number().describe('The carbon credit points awarded for the activity.'),
});
export type CalculateCarbonCreditsOutput = z.infer<typeof CalculateCarbonCreditsOutputSchema>;

/**
 * Calculates carbon credits based on a farming activity.
 * This is the main function to be called from the client.
 * @param input - The details of the farming activity.
 * @returns A promise that resolves to the calculated CO2 savings and reward points.
 */
export async function calculateCarbonCredits(
  input: CalculateCarbonCreditsInput
): Promise<CalculateCarbonCreditsOutput> {
  return calculateCarbonCreditsFlow(input);
}

// The Genkit flow definition
const calculateCarbonCreditsFlow = ai.defineFlow(
  {
    name: 'calculateCarbonCreditsFlow',
    inputSchema: CalculateCarbonCreditsInputSchema,
    outputSchema: CalculateCarbonCreditsOutputSchema,
  },
  async (input) => {
    // Simplified formula: CO2_saved = base_factor * area * practice_factor
    // We'll use a hardcoded base_factor for this version.
    const BASE_FACTOR = 10; // Example: 10 kg CO2 saved per unit area for a baseline practice

    const estimatedCO2SavedKg = BASE_FACTOR * input.area * input.practiceFactor;
    
    // Simplified reward points calculation: 1 point per 1 kg of CO2 saved
    const rewardPoints = Math.round(estimatedCO2SavedKg);

    return {
      estimatedCO2SavedKg,
      rewardPoints,
    };
  }
);
