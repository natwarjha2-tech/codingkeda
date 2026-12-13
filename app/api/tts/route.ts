import { NextRequest } from "next/server";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { isTtsConfigured, synthesizeSpeech } from "@/app/lib/tts";

/**
 * POST /api/tts
 * Body: { text: string }
 *
 * Text-to-speech for Codo's voice. The synthesis logic (ElevenLabs first,
 * Google Cloud TTS fallback, in-memory cache) lives in app/lib/tts.ts.
 * Returns base64 MP3 which the client plays as a data: URL. If no voice
 * provider is configured, returns 503 and the client falls back to the
 * browser's built-in voice.
 */
export async function POST(req: NextRequest) {
  try {
    const { error } = requireAuth(req);
    if (error) return error;

    if (!isTtsConfigured()) {
      // Neither voice provider configured — client uses browser voice fallback.
      return apiError(503, "TTS not configured.");
    }

    const { text } = await req.json();
    const clean = (text || "").toString().trim();
    if (!clean) return apiError(400, "text is required.");

    const result = await synthesizeSpeech(clean);
    if (!result) return apiError(502, "TTS generation failed.");

    return apiSuccess({ audio: result.audio, voice: result.voice, cached: false });
  } catch {
    return apiError(500, "Internal server error.");
  }
}
