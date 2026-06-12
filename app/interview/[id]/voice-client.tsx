"use client";

/**
 * EXPERIMENTAL voice-mode interview client (OpenAI Realtime over WebRTC).
 *
 * This path cannot be live-tested in this environment (no API key), so it is
 * written to be clean, defensive, and to fail visibly toward the text-mode
 * fallback rather than hang. It must never break text mode — it is only
 * mounted when ?mode=voice.
 *
 * Flow:
 *  1. POST /api/realtime/token → ephemeral client_secret + model.
 *  2. getUserMedia(audio) → RTCPeerConnection; add mic track; open the
 *     "oai-events" data channel; createOffer → POST SDP to OpenAI's realtime
 *     endpoint with the ephemeral bearer; setRemoteDescription(answer).
 *  3. Data-channel transcript events are persisted via /segment and shown live.
 *  4. End → tear down the peer connection, POST /end, redirect to the session.
 */

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface Line {
  speaker: "moderator" | "participant";
  text: string;
}

type Status = "idle" | "connecting" | "live" | "ending" | "error";

const REALTIME_URL = "https://api.openai.com/v1/realtime";

export function VoiceClient({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const startRef = useRef<number>(0);

  function addLine(speaker: Line["speaker"], text: string) {
    setLines((l) => [...l, { speaker, text }]);
  }

  async function persistSegment(speaker: Line["speaker"], text: string) {
    const now = Date.now() - startRef.current;
    try {
      await fetch(`/api/interview/${sessionId}/segment`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          speaker,
          text,
          tStartMs: Math.max(0, now),
          tEndMs: Math.max(0, now),
        }),
      });
    } catch {
      // Non-fatal: a dropped segment shouldn't kill the live interview.
    }
  }

  function handleEvent(raw: string) {
    let evt: { type?: string; transcript?: string };
    try {
      evt = JSON.parse(raw);
    } catch {
      return;
    }
    if (
      evt.type === "conversation.item.input_audio_transcription.completed" &&
      evt.transcript
    ) {
      addLine("participant", evt.transcript);
      void persistSegment("participant", evt.transcript);
    } else if (evt.type === "response.audio_transcript.done" && evt.transcript) {
      addLine("moderator", evt.transcript);
      void persistSegment("moderator", evt.transcript);
    }
  }

  async function start() {
    setStatus("connecting");
    setError(null);
    try {
      // 1. Ephemeral token.
      const tokenRes = await fetch("/api/realtime/token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const token = (await tokenRes.json()) as {
        client_secret?: { value: string };
        model?: string;
        error?: string;
      };
      if (!tokenRes.ok || !token.client_secret?.value || !token.model) {
        throw new Error(token.error ?? "could not mint a voice session");
      }

      // 2. WebRTC setup.
      startRef.current = Date.now();
      const pc = new RTCPeerConnection();
      pcRef.current = pc;

      const audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      audioRef.current = audioEl;
      pc.ontrack = (e) => {
        audioEl.srcObject = e.streams[0];
      };

      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      micRef.current = mic;
      for (const track of mic.getTracks()) pc.addTrack(track, mic);

      const dc = pc.createDataChannel("oai-events");
      dc.onmessage = (e) => handleEvent(e.data as string);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);

      const sdpRes = await fetch(`${REALTIME_URL}?model=${token.model}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token.client_secret.value}`,
          "Content-Type": "application/sdp",
        },
        body: offer.sdp ?? "",
      });
      if (!sdpRes.ok) {
        throw new Error(`Realtime handshake failed (${sdpRes.status})`);
      }
      const answerSdp = await sdpRes.text();
      await pc.setRemoteDescription({ type: "answer", sdp: answerSdp });

      setStatus("live");
    } catch (e) {
      teardown();
      setStatus("error");
      setError(e instanceof Error ? e.message : "voice setup failed");
    }
  }

  function teardown() {
    pcRef.current?.getSenders().forEach((s) => s.track?.stop());
    pcRef.current?.close();
    pcRef.current = null;
    micRef.current?.getTracks().forEach((t) => t.stop());
    micRef.current = null;
  }

  async function end() {
    setStatus("ending");
    teardown();
    try {
      await fetch(`/api/interview/${sessionId}/end`, { method: "POST" });
    } catch {
      // Transcript is saved; proceed regardless.
    }
    router.push(`/sessions/${sessionId}`);
  }

  return (
    <div>
      <div className="banner banner-info">
        <strong>Experimental:</strong> voice mode uses the OpenAI Realtime API
        and needs a microphone and a configured API key. If it doesn&apos;t
        connect,{" "}
        <a href={`/interview/${sessionId}`}>switch to the text interview</a>.
      </div>

      {status === "idle" || status === "error" ? (
        <div className="row">
          <button className="btn-primary" onClick={() => void start()}>
            Start voice interview
          </button>
        </div>
      ) : null}

      {status === "connecting" ? <p className="muted">Connecting…</p> : null}

      {error ? (
        <div className="banner banner-error">
          {error} —{" "}
          <a href={`/interview/${sessionId}`}>try the text interview instead</a>
          .
        </div>
      ) : null}

      {status === "live" || status === "ending" ? (
        <div className="row" style={{ marginTop: 12 }}>
          <span className="badge badge-in_progress">● live</span>
          <button disabled={status === "ending"} onClick={() => void end()}>
            End interview
          </button>
        </div>
      ) : null}

      <div className="chat" style={{ marginTop: 18 }}>
        {lines.map((l, i) => (
          <div key={i} className={`bubble bubble-${l.speaker}`}>
            {l.text}
          </div>
        ))}
      </div>
    </div>
  );
}
