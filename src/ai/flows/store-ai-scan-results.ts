'use server';

/**
 * @fileOverview Stores the results of an AI scan, including the image, diagnosis, and advice.
 *
 * - storeAIScanResults - A function that stores the AI scan results.
 * - StoreAIScanResultsInput - The input type for the storeAIScanResults function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import * as admin from 'firebase-admin';
import { FieldValue } from 'firebase-admin/firestore';

// Server-side Firebase Admin initialization
if (!admin.apps.length) {
  try {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
    });
  } catch (e) {
    console.error('Firebase admin initialization error', e);
  }
}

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
    cropName,
    diagnosis,
    advice,
    imageThumbnail,
  } = input;
  
  const firestore = admin.firestore();
  
  const scansCollectionRef = firestore.collection(`users/${userId}/scans`);

  await scansCollectionRef.add({
    userId,
    timestamp: FieldValue.serverTimestamp(),
    cropName,
    diagnosis,
    advice,
    imageThumbnail,
  });
});
