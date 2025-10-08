'use server';

/**
 * @fileOverview Prepares the results of an AI scan to be stored in Firestore.
 *
 * - storeAIScanResults - A function that takes scan data and returns it in a structured format.
 * - StoreAIScanResultsInput - The input type for the storeAIScanResults function.
 * - StoreAIScanResultsOutput - The return type for the storeAIScanResults function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const StoreAIScanResultsInputSchema = z.object({
  userId: z.string().describe('The ID of the user performing the scan.'),
  timestamp: z.string().describe('The timestamp of the scan.'),
  cropName: z.string().describe('The name of the crop being scanned.'),
  diagnosis: z.string().describe('The diagnosis of the crop.'),
  advice: z.string().describe('The advice from the AI model.'),
  imageThumbnail: z
    .string()
    .describe(
      "A thumbnail of the image used for the scan, as a data URI that must include a MIME type and use Base64 encoding. Expected format: 'data:<mimetype>;base64,<encoded_data>'."
    ),
});

export type StoreAIScanResultsInput = z.infer<typeof StoreAIScanResultsInputSchema>;

const StoreAIScanResultsOutputSchema = StoreAIScanResultsInputSchema;
export type StoreAIScanResultsOutput = z.infer<typeof StoreAIScanResultsOutputSchema>;


export async function storeAIScanResults(input: StoreAIScanResultsInput): Promise<StoreAIScanResultsOutput> {
  return storeAIScanResultsFlow(input);
}

const storeAIScanResultsFlow = ai.defineFlow({
  name: 'storeAIScanResultsFlow',
  inputSchema: StoreAIScanResultsInputSchema,
  outputSchema: StoreAIScanResultsOutputSchema,
},
async input => {
  // This flow now simply validates and returns the input data.
  // The client will handle the Firestore write operation.
  return input;
});
