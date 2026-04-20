import { AI_SYSTEM_PROMPT, AI_NORMALIZE_PROMPT } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

function parseDeepSeekJson(text) {
  if (!text?.trim()) throw new Error('Empty response from DeepSeek API');

  try {
    return JSON.parse(text);
  } catch {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced?.[1] || text;
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');

    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
      throw new Error('DeepSeek returned non-JSON response');
    }

    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
}

export class DeepSeekAIProcessor {
  constructor(apiKey, model = 'deepseek-chat') {
    this.apiKey = apiKey;
    this.model = model || 'deepseek-chat';
    this.endpoint = 'https://api.deepseek.com/chat/completions';
  }

  async processIdeas(rawIdeas) {
    if (!this.apiKey) {
      throw new Error('DeepSeek API key not configured. Please add it in Settings.');
    }

    logger.info('Processing ideas with DeepSeek AI...', { model: this.model });

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: this.model === 'deepseek-reasoner' ? 12000 : 8192,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `${AI_SYSTEM_PROMPT}\nReturn a valid json object only.`,
          },
          {
            role: 'user',
            content: `Please organize and analyze these ideas:\n\n${rawIdeas}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const msg = err.error?.message || `DeepSeek API error: ${response.status}`;
      throw new Error(msg);
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content;
    const parsed = parseDeepSeekJson(text);
    logger.info('DeepSeek processing complete', { categories: parsed.categories?.length });
    return parsed;
  }

  async normalizeIdeas(rawIdeas) {
    if (!this.apiKey) {
      throw new Error('DeepSeek API key not configured. Please add it in Settings.');
    }

    logger.info('Normalizing ideas with DeepSeek AI...', { model: this.model });

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: this.model === 'deepseek-reasoner' ? 8000 : 4096,
        messages: [
          {
            role: 'system',
            content: AI_NORMALIZE_PROMPT,
          },
          {
            role: 'user',
            content: `Clean up and reorder these notes without losing any meaning or detail:\n\n${rawIdeas}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const msg = err.error?.message || `DeepSeek API error: ${response.status}`;
      throw new Error(msg);
    }

    const data = await response.json();
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('Empty response from DeepSeek API');
    return text;
  }
}

export const DEEPSEEK_MODEL_OPTIONS = [
  { value: 'deepseek-chat', label: 'DeepSeek Chat (Recommended)' },
  { value: 'deepseek-reasoner', label: 'DeepSeek Reasoner (Reasoning)' },
];
