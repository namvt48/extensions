import { AI_SYSTEM_PROMPT, AI_NORMALIZE_PROMPT } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

const GEMINI_MODELS = {
  'gemini-2.0-flash': 'gemini-2.0-flash',
  'gemini-2.0-flash-thinking': 'gemini-2.0-flash-thinking-exp-01-21',
  'gemini-1.5-pro': 'gemini-1.5-pro',
  'gemini-1.5-flash': 'gemini-1.5-flash',
};

export class GeminiAIProcessor {
  constructor(apiKey, model = 'gemini-2.0-flash') {
    this.apiKey = apiKey;
    this.model = GEMINI_MODELS[model] || model;
    this.endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`;
  }

  async processIdeas(rawIdeas) {
    if (!this.apiKey) {
      throw new Error('Gemini API key not configured. Please add it in Settings.');
    }

    logger.info('Processing ideas with Gemini AI...', { model: this.model });

    const response = await fetch(`${this.endpoint}?key=${this.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: AI_SYSTEM_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `Please organize and analyze these ideas:\n\n${rawIdeas}` }],
          },
        ],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const msg = err.error?.message || `Gemini API error: ${response.status}`;
      throw new Error(msg);
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty response from Gemini API');

    // Gemini may wrap JSON in markdown code fences
    const jsonMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/) || text.match(/(\{[\s\S]*\})/);
    const jsonStr = jsonMatch ? (jsonMatch[1] || jsonMatch[0]) : text;

    const parsed = JSON.parse(jsonStr);
    logger.info('Gemini processing complete', { categories: parsed.categories?.length });
    return parsed;
  }

  async normalizeIdeas(rawIdeas) {
    if (!this.apiKey) {
      throw new Error('Gemini API key not configured. Please add it in Settings.');
    }

    logger.info('Normalizing ideas with Gemini AI...', { model: this.model });

    const response = await fetch(`${this.endpoint}?key=${this.apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: AI_NORMALIZE_PROMPT }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `Clean up and reorder these notes without losing any meaning or detail:\n\n${rawIdeas}` }],
          },
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 4096,
          responseMimeType: 'text/plain',
        },
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      const msg = err.error?.message || `Gemini API error: ${response.status}`;
      throw new Error(msg);
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    if (!text) throw new Error('Empty response from Gemini API');
    return text;
  }
}

export const GEMINI_MODEL_OPTIONS = [
  { value: 'gemini-2.0-flash',          label: 'Gemini 2.0 Flash (Fastest)' },
  { value: 'gemini-2.0-flash-thinking', label: 'Gemini 2.0 Flash Thinking (Reasoning)' },
  { value: 'gemini-1.5-pro',            label: 'Gemini 1.5 Pro (Best quality)' },
  { value: 'gemini-1.5-flash',          label: 'Gemini 1.5 Flash (Balanced)' },
];
