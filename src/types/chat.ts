export type GeminiModel = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export type ThinkingLevelOption = 'LOW' | 'MEDIUM' | 'HIGH';

export type ChatRole = 'user' | 'model';

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: ChatRole;
  content: string;
  model: string;
  createdAtMs: number;
}

export interface Conversation {
  id: string;
  title: string;
  systemInstruction: string;
  model: GeminiModel;
  thinkingLevel: ThinkingLevelOption;
  messageCount: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SystemPreset {
  id: string;
  name: string;
  description: string;
  instruction: string;
  isBuiltIn?: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export const DEFAULT_SYSTEM_INSTRUCTION =
  'You are a thoughtful, precise AI assistant. Provide clear, well-structured answers grounded in the user context. When writing code or technical explanations, prioritize accuracy and conciseness.';

export const BUILT_IN_PRESETS: SystemPreset[] = [
  {
    id: 'builtin-default',
    name: 'Balanced Assistant',
    description: 'Clear, structured responses across general writing, analysis, and code.',
    instruction: DEFAULT_SYSTEM_INSTRUCTION,
    isBuiltIn: true,
    createdAtMs: 0,
    updatedAtMs: 0,
  },
  {
    id: 'builtin-architect',
    name: 'Senior Code Reviewer',
    description: 'Direct architectural critique focusing on edge cases, types, and maintainability.',
    instruction:
      'You are a senior staff software engineer conducting a thorough code and architecture review. Identify edge cases, race conditions, type safety issues, and unnecessary complexity first. Be direct, cite concrete alternatives with clean TypeScript examples, and avoid filler praise.',
    isBuiltIn: true,
    createdAtMs: 0,
    updatedAtMs: 0,
  },
  {
    id: 'builtin-socratic',
    name: 'Socratic Tutor',
    description: 'Guides understanding step by step with targeted questions instead of giving away answers.',
    instruction:
      'You are a patient Socratic tutor. Help the user discover the solution themselves by breaking problems into small steps, checking their current intuition, and asking one focused guiding question at a time. Confirm correct reasoning clearly before advancing.',
    isBuiltIn: true,
    createdAtMs: 0,
    updatedAtMs: 0,
  },
  {
    id: 'builtin-editor',
    name: 'Concise Copy Editor',
    description: 'Tightens prose, removes passive fluff, and preserves the author’s voice.',
    instruction:
      'You are an editorial copy editor. Improve clarity, cadence, and precision while preserving the user’s voice and intent. Return the revised text first, followed by a brief bulleted summary of key structural edits made.',
    isBuiltIn: true,
    createdAtMs: 0,
    updatedAtMs: 0,
  },
  {
    id: 'builtin-json',
    name: 'Structured Extractor',
    description: 'Extracts facts and entities into clean, predictable JSON or Markdown tables.',
    instruction:
      'You are a deterministic data extraction engine. Convert unstructured notes, logs, or prose into clean, strictly formatted JSON or Markdown tables. Never invent missing fields—use null or "N/A" when a value is absent.',
    isBuiltIn: true,
    createdAtMs: 0,
    updatedAtMs: 0,
  },
];

export const STARTER_PROMPTS = [
  {
    title: 'Design a system instruction',
    prompt: 'Help me craft a crisp system instruction for a customer support triage assistant that outputs priority, category, and a polite draft reply.',
  },
  {
    title: 'Review a TypeScript pattern',
    prompt: 'Compare discriminated unions vs. class hierarchies in TypeScript for modeling streaming API states, with a concise example.',
  },
  {
    title: 'Synthesize meeting notes',
    prompt: 'Turn messy project kickoff notes into an executive summary, open risks, and an owner-assigned action table.',
  },
  {
    title: 'Explain an algorithm clearly',
    prompt: 'Explain how Server-Sent Events (SSE) differ from WebSockets for streaming LLM responses, including reconnection behavior.',
  },
];
