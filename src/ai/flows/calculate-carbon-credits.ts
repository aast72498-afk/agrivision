'use server';
/**
 * @fileOverview An AI agent that analyzes a farming activity and provides carbon credit calculations and advice.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const CalculateCarbonCreditsInputSchema = z.object({
  userId: z.string().describe("The ID of the user logging the activity."),
  activityType: z.string().describe("The type of farming practice, e.g., 'Zero Tillage'."),
  area: z.number().optional().describe("Area in acres/hectares where the activity was performed."),
  pesticideUsed: z.string().optional().describe("Type of pesticide used, if any."),
  pesticideAmount: z.number().optional().describe("Amount of pesticide used."),
  notes: z.string().optional().describe("Additional notes from the user."),
  activityPhotoUrl: z.string().optional().describe("A photo of the activity, as a data URI."),
  cropPhotoUrl: z.string().optional().describe("A photo of the crop, as a data URI."),
  pesticidePhotoUrl: z.string().optional().describe("A photo of the pesticide/receipt, as a data URI."),
});

export type CalculateCarbonCreditsInput = z.infer<typeof CalculateCarbonCreditsInputSchema>;

const CalculateCarbonCreditsOutputSchema = z.object({
  estimatedCO2SavedKg: z.number().describe("The estimated carbon dioxide equivalent saved in kilograms."),
  rewardPoints: z.number().describe("Gamified points awarded for the activity."),
  reductionAdvice: z.string().describe("A short, actionable suggestion for the farmer to improve sustainability or their carbon footprint."),
  climateImpactAnalysis: z.string().describe("A slightly more detailed analysis of the positive climate impact of this activity."),
  isApproved: z.boolean().describe("Whether the activity is approved for credits based on the provided info and images."),
  verificationDetails: z.string().describe("A brief explanation of why the activity was approved or rejected, based on the provided evidence."),
});
export type CalculateCarbonCreditsOutput = z.infer<typeof CalculateCarbonCreditsOutputSchema>;

export async function calculateCarbonCredits(input: CalculateCarbonCreditsInput): Promise<CalculateCarbonCreditsOutput> {
  return calculateCarbonCreditsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'calculateCarbonCreditsPrompt',
  input: { schema: CalculateCarbonCreditsInputSchema },
  output: { schema: CalculateCarbonCreditsOutputSchema },
  prompt: `You are an expert agricultural analyst and carbon credit verifier.
Analyze the following farming activity and provide:
1.  A realistic estimate of carbon saved (in kg CO₂e). Use a base calculation where 'Zero Tillage' is ~1.5 kg/acre, 'Compost Application' is ~2.5 kg/ton, and other activities are around 1.0 kg/acre.
2.  A score of reward points (1 credit = 10 points).
3.  A short, actionable piece of advice for improving sustainability.
4.  A brief analysis of the positive climate impact.
5.  A verification decision (isApproved). Base this on the coherence of the provided data and photos. If photos are missing or irrelevant, reject the activity.
6.  A brief justification for your verification decision.

Activity Data:
- Practice Type: {{{activityType}}}
- Area: {{{area}}} acres
- Pesticide: {{{pesticideUsed}}}, {{{pesticideAmount}}} L
- Notes: {{{notes}}}
- Activity Photo: {{#if activityPhotoUrl}}{{media url=activityPhotoUrl}}{{else}}Not provided.{{/if}}
- Crop Photo: {{#if cropPhotoUrl}}{{media url=cropPhotoUrl}}{{else}}Not provided.{{/if}}
- Pesticide/Receipt Photo: {{#if pesticidePhotoUrl}}{{media url=pesticidePhotoUrl}}{{else}}Not provided.{{/if}}

Strictly verify the images. If the images seem unrelated to the activity (e.g., a picture of a car for a farming activity), you must set 'isApproved' to false and state the reason in 'verificationDetails'.
`,
});

const calculateCarbonCreditsFlow = ai.defineFlow(
  {
    name: 'calculateCarbonCreditsFlow',
    inputSchema: CalculateCarbonCreditsInputSchema,
    outputSchema: CalculateCarbonCreditsOutputSchema,
  },
  async (input) => {
    const { output } = await prompt(input);
    return output!;
  }
);

    