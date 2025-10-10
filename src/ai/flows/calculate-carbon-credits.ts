'use server';
/**
 * @fileOverview An AI flow to calculate carbon credits and provide reduction advice.
 *
 * This flow takes detailed farming activity information, calculates the carbon impact,
 * and generates personalized advice for improvement.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

// Input schema for the carbon credit calculation flow
const CalculateCarbonCreditsInputSchema = z.object({
  activityName: z.string().describe('The name of the farming activity performed, e.g., "Organic Farming".'),
  area: z.number().positive().describe('The area (in acres or hectares) over which the activity was performed.'),
  practiceFactor: z.number().positive().describe('A pre-defined factor for the selected practice.'),
  pesticideUsed: z.string().optional().describe('The name of the pesticide used, if any.'),
  pesticideAmount: z.number().optional().describe('The amount of pesticide used, if applicable.'),
  notes: z.string().optional().describe('Any additional notes from the farmer about the activity.'),
});
export type CalculateCarbonCreditsInput = z.infer<typeof CalculateCarbonCreditsInputSchema>;

// Output schema for the carbon credit calculation flow
const CalculateCarbonCreditsOutputSchema = z.object({
  estimatedCO2SavedKg: z.number().describe('The estimated kilograms of CO2 saved.'),
  rewardPoints: z.number().describe('The carbon credit points awarded for the activity.'),
  reductionAdvice: z.string().describe('Personalized advice on how to further reduce carbon emissions for this activity.'),
});
export type CalculateCarbonCreditsOutput = z.infer<typeof CalculateCarbonCreditsOutputSchema>;

/**
 * Calculates carbon credits and generates advice based on a farming activity.
 * @param input - The details of the farming activity.
 * @returns A promise that resolves to calculated savings, points, and advice.
 */
export async function calculateCarbonCredits(
  input: CalculateCarbonCreditsInput
): Promise<CalculateCarbonCreditsOutput> {
  return calculateCarbonCreditsFlow(input);
}

// Define the prompt for the AI model
const carbonAdvisorPrompt = ai.definePrompt({
    name: 'carbonAdvisorPrompt',
    input: { schema: CalculateCarbonCreditsInputSchema },
    output: { schema: CalculateCarbonCreditsOutputSchema },
    prompt: `You are an expert agricultural carbon credit analyst.
A farmer has logged a climate-smart activity. Your task is to calculate the CO2 savings, award points, and provide specific, actionable advice for improvement.

Activity Details:
- Activity: {{{activityName}}}
- Area: {{{area}}} units
- Practice Base Factor: {{{practiceFactor}}}
- Pesticide Used: {{{pesticideUsed}}}
- Pesticide Amount: {{{pesticideAmount}}}
- Farmer's Notes: {{{notes}}}

Calculation Rules:
1.  Base CO2 Saved = 10 * area * practiceFactor.
2.  If a pesticide was used, apply a 15% penalty to the CO2 savings.
3.  Reward Points = 1 point per 1 kg of CO2 saved (rounded to the nearest whole number).

Advice Generation:
- Based on all the input, provide a short (1-2 sentences) paragraph of personalized advice.
- If pesticide was used, suggest alternatives or methods for reduced usage.
- If no pesticide was used, commend the farmer and suggest another complementary practice.
- The advice should be encouraging and practical.

Respond with the final JSON object.`,
});


// The Genkit flow definition
const calculateCarbonCreditsFlow = ai.defineFlow(
  {
    name: 'calculateCarbonCreditsFlow',
    inputSchema: CalculateCarbonCreditsInputSchema,
    outputSchema: CalculateCarbonCreditsOutputSchema,
  },
  async (input) => {
    // Use the AI to generate the full response, including calculation and advice.
    const { output } = await carbonAdvisorPrompt(input);
    return output!;
  }
);
