import { AI_SYSTEM_PROMPT, AI_NORMALIZE_PROMPT } from '../utils/constants.js';
import { logger } from '../utils/logger.js';

export class ClaudeAIProcessor {
  constructor(apiKey, model = 'claude-sonnet-4-6') {
    this.apiKey = apiKey;
    this.endpoint = 'https://api.anthropic.com/v1/messages';
    this.model = model || 'claude-sonnet-4-6';
  }

  async processIdeas(rawIdeas) {
    if (!this.apiKey) {
      throw new Error('Claude API key not configured. Please add your API key in Settings.');
    }

    logger.info('Processing ideas with Claude AI...');

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'x-api-key': this.apiKey,
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 8096,
        system: AI_SYSTEM_PROMPT,
        messages: [
          {
            role: 'user',
            content: `Please organize and analyze these ideas:\n\n${rawIdeas}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const msg = errorData.error?.message || `API error: ${response.status}`;
      throw new Error(msg);
    }

    const data = await response.json();
    const text = data.content?.[0]?.text;

    if (!text) throw new Error('Empty response from Claude API');

    // Parse JSON from response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Claude returned non-JSON response');

    const parsed = JSON.parse(jsonMatch[0]);
    logger.info('AI processing complete', { categories: parsed.categories?.length });
    return parsed;
  }

  async normalizeIdeas(rawIdeas) {
    if (!this.apiKey) {
      throw new Error('Claude API key not configured. Please add your API key in Settings.');
    }

    logger.info('Normalizing ideas with Claude AI...');

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'x-api-key': this.apiKey,
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 4096,
        system: AI_NORMALIZE_PROMPT,
        messages: [
          {
            role: 'user',
            content: `Clean up and reorder these notes without losing any meaning or detail:\n\n${rawIdeas}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      const msg = errorData.error?.message || `API error: ${response.status}`;
      throw new Error(msg);
    }

    const data = await response.json();
    const text = data.content?.[0]?.text?.trim();
    if (!text) throw new Error('Empty response from Claude API');
    return text;
  }

  async clarifyIdea(idea, context) {
    if (!this.apiKey) throw new Error('API key not configured');

    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: {
        'x-api-key': this.apiKey,
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: 1024,
        messages: [
          {
            role: 'user',
            content: `Context: ${context}\n\nExpand and clarify this idea in 2-3 sentences: "${idea}"`,
          },
        ],
      }),
    });

    if (!response.ok) throw new Error(`API error: ${response.status}`);
    const data = await response.json();
    return data.content?.[0]?.text || '';
  }
}
