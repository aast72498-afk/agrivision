'use server';
/**
 * @fileOverview A conversational AI chatbot for the AgriVision platform.
 *
 * - agriChatbot - A function that handles the chatbot conversation.
 * - AgriChatbotInput - The input type for the agriChatbot function.
 * - AgriChatbotOutput - The return type for the agriChatbot function.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';

const AgriChatbotInputSchema = z.object({
  message: z.string().describe('The user\'s message to the chatbot.'),
  history: z.array(z.object({
    role: z.enum(['user', 'model']),
    content: z.string(),
  })).describe('The conversation history.'),
});

export type AgriChatbotInput = z.infer<typeof AgriChatbotInputSchema>;

export type AgriChatbotOutput = string;

export async function agriChatbot(input: AgriChatbotInput): Promise<AgriChatbotOutput> {
  const { text } = await agriChatbotFlow(input);
  return text;
}

const agriChatbotFlow = ai.defineFlow(
  {
    name: 'agriChatbotFlow',
    inputSchema: AgriChatbotInputSchema,
    outputSchema: z.string(),
  },
  async (input) => {

    const model = ai.model('googleai/gemini-2.5-flash');

    const history = input.history.map(msg => ({
        role: msg.role,
        content: [{ text: msg.content }]
    }));
    
    const response = await model.generate({
      system: `You are AgriBot, a friendly and knowledgeable AI assistant for the AgriVision platform.
Your purpose is to help farmers, agronomists, and agricultural enthusiasts.
You can answer questions about crop management, disease diagnosis, soil health, sustainable farming practices, and how to use the AgriVision platform.
Be concise, helpful, and always maintain a positive and encouraging tone.
If you don't know an answer, say so honestly and suggest where the user might find the information.
The current date is ${new Date().toLocaleDateString()}.`,
      history: history,
      prompt: input.message,
    });

    return response;
  }
);
