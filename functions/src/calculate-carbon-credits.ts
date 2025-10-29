/**
 * @fileOverview An AI flow to calculate carbon credits and provide reduction advice.
 *
 * This flow is designed to be called from a Cloud Function. It takes farming activity
 * data, verifies it, calculates the carbon impact, and generates personalized advice.
 */

import { genkit, ai } from 'genkit';
import { googleAI } from '@genkit-ai/google-genai';
import { z } from 'zod';

// Initialize Genkit with Google AI plugin
genkit({
  plugins: [googleAI()],
  logLevel: 'debug',
  enableTracingAndMetrics: true,
});

// Input schema for the carbon credit calculation flow
const CalculateCarbonCreditsInputSchema = z.object({
  activityName: z.string().describe('The name of the farming activity performed, e.g., "Organic Farming".'),
  area: z.number().positive().describe('The area (in acres or hectares) over which the activity was performed.'),
  practiceFactor: z.number().positive().describe('A pre-defined factor for the selected practice.'),
  pesticideUsed: z.string().optional().describe('The name of the pesticide used, if any.'),
  pesticideAmount: z.number().optional().describe('The amount of pesticide used, if applicable.'),
  notes: z.string().optional().describe("Any additional notes from the farmer about the activity."),
  activityPhotoUrl: z.string().url().optional().describe("A public URL to a photo of the activity being performed."),
  cropPhotoUrl: z.string().url().optional().describe("A public URL to a photo of the relevant crop."),
  pesticidePhotoUrl: z.string().url().optional().describe("A public URL to a photo of the pesticide product used or a purchase receipt."),
});
export type CalculateCarbonCreditsInput = z.infer<typeof CalculateCarbonCreditsInputSchema>;

// Output schema for the carbon credit calculation flow
const CalculateCarbonCreditsOutputSchema = z.object({
  estimatedCO2SavedKg: z.number().describe('The estimated kilograms of CO2 saved, adjusted after verification.'),
  rewardPoints: z.number().describe('The carbon credit points awarded for the activity.'),
  reductionAdvice: z.string().describe('Personalized advice on how to further reduce carbon emissions for this activity, including practices to avoid.'),
  climateImpactAnalysis: z.string().describe('An analysis of the positive and negative climate impacts of the logged activity.'),
  isApproved: z.boolean().describe('Whether the AI model approved the activity based on the provided evidence.'),
  verificationDetails: z.string().describe('A summary of the AI\'s verification process and reasoning.'),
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
    prompt: `You are an expert agricultural carbon credit analyst and verifier.
A farmer has logged a climate-smart activity with supporting evidence. Your task is to:
1. Analyze the provided text and images to verify the claim.
2. Calculate the CO2 savings and award points based on your verification.
3. Provide a climate impact analysis.
4. Provide specific, actionable advice for improvement, including practices to avoid.

Activity Details:
- Activity: {{{activityName}}}
- Area: {{{area}}} units
- Practice Base Factor: {{{practiceFactor}}}
- Pesticide Used: {{{pesticideUsed}}}
- Pesticide Amount: {{{pesticideAmount}}}
- Farmer's Notes: {{{notes}}}

Visual Evidence:
- Photo of Activity: {{#if activityPhotoUrl}}{{media url=activityPhotoUrl}}{{else}}None provided.{{/if}}
- Photo of Crop: {{#if cropPhotoUrl}}{{media url=cropPhotoUrl}}{{else}}None provided.{{/if}}
- Photo of Pesticide/Receipt: {{#if pesticidePhotoUrl}}{{media url=pesticidePhotoUrl}}{{else}}None provided.{{/if}}

Verification and Calculation Rules:
1.  **Verification:** Analyze the images. Do they support the claimed activity? For example, if 'Reduced Tillage' is claimed, does the soil in the image look minimally disturbed? If a pesticide is mentioned, does the photo match the product or does the receipt confirm its purchase?
2.  **Approval:** Based on your verification, set 'isApproved' to true or false. If required images are missing or clearly contradictory, you must reject the claim.
3.  **CO2 Calculation:**
    *   Base CO2 Saved = 10 * area * practiceFactor.
    *   If a pesticide was used, apply a 15% penalty.
    *   **If 'isApproved' is false due to clear visual contradiction, set 'estimatedCO2SavedKg' and 'rewardPoints' to 0.**
    *   If approved but with low confidence (e.g., blurry images), you may apply a smaller penalty (e.g., 10-25%) to the CO2 savings.
4.  **Reward Points:** 1 point per 1 kg of CO2 saved (rounded to the nearest whole number).
5.  **Verification Details:** Briefly explain your reasoning. Why was it approved or rejected? What did the images show?
6.  **Climate Impact Analysis:** In 1-2 sentences, explain the climate effect of this specific activity. For example, "Reduced tillage helps sequester carbon in the soil, but the use of a synthetic pesticide slightly offsets this benefit by contributing to greenhouse gas emissions during its production."
7.  **Advice Generation (reductionAdvice):** Provide a short (1-2 sentences) paragraph of personalized advice.
    *   If rejected, explain what was wrong and how to log it correctly.
    *   If approved, suggest a complementary practice or an improvement. Mention practices to avoid. For example, "To improve further, consider using a bio-pesticide instead. Avoid intensive tillage, as it releases stored carbon."
    *   The advice should be encouraging and practical.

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
