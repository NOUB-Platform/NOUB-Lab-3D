import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import type {
  AthleteId,
  CameraAngleId,
  GenderGroup,
  OutfitId,
  VoiceCommand,
  VoiceServerProvider,
  WorkoutId,
} from './src/types/sports.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_ACTIONS = new Set([
  'start_workout',
  'stop',
  'pause',
  'resume',
  'replay',
  'hide_ui',
  'show_ui',
  'set_view_all',
]);
const ALLOWED_WORKOUTS = new Set<WorkoutId>(['dumbbell_curl', 'barbell_curl', 'pushup']);
const ALLOWED_OUTFITS = new Set<OutfitId>([
  'kill_bill',
  'bruce_lee',
  'taekwondo',
  'wetsuit',
  'base_skin',
]);
const ALLOWED_ANGLES = new Set<CameraAngleId>([
  'front',
  'three_quarter',
  'left',
  'back',
  'right',
  'upper',
  'face',
]);
const ALLOWED_GENDERS = new Set<GenderGroup>(['female', 'male']);
const ALLOWED_ATHLETES = new Set<AthleteId>([
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
]);

const SYSTEM_INSTRUCTION = `You are a voice-command parser for NOUB LAB, a 3D athletic & medical biomechanics studio.
Convert the user's Arabic (including Egyptian colloquial) or English spoken/typed instruction into a single structured JSON command.
Allowed values:
- action: "start_workout" | "stop" | "pause" | "resume" | "replay" | "hide_ui" | "show_ui" | "set_view_all" | null
- workout: "dumbbell_curl" (دمبل/دابل) | "barbell_curl" (بار/حديد) | "pushup" (ضغط/بوش اب) | null
- reps: integer 1..20 or null (e.g. "اعمل 6 ضغط" -> workout="pushup", reps=6, action="start_workout")
- sets: integer 1..5 or null (e.g. "مجموعة واحدة" -> sets=1)
- outfit: "kill_bill" | "bruce_lee" | "taekwondo" | "wetsuit" | "base_skin" (الجلد البشري/شورت/بدون بدلة) | null
- applyOutfitToAll: boolean (true if user says للكل / الجميع / كلهم)
- speed: number 0.5..2.0 or null ("أسرع"=1.5, "بالراحة/أبطأ"=0.5, "عادي"=1.0)
- angle: "front" | "three_quarter" | "left" | "back" | "right" | "upper" | "face" | null
- gender: "female" | "male" | null
- athleteId: "01".."10" or null
- replyAr: short 1-line Arabic confirmation message
- replyEn: short 1-line English confirmation message
If the user says unrelated chatter with no valid control intent, return all action fields as null and a brief helpful hint in replyAr/replyEn. Return JSON only.`;

const COMMAND_JSON_SCHEMA = {
  type: 'object',
  properties: {
    action: {
      type: ['string', 'null'],
      enum: [
        'start_workout',
        'stop',
        'pause',
        'resume',
        'replay',
        'hide_ui',
        'show_ui',
        'set_view_all',
        null,
      ],
    },
    workout: {
      type: ['string', 'null'],
      enum: ['dumbbell_curl', 'barbell_curl', 'pushup', null],
    },
    reps: { type: ['integer', 'null'] },
    sets: { type: ['integer', 'null'] },
    outfit: {
      type: ['string', 'null'],
      enum: ['kill_bill', 'bruce_lee', 'taekwondo', 'wetsuit', 'base_skin', null],
    },
    applyOutfitToAll: { type: ['boolean', 'null'] },
    speed: { type: ['number', 'null'] },
    angle: {
      type: ['string', 'null'],
      enum: ['front', 'three_quarter', 'left', 'back', 'right', 'upper', 'face', null],
    },
    gender: {
      type: ['string', 'null'],
      enum: ['female', 'male', null],
    },
    athleteId: {
      type: ['string', 'null'],
      enum: ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', null],
    },
    replyAr: { type: 'string' },
    replyEn: { type: 'string' },
  },
  required: ['replyAr', 'replyEn'],
};

function hasRealKey(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed || trimmed.startsWith('MY_')) return false;
  return trimmed.length >= 12;
}

function isSafeHttpsEndpoint(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^169\.254\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getActiveProvider(): VoiceServerProvider {
  if (hasRealKey(process.env.GEMINI_API_KEY)) return 'gemini';
  if (
    hasRealKey(process.env.VOICE_AI_API_KEY) &&
    process.env.VOICE_AI_BASE_URL &&
    isSafeHttpsEndpoint(process.env.VOICE_AI_BASE_URL)
  ) {
    return 'openai_compatible';
  }
  return 'none';
}

function sanitizeParsedCommand(
  raw: Record<string, unknown>,
  rawText: string,
  provider: VoiceServerProvider,
): VoiceCommand | null {
  const cmd: VoiceCommand = {
    rawText,
    replyAr: typeof raw.replyAr === 'string' ? raw.replyAr.slice(0, 140) : 'تم التنفيذ',
    replyEn: typeof raw.replyEn === 'string' ? raw.replyEn.slice(0, 140) : 'Done',
    source: 'ai',
    provider,
  };

  let hasAction = false;
  if (typeof raw.action === 'string' && ALLOWED_ACTIONS.has(raw.action)) {
    cmd.action = raw.action as VoiceCommand['action'];
    hasAction = true;
  }
  if (typeof raw.workout === 'string' && ALLOWED_WORKOUTS.has(raw.workout as WorkoutId)) {
    cmd.workout = raw.workout as WorkoutId;
    cmd.action = 'start_workout';
    hasAction = true;
  }
  if (typeof raw.reps === 'number' && Number.isFinite(raw.reps)) {
    cmd.reps = Math.max(1, Math.min(20, Math.round(raw.reps)));
    hasAction = true;
  }
  if (typeof raw.sets === 'number' && Number.isFinite(raw.sets)) {
    cmd.sets = Math.max(1, Math.min(5, Math.round(raw.sets)));
    hasAction = true;
  }
  if (typeof raw.outfit === 'string' && ALLOWED_OUTFITS.has(raw.outfit as OutfitId)) {
    cmd.outfit = raw.outfit as OutfitId;
    hasAction = true;
  }
  if (raw.applyOutfitToAll === true) {
    cmd.applyOutfitToAll = true;
  }
  if (typeof raw.speed === 'number' && Number.isFinite(raw.speed)) {
    cmd.speed = Math.max(0.5, Math.min(2.0, Math.round(raw.speed * 100) / 100));
    hasAction = true;
  }
  if (typeof raw.angle === 'string' && ALLOWED_ANGLES.has(raw.angle as CameraAngleId)) {
    cmd.angle = raw.angle as CameraAngleId;
    hasAction = true;
  }
  if (typeof raw.gender === 'string' && ALLOWED_GENDERS.has(raw.gender as GenderGroup)) {
    cmd.gender = raw.gender as GenderGroup;
    hasAction = true;
  }
  if (typeof raw.athleteId === 'string' && ALLOWED_ATHLETES.has(raw.athleteId as AthleteId)) {
    cmd.athleteId = raw.athleteId as AthleteId;
    hasAction = true;
  }

  return hasAction ? cmd : null;
}

const geminiClient = hasRealKey(process.env.GEMINI_API_KEY)
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

async function parseWithGemini(text: string): Promise<Record<string, unknown> | null> {
  if (!geminiClient) return null;
  const interaction = await geminiClient.interactions.create({
    model: 'gemini-helium',
    input: text,
    system_instruction: SYSTEM_INSTRUCTION,
    generation_config: { thinking_level: 'minimal' },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: COMMAND_JSON_SCHEMA,
    },
    store: false,
  });
  const jsonStr = interaction.output_text?.trim();
  if (!jsonStr) return null;
  return JSON.parse(jsonStr) as Record<string, unknown>;
}

async function parseWithOpenAiCompatible(text: string): Promise<Record<string, unknown> | null> {
  const apiKey = process.env.VOICE_AI_API_KEY;
  const baseUrl = process.env.VOICE_AI_BASE_URL;
  const model = process.env.VOICE_AI_MODEL || 'gpt-4o-mini';
  if (!hasRealKey(apiKey) || !baseUrl || !isSafeHttpsEndpoint(baseUrl)) return null;

  const endpoint = `${baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_INSTRUCTION },
        { role: 'user', content: text },
      ],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    throw new Error(`Upstream AI provider responded with ${resp.status}`);
  }
  const data = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) return null;
  return JSON.parse(content) as Record<string, unknown>;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/voice-status', (_req, res) => {
    const provider = getActiveProvider();
    res.json({
      aiConfigured: provider !== 'none',
      provider,
    });
  });

  app.post('/api/voice-command', async (req, res) => {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText) {
      res.status(400).json({ error: 'Command text is required' });
      return;
    }
    if (rawText.length > 400) {
      res.status(400).json({ error: 'Command text is too long' });
      return;
    }

    const provider = getActiveProvider();
    if (provider === 'none') {
      res.json({ command: null, provider: 'none', aiConfigured: false });
      return;
    }

    try {
      const parsed =
        provider === 'gemini'
          ? await parseWithGemini(rawText)
          : await parseWithOpenAiCompatible(rawText);
      const sanitized = parsed ? sanitizeParsedCommand(parsed, rawText, provider) : null;
      res.json({
        command: sanitized,
        provider,
        aiConfigured: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI command parsing failed';
      console.error('Voice command AI error:', message);
      res.status(502).json({
        error: 'Could not reach AI command parser; falling back to built-in commands.',
        provider,
        aiConfigured: true,
      });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get(/.*/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NOUB LAB server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
