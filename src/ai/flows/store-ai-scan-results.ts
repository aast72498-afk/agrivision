'use server';

/**
 * @fileOverview Stores the results of an AI scan, including the image, diagnosis, and advice.
 *
 * - storeAIScanResults - A function that stores the AI scan results.
 * - StoreAIScanResultsInput - The input type for the storeAIScanResults function.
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

export async function storeAIScanResults(input: StoreAIScanResultsInput): Promise<void> {
  await storeAIScanResultsFlow(input);
}

const storeAIScanResultsFlow = ai.defineFlow({
  name: 'storeAIScanResultsFlow',
  inputSchema: StoreAIScanResultsInputSchema,
  outputSchema: z.void(),
},
async input => {
  const {
    userId,
    timestamp,
    cropName,
    diagnosis,
    advice,
    imageThumbnail,
  } = input;

  const appId = process.env.APP_ID ?? '__APP_ID__';

  const db = await import('@/firebase/admin').then(mod => mod.db);
  if (!db) {
    console.error('Firestore is not initialized.');
    return;
  }

  await db.collection('artifacts').doc(appId).collection('users').doc(userId).collection('scans').add({
    timestamp,
    cropName,
    diagnosis,
    advice,
    imageThumbnail,
  });
});
