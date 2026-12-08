
'use server';

import { z } from 'zod';
import type { Quote } from '@/context/quote-context';
import { resolveActiveLLMConfig } from '@/lib/ai/llmConfig';
import {
  getLLMClient,
  getLLMModel,
} from '@/lib/ai/llmProvider';

const QuoteOutputSchema = z.object({
  emailSubject: z.string(),
  emailBody: z.string(),
});

export type QuoteOutput = z.infer<typeof QuoteOutputSchema>;

export async function sendQuote(input: Quote): Promise<QuoteOutput> {
  // Calculate quote totals
  const itemsTotal = input.items.reduce(
    (acc, item) => acc + item.price * item.quantity,
    0
  );

  const indicativeTotal = Object.values(
    input.indicativePricing || {}
  ).reduce(
    (acc, val) => acc + (Number(val) || 0),
    0
  );

  const subTotal = itemsTotal + indicativeTotal;

  const discountValue =
    subTotal * ((input.discount || 0) / 100);

  const totalAfterDiscount = subTotal - discountValue;

  const taxAmount =
    totalAfterDiscount * ((input.tax || 0) / 100);

  const grandTotal = totalAfterDiscount + taxAmount;

  // Resolve globally selected LLM
  const llmConfig = await resolveActiveLLMConfig();
  const client = getLLMClient(llmConfig);
  const model = getLLMModel(llmConfig);

  console.log('Quote Email LLM Provider:', llmConfig.provider);
  console.log('Quote Email LLM Model:', llmConfig.model);

  const quoteDetails = {
    quoteId: input.quoteId,
    status: input.status,
    type: input.type,
    approvalStatus: input.approvalStatus,
    items: input.items,
    indicativePricing: input.indicativePricing || {},
    discount: input.discount || 0,
    tax: input.tax || 0,
    subTotal,
    discountValue,
    totalAfterDiscount,
    taxAmount,
    grandTotal,
  };

  const completion = await client.chat.completions.create({
    model,
    temperature: 0.3,
    max_tokens: 2500,
    response_format: {
      type: 'json_object',
    },
    messages: [
      {
        role: 'system',
        content:
          'You are an expert sales assistant for Catalogix. Generate professional customer-facing quote emails. Return valid JSON containing exactly emailSubject and emailBody. The emailBody must contain HTML.',
      },
      {
        role: 'user',
        content: `Generate a professional and friendly quote email using these details:

${JSON.stringify(quoteDetails, null, 2)}

Requirements:

1. Email subject:
   Your Quote from Catalogix (${input.quoteId})

2. Start the email by thanking the customer for their interest.

3. Present the quote items in a clear HTML table.
   Include item name, brand, quantity, and unit price.

4. Clearly show:
   - Subtotal
   - Additional costs, if any
   - Discount, if applicable
   - GST, if applicable
   - Total after discount
   - Final grand total

5. Mention the quote status, quote type, and approval status.

6. Clearly highlight the final grand total.

7. End with a friendly closing and invite the customer to contact Catalogix if they have questions.

8. Format the email body using clean, professional HTML.

Use Indian Rupees (₹) for monetary values.

Return JSON with these two fields:
{
  "emailSubject": "Your Quote from Catalogix (${input.quoteId})",
  "emailBody": "<html email content>"
}`,
      },
    ],
  });

  const content = completion.choices[0]?.message?.content;

  if (!content) {
    throw new Error('The LLM returned an empty quote email.');
  }

  const parsedOutput = JSON.parse(content);

  return QuoteOutputSchema.parse(parsedOutput);
}
