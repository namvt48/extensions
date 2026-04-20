export const APP_NAME = 'AI Whiteboard';
export const APP_VERSION = '1.0.0';

export const DB_NAME = 'IdeaOrganizerDB';
export const DB_VERSION = 1;

export const STORES = {
  WHITEBOARDS: 'whiteboards',
  IDEAS: 'ideas',
  MINDMAPS: 'mindmaps',
  SYNC_QUEUE: 'syncQueue',
  SETTINGS: 'settings',
};

export const MSG = {
  PROCESS_IDEAS: 'PROCESS_IDEAS',
  NORMALIZE_IDEAS: 'NORMALIZE_IDEAS',
  SAVE_WHITEBOARD: 'SAVE_WHITEBOARD',
  LOAD_WHITEBOARD: 'LOAD_WHITEBOARD',
  LIST_WHITEBOARDS: 'LIST_WHITEBOARDS',
  DELETE_WHITEBOARD: 'DELETE_WHITEBOARD',
  SYNC_FIREBASE: 'SYNC_FIREBASE',
  SYNC_OBSIDIAN: 'SYNC_OBSIDIAN',
  SIGN_IN: 'SIGN_IN',
  SIGN_OUT: 'SIGN_OUT',
  GET_USER: 'GET_USER',
  TEST_OBSIDIAN: 'TEST_OBSIDIAN',
  EXPORT_WHITEBOARD: 'EXPORT_WHITEBOARD',
  EXPORT_WEEKLY_REVIEW: 'EXPORT_WEEKLY_REVIEW',
  GET_SETTINGS: 'GET_SETTINGS',
  SAVE_SETTINGS: 'SAVE_SETTINGS',
};

export const STATUS = {
  DRAFT: 'draft',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  ERROR: 'error',
};

export const SYNC_STATUS = {
  SYNCED: 'synced',
  PENDING: 'pending',
  ERROR: 'error',
  DISABLED: 'disabled',
};

export const LAYOUTS = {
  HIERARCHICAL: 'hierarchical',
  RADIAL: 'radial',
};

export const THEMES = {
  LIGHT: 'light',
  DARK: 'dark',
  SYSTEM: 'system',
};

export const COLORS = {
  ROOT: '#2563eb',
  CATEGORIES: [
    '#2563eb',
    '#0f766e',
    '#b45309',
    '#c2410c',
    '#15803d',
    '#0369a1',
    '#be185d',
    '#6d28d9',
    '#7c2d12',
    '#0f766e',
  ],
  PRIORITY: {
    high: '#dc2626',
    medium: '#d97706',
    low: '#059669',
    default: '#64748b',
  },
  ACTION: {
    fill: '#f7fbff',
    text: '#365069',
    edge: '#b6c6d8',
    relationship: '#8fa5bc',
  },
  NEUTRAL: {
    edge: '#c5d2df',
    nodeFill: '#edf4ff',
    text: '#334155',
  },
};

export const AI_SYSTEM_PROMPT = `You are an expert idea organizer and strategic thinker.
Your task is to take messy, unorganized ideas and transform them into structured, actionable insights.

Analyze the input and return a JSON response with this exact structure:
{
  "title": "A concise overall title for these ideas",
  "summary": "2-3 sentence summary of the main themes",
  "categories": [
    {
      "id": "cat_1",
      "name": "Category Name",
      "description": "What this category represents",
      "color": "#hex_color",
      "ideas": [
        {
          "id": "idea_1",
          "original": "Original idea text",
          "expanded": "Enhanced version with more detail and context",
          "tags": ["tag1", "tag2"],
          "relatedTo": ["idea_2"],
          "nextSteps": ["Concrete action 1", "Concrete action 2"],
          "priority": "high|medium|low"
        }
      ]
    }
  ],
  "relationships": [
    {
      "from": "idea_id",
      "to": "idea_id",
      "connection": "How they relate"
    }
  ],
  "suggestedConnections": [
    {
      "idea1": "idea_id",
      "idea2": "idea_id",
      "reason": "Why these should be connected"
    }
  ],
  "mindmapStructure": {
    "id": "root",
    "label": "Central Theme",
    "children": [
      {
        "id": "node_id",
        "label": "Branch Label",
        "children": []
      }
    ]
  },
  "insights": ["Key insight 1", "Key insight 2"],
  "overallPriority": "high|medium|low"
}

Use diverse colors for categories from this palette:
${COLORS.CATEGORIES.join(', ')}

Be creative, expansive, and helpful. Identify hidden connections and patterns.
Always return valid JSON. No markdown, just JSON.`;

export const AI_NORMALIZE_PROMPT = `You are an expert writing assistant for messy brainstorming notes.
Your task is to reorganize and clean up the wording while preserving the original meaning, nuance, and details.

Rules:
- Do not summarize.
- Do not remove any idea, qualifier, example, or detail from the original notes.
- Do not add new meaning, interpretation, or extra content.
- Keep the same language mix when the original notes mix languages.
- You may fix spelling, punctuation, bullet formatting, sentence fragments, and ordering.
- If a phrase is ambiguous, keep it close to the original wording rather than rewriting aggressively.
- Preserve intensity, uncertainty, and intent.
- Return plain text only.
- Prefer grouped bullet lists with short section headings when helpful.`;

export const AI_PROVIDERS = {
  CLAUDE: 'claude',
  GEMINI: 'gemini',
  DEEPSEEK: 'deepseek',
};

export const DEFAULT_SETTINGS = {
  theme: THEMES.SYSTEM,
  aiProvider: AI_PROVIDERS.CLAUDE,
  claudeApiKey: '',
  aiModel: 'claude-sonnet-4-6',
  geminiApiKey: '',
  geminiModel: 'gemini-2.0-flash',
  deepseekApiKey: '',
  deepseekModel: 'deepseek-chat',
  firebaseConfig: null,
  obsidianEnabled: false,
  obsidianToken: '',
  obsidianPort: 27123,
  autoSaveInterval: 30000,
  mindmapLayout: LAYOUTS.HIERARCHICAL,
  language: 'vi',
};
