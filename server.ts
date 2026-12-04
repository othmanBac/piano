import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Cloud configuration check (never exposes secrets)
  app.get('/api/cloud/status', (_req, res) => {
    const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);
    res.json({
      configured,
      provider: configured ? 'Supabase' : 'Local Studio Storage',
      message: configured
        ? 'Cloud synchronization is configured.'
        : 'Projects and presets are saved locally in your browser. Configure SUPABASE_URL and SUPABASE_ANON_KEY on the server to enable cloud synchronization.',
    });
  });

  // Real Gemini Music AI Composition & Theory Assistant
  app.post('/api/ai/compose', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets to enable AI composition features.',
      });
      return;
    }

    const body = req.body as {
      mode?: string;
      key?: string;
      scale?: string;
      style?: string;
      tempo?: number;
      bars?: number;
      playedNotes?: number[];
      prompt?: string;
    };

    const mode = body.mode || 'melody';
    const musicalKey = body.key || 'C';
    const scale = body.scale || 'Major';
    const style = body.style || 'Cinematic Piano';
    const tempo = Math.max(40, Math.min(200, Number(body.tempo || 100)));
    const bars = Math.max(2, Math.min(8, Number(body.bars || 4)));
    const playedNotes = Array.isArray(body.playedNotes) ? body.playedNotes.slice(0, 32) : [];
    const customPrompt = (body.prompt || '').slice(0, 400);

    const systemInstruction = `You are a master classical, jazz, and film-score pianist and music producer.
Always output strictly valid, musically coherent MIDI note events within standard 88-key piano range (MIDI 21 to 108).
Middle C is MIDI 60. Right-hand melodies typically sit in MIDI 60-84; left-hand bass/chords in MIDI 36-59.
For drum rhythm mode, map percussion to pitch classes C..B around MIDI 48-59 (48=Kick, 50=Snare, 54=Closed Hi-Hat, 56=Open Hi-Hat, 53=Tom, 58=Crash).
Keep total events musical, rhythmic, and aligned to 4/4 beats starting at beat 0.`;

    const userPrompt = `Task mode: ${mode}
Key: ${musicalKey} ${scale}
Genre / Style: ${style}
Tempo: ${tempo} BPM
Length: ${bars} bars (${bars * 4} beats)
${playedNotes.length > 0 ? `User's played MIDI notes to build upon / harmonize: [${playedNotes.join(', ')}]` : ''}
${customPrompt ? `User direction: ${customPrompt}` : ''}

Produce:
1. A musical title and brief 1-2 sentence producer explanation/suggestion.
2. Suggested chord symbols for the progression.
3. Exact MIDI note events (midi 21..108, startBeat 0..${bars * 4 - 0.25}, durationBeats 0.25..4, velocity 0.3..0.95, hand "right" or "left").
4. Recommended instrument voice from: grand, upright, electric, rhodes, synth, organ, strings, ambient, drums.`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              explanation: { type: Type.STRING },
              recommendedVoice: { type: Type.STRING },
              chords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              nextSuggestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              events: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    midi: { type: Type.INTEGER },
                    startBeat: { type: Type.NUMBER },
                    durationBeats: { type: Type.NUMBER },
                    velocity: { type: Type.NUMBER },
                    hand: { type: Type.STRING },
                  },
                  required: ['midi', 'startBeat', 'durationBeats', 'velocity', 'hand'],
                },
              },
            },
            required: ['title', 'explanation', 'recommendedVoice', 'chords', 'nextSuggestions', 'events'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gemini AI composition request failed.';
      res.status(502).json({ error: message });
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
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nocturne Grand server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
