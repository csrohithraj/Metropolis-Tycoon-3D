import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import dotenv from 'dotenv';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Dedicated module-scope v1beta client for Gemini Live API (gemini-4-live-translate)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const SUPPORTED_TARGET_LANGUAGES = new Set([
  'en', 'es', 'fr', 'de', 'it', 'pt', 'ja', 'ko', 'zh', 'hi', 'ar', 'ru', 'nl', 'pl', 'sv', 'tr', 'vi', 'th', 'id',
]);

const PRESET_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr', 'Aoede', 'Leda', 'Orus']);

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      liveTranslateConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  const server = http.createServer(app);

  // WebSocket bridge for real-time speech-to-speech translation using gemini-4-live-translate
  const wss = new WebSocketServer({ server, path: '/ws/live-translate' });

  wss.on('connection', (clientWs: WebSocket, req) => {
    const reqUrl = new URL(req.url || '/ws/live-translate', `http://${req.headers.host || 'localhost'}`);
    const rawLang = (reqUrl.searchParams.get('target') || 'es').toLowerCase();
    const targetLanguageCode = SUPPORTED_TARGET_LANGUAGES.has(rawLang) ? rawLang : 'es';
    const rawVoice = reqUrl.searchParams.get('voice') || '';
    const presetVoice = PRESET_VOICES.has(rawVoice) ? rawVoice : '';

    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message: 'GEMINI_API_KEY is not configured on the server.',
        })
      );
      clientWs.close();
      return;
    }

    let closed = false;
    let activeSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const sessionPromise = liveAi.live
      .connect({
        model: 'gemini-4-live-translate',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
          ...(presetVoice
            ? {
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: presetVoice },
                  },
                },
              }
            : {}),
        },
        callbacks: {
          onopen: () => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'ready', targetLanguageCode }));
            }
          },
          onmessage: (message: LiveServerMessage) => {
            if (closed || clientWs.readyState !== WebSocket.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'inputTranscript',
                  text: content.inputTranscription.text,
                })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'outputTranscript',
                  text: content.outputTranscription.text,
                })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(
                  JSON.stringify({
                    type: 'audio',
                    audio: part.inlineData.data,
                  })
                );
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ type: 'interrupted' }));
            }
          },
          onerror: (err) => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  message: err?.message || 'Live translation connection error.',
                })
              );
            }
          },
          onclose: () => {
            if (!closed && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(JSON.stringify({ type: 'closed' }));
              clientWs.close();
            }
          },
        },
      })
      .then((session) => {
        activeSession = session;
        return session;
      })
      .catch((err: unknown) => {
        if (!closed && clientWs.readyState === WebSocket.OPEN) {
          clientWs.send(
            JSON.stringify({
              type: 'error',
              message: err instanceof Error ? err.message : 'Unable to start live translation session.',
            })
          );
          clientWs.close();
        }
        return null;
      });

    clientWs.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString()) as { audio?: string; type?: string };
        if (parsed.type === 'ping') {
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'pong' }));
          }
          return;
        }
        if (typeof parsed.audio === 'string' && parsed.audio.length > 0) {
          sessionPromise.then((session) => {
            if (!closed && session) {
              session.sendRealtimeInput({
                audio: { data: parsed.audio!, mimeType: 'audio/pcm;rate=16000' },
              });
            }
          });
        }
      } catch {
        // Ignore malformed client frames
      }
    });

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (activeSession) {
        try {
          activeSession.close();
        } catch {
          // Ignore close errors
        }
        activeSession = null;
      } else {
        sessionPromise.then((session) => {
          if (session) {
            try {
              session.close();
            } catch {
              // Ignore close errors
            }
          }
        });
      }
    };

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Metropolis Tycoon 3D server running at http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
