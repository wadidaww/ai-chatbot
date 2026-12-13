import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
const ALLOWED_THINKING_LEVELS = new Set(['LOW', 'MEDIUM', 'HIGH']);

interface IncomingHistoryItem {
  role: 'user' | 'model';
  content: string;
}

interface ChatStreamBody {
  message?: unknown;
  history?: unknown;
  systemInstruction?: unknown;
  model?: unknown;
  thinkingLevel?: unknown;
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function mapThinkingLevel(level: string): ThinkingLevel {
  switch (level) {
    case 'LOW':
      return ThinkingLevel.LOW;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'MEDIUM':
    default:
      return ThinkingLevel.MEDIUM;
  }
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Gemini API authentication failed. Please verify your API key in Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'Rate limit or quota exceeded on Gemini API. Please wait a moment and try again.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'The selected Gemini model could not be found.',
    };
  }
  if (lower.includes('gemini_api_key is not configured')) {
    return {
      status: 500,
      message: 'Server Gemini API key is missing. Configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to generate a response from Gemini.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/chat/stream', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as ChatStreamBody;

    if (typeof body.message !== 'string' || body.message.trim().length === 0) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }
    if (body.message.length > 100_000) {
      res.status(400).json({ error: 'Message exceeds maximum allowed length (100,000 characters).' });
      return;
    }

    const model =
      typeof body.model === 'string' && ALLOWED_MODELS.has(body.model)
        ? body.model
        : 'gemini-4-hydrogen';

    const thinkingLevel =
      typeof body.thinkingLevel === 'string' && ALLOWED_THINKING_LEVELS.has(body.thinkingLevel)
        ? body.thinkingLevel
        : 'MEDIUM';

    const systemInstruction =
      typeof body.systemInstruction === 'string'
        ? body.systemInstruction.slice(0, 12_000).trim()
        : '';

    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const formattedHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];

    for (const entry of rawHistory.slice(-100)) {
      if (
        entry &&
        typeof entry === 'object' &&
        ('role' in entry) &&
        ('content' in entry) &&
        (entry.role === 'user' || entry.role === 'model') &&
        typeof entry.content === 'string' &&
        entry.content.trim().length > 0
      ) {
        formattedHistory.push({
          role: (entry as IncomingHistoryItem).role,
          parts: [{ text: (entry as IncomingHistoryItem).content.slice(0, 100_000) }],
        });
      }
    }

    let clientAborted = false;
    req.on('close', () => {
      clientAborted = true;
    });

    try {
      const ai = createGeminiClient();

      const config: {
        systemInstruction?: string;
        thinkingConfig?: { thinkingLevel: ThinkingLevel };
      } = {};

      if (systemInstruction.length > 0) {
        config.systemInstruction = systemInstruction;
      }
      if (model === 'gemini-4-hydrogen') {
        config.thinkingConfig = {
          thinkingLevel: mapThinkingLevel(thinkingLevel),
        };
      }

      const chat = ai.chats.create({
        model,
        history: formattedHistory,
        config,
      });

      const streamResponse = await chat.sendMessageStream({
        message: body.message,
      });

      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      for await (const chunk of streamResponse) {
        if (clientAborted) {
          break;
        }
        const c = chunk as GenerateContentResponse;
        const text = c.text;
        if (typeof text === 'string' && text.length > 0) {
          res.write(`data: ${JSON.stringify({ type: 'chunk', text })}\n\n`);
        }
      }

      if (!clientAborted) {
        res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      }
      res.end();
    } catch (err) {
      const mapped = formatGeminiError(err);
      if (!res.headersSent) {
        res.status(mapped.status).json({ error: mapped.message });
      } else if (!clientAborted) {
        res.write(`data: ${JSON.stringify({ type: 'error', message: mapped.message })}\n\n`);
        res.end();
      }
    }
  });

  app.post('/api/chat/title', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as { message?: unknown };
    if (typeof body.message !== 'string' || body.message.trim().length === 0) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    try {
      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents: `Summarize the following user prompt into a concise 3 to 6 word conversation title. Output only the title text without quotes or punctuation.\n\nPrompt:\n${body.message.slice(0, 1000)}`,
        config: {
          systemInstruction: 'Return only a crisp 3 to 6 word title in plain text without quotes.',
        },
      });
      const title = (response.text ?? '').trim().replace(/^["']|["']$/g, '').slice(0, 120);
      res.json({ title });
    } catch (err) {
      const mapped = formatGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
