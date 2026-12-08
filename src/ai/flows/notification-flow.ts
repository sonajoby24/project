
'use server';

import { z } from 'zod';
import { resolveActiveLLMConfig } from '@/lib/ai/llmConfig';
import {
  getLLMClient,
  getLLMModel,
} from '@/lib/ai/llmProvider';

const OrderConfirmationInputSchema = z.object({
  customerName: z.string(),
  orderId: z.string(),
  total: z.number(),
  items: z.array(
    z.object({
      name: z.string(),
      quantity: z.number(),
    })
  ),
});

export type OrderConfirmationInput = z.infer<
  typeof OrderConfirmationInputSchema
>;

const OrderConfirmationOutputSchema = z.object({
  emailSubject: z.string(),
  emailBody: z.string(),
  smsBody: z.string(),
});

export type OrderConfirmationOutput = z.infer<
  typeof OrderConfirmationOutputSchema
>;

export async function generateOrderConfirmation(
  input: OrderConfirmationInput
): Promise<OrderConfirmationOutput> {
  const llmConfig = await resolveActiveLLMConfig();
  const client = getLLMClient(llmConfig);
  const model = getLLMModel(llmConfig);

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.3,
    max_tokens: 1500,
    response_format: {
      type: 'json_object',
    },
    messages: [
      {
        role: 'system',
        content:
          'You are an expert customer communication assistant for Catalogix. Return valid JSON with emailSubject, emailBody, and smsBody fields. The emailBody must contain HTML.',
      },
      {
        role: 'user',
        content: `Generate a friendly and professional order confirmation.

Customer: ${input.customerName}
Order ID: ${input.orderId}
Total: ₹${input.total}

Items:
${input.items
  .map((item) => `- ${item.quantity} x ${item.name}`)
  .join('\n')}

Requirements:
- Email subject: Your Catalogix Order #${input.orderId} is Confirmed!
- Email body: Friendly HTML thanking the customer, confirming order details, and explaining that items will be shipped soon.
- SMS: A short confirmation mentioning the order ID.
- Keep both messages positive and reassuring.`,
      },
    ],
  });

  const content = completion.choices[0]?.message?.content;

  if (!content) {
    throw new Error('The LLM returned an empty order confirmation.');
  }

  const parsedOutput = JSON.parse(content);

  return OrderConfirmationOutputSchema.parse(parsedOutput);
}
