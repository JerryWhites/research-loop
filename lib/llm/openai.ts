import OpenAI from "openai";
import { requireEnv, config } from "@/lib/env";

let client: OpenAI | null = null;
function getOpenAI(): OpenAI {
  if (!client) client = new OpenAI({ apiKey: requireEnv("OPENAI_API_KEY") });
  return client;
}

/** Embed a batch of texts. Returns one vector per input, order preserved. */
export async function embed(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  const res = await getOpenAI().embeddings.create({
    model: config.embedModel(),
    input: texts,
  });
  return res.data.map((d) => d.embedding as number[]);
}

export async function embedOne(text: string): Promise<number[]> {
  const [v] = await embed([text]);
  return v;
}

/**
 * Mint an ephemeral Realtime API token. The browser uses this to open a
 * WebRTC session directly with OpenAI without ever seeing our API key.
 * Returns the raw client_secret payload from the Realtime sessions endpoint.
 */
export async function mintRealtimeSession(instructions: string): Promise<{
  client_secret: { value: string; expires_at: number };
  model: string;
}> {
  const model = config.realtimeModel();
  const res = await fetch("https://api.openai.com/v1/realtime/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${requireEnv("OPENAI_API_KEY")}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      voice: "alloy",
      modalities: ["audio", "text"],
      instructions,
      input_audio_transcription: { model: "whisper-1" },
    }),
  });
  if (!res.ok) {
    throw new Error(
      `Realtime session mint failed: ${res.status} ${await res.text()}`,
    );
  }
  const json = (await res.json()) as {
    client_secret: { value: string; expires_at: number };
  };
  return { ...json, model };
}
