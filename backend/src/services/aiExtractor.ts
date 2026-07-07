import Anthropic from '@anthropic-ai/sdk';
import { CRMRecord, BatchResult } from '../types';

let _client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!_client) {
    const authToken = process.env.ANTHROPIC_AUTH_TOKEN;
    const apiKey = process.env.ANTHROPIC_API_KEY;
    _client = new Anthropic(authToken ? { authToken } : { apiKey });
  }
  return _client;
}

const SYSTEM_PROMPT = `You are a CRM data extraction specialist. Your job is to map CSV records from any format into the GrowEasy CRM format.

OUTPUT FORMAT: You must return ONLY valid JSON — no explanation, no markdown, no code blocks. Just the raw JSON object.

CRM FIELDS TO EXTRACT:
- created_at: Lead creation date (must be parseable by JavaScript's new Date())
- name: Full name of the lead
- email: Primary email address
- country_code: Country code with + prefix (e.g. +91, +1)
- mobile_without_country_code: Mobile number digits only, without country code
- company: Company or organization name
- city: City name
- state: State or province
- country: Country name
- lead_owner: Email or name of the person who owns this lead
- crm_status: Must be EXACTLY one of: GOOD_LEAD_FOLLOW_UP, DID_NOT_CONNECT, BAD_LEAD, SALE_DONE (pick best match, or leave empty string)
- crm_note: Combine remarks, follow-up notes, extra emails, extra phone numbers, and any useful info that doesn't fit elsewhere
- data_source: Must be EXACTLY one of: leads_on_demand, meridian_tower, eden_park, varah_swamy, sarjapur_plots (or empty string if no confident match)
- possession_time: Property possession/handover time if mentioned
- description: Additional descriptive information about the lead

RULES:
1. crm_status must be one of the 4 allowed values or empty string ""
2. data_source must be one of the 5 allowed values or empty string ""
3. If multiple emails exist: put the first in email, append rest to crm_note
4. If multiple phone numbers exist: put the first in mobile_without_country_code, append rest to crm_note
5. SKIP any record that has neither email nor mobile number — mark it as skipped
6. All string values must be on a single line — escape any newlines as \\n
7. For mobile numbers: strip the country code prefix, store digits only
8. Infer country_code from phone format if not explicitly stated (e.g. Indian numbers starting with 9/8/7/6 → +91)
9. Map crm_status intelligently: "follow up"/"interested" → GOOD_LEAD_FOLLOW_UP, "not picked"/"no answer" → DID_NOT_CONNECT, "not interested"/"wrong" → BAD_LEAD, "sold"/"closed"/"deal done" → SALE_DONE
10. Use empty string "" for any field you cannot determine — never use null

Return this exact JSON structure:
{
  "records": [
    {
      "created_at": "",
      "name": "",
      "email": "",
      "country_code": "",
      "mobile_without_country_code": "",
      "company": "",
      "city": "",
      "state": "",
      "country": "",
      "lead_owner": "",
      "crm_status": "",
      "crm_note": "",
      "data_source": "",
      "possession_time": "",
      "description": ""
    }
  ],
  "skipped": [
    {
      "row": 0,
      "reason": "No email or mobile number found",
      "data": {}
    }
  ]
}`;

export async function extractCRMRecords(
  rows: Record<string, string>[],
  headers: string[],
  startIndex: number
): Promise<BatchResult> {
  const csvPreview = [headers.join(','), ...rows.map((r) => headers.map((h) => `"${(r[h] || '').replace(/"/g, '""')}"`).join(','))].join('\n');

  const userPrompt = `Extract CRM records from this CSV batch (rows ${startIndex + 1} to ${startIndex + rows.length}).

CSV DATA:
${csvPreview}

Row indices for skipped records start at ${startIndex + 1}.
Return the JSON now.`;

  const message = await getClient().messages.create({
    model: 'claude-haiku-4-5-20251001',
    max_tokens: 4096,
    messages: [{ role: 'user', content: userPrompt }],
    system: SYSTEM_PROMPT,
  });

  const content = message.content[0];
  if (content.type !== 'text') throw new Error('Unexpected response type from AI');

  let jsonText = content.text.trim();

  // Strip markdown code blocks if model wraps in them
  jsonText = jsonText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');

  const parsed = JSON.parse(jsonText) as {
    records: CRMRecord[];
    skipped: Array<{ row: number; reason: string; data: Record<string, string> }>;
  };

  return {
    records: parsed.records || [],
    skipped: parsed.skipped || [],
  };
}

export async function extractWithRetry(
  rows: Record<string, string>[],
  headers: string[],
  startIndex: number,
  maxRetries = 3
): Promise<BatchResult> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await extractCRMRecords(rows, headers, startIndex);
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 1000 * attempt));
      }
    }
  }

  throw lastError;
}
