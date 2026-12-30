"use client";
import { useEffect, useRef, useState } from "react";
import {
  Mic,
  Pause,
  Play,
  Square,
  Send,
  Trash2,
  LoaderCircle,
} from "lucide-react";
import "./voice.css";
export type Voice = {
  audio: Blob;
  text: string;
  input: number;
  output: number;
  cost: number | null;
};

function audioDB(key: string, action: "get" | "delete" | "put", blob?: Blob) {
  return new Promise<Blob | undefined>((resolve, reject) => {
    const req = indexedDB.open("compass-voices", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("clips");
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result,
        tx = db.transaction(
          "clips",
          action === "get" ? "readonly" : "readwrite",
        ),
        table = tx.objectStore("clips");
      const result =
        action === "get"
          ? table.get(key)
          : action === "delete"
            ? table.delete(key)
            : table.put(blob, key);
      tx.oncomplete = () => {
        db.close();
        resolve(result.result as Blob | undefined);
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}
export const storeAudio = (key: string, audio: Blob) =>
  audioDB(key, "put", audio);
export const removeAudio = (key: string) =>
  audioDB(key, "delete").catch(() => undefined);
function Player({ clip }: { clip: Blob }) {
  const [src, set] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(clip);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [clip]);
  return src ? (
    <audio controls preload="metadata" src={src} aria-label="Voice message" />
  ) : null;
}
export function VoiceBubble({ audioKey }: { audioKey: string }) {
  const [blob, set] = useState<Blob>();
  useEffect(() => {
    let alive = true;
    audioDB(audioKey, "get")
      .then((data) => {
        if (alive) set(data);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [audioKey]);
  return blob ? <Player clip={blob} /> : <Mic size={16} />;
}

// Convert browser-specific MediaRecorder formats to 16 kHz mono PCM.
async function wav(clip: Blob) {
  const context = new OfflineAudioContext(1, 1, 16000);
  const data = await context.decodeAudioData(await clip.arrayBuffer());
  const samples = data.getChannelData(0);
  const buffer = new ArrayBuffer(44 + samples.length * 2),
    v = new DataView(buffer);
  const str = (n: number, s: string) =>
    [...s].forEach((c, i) => v.setUint8(n + i, c.charCodeAt(0)));
  const u32 = (n: number, x: number) => v.setUint32(n, x, true);
  str(0, "RIFF");
  u32(4, buffer.byteLength - 8);
  str(8, "WAVEfmt ");
  u32(16, 16);
  u32(20, 65537);
  u32(24, 16000);
  u32(28, 32000);
  u32(32, 1048578);
  str(36, "data");
  u32(40, samples.length * 2);
  for (let i = 0; i < samples.length; i++)
    v.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return buffer;
}

type Stage = "idle" | "request" | "record" | "paused" | "preview" | "sending";
export function Recorder({
  onActive,
  onSend,
  busy,
}: {
  onActive: (active: boolean) => void;
  onSend: (voice: Voice) => void;
  busy: boolean;
}) {
  const [stage, setStage] = useState<Stage>("idle");
  const [error, fail] = useState("");
  const [elapsed, tick] = useState(0);
  const [clip, preview] = useState<Blob>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const epoch = useRef(0);
  const timer = useRef(0);
  const sound = useRef<AudioContext | null>(null);
  const cancel = useRef<AbortController | null>(null);
  const press = useRef<{ x: number; time: number } | null>(null);
  function release() {
    window.clearInterval(timer.current);
    const r = rec.current;
    if (r) {
      r.onstop = null;
      if (r.state !== "inactive") r.stop();
      r.stream.getTracks().forEach((t) => t.stop());
    }
    rec.current = null;
    if (sound.current) void sound.current.close();
    sound.current = null;
  }
  function cleanup() {
    epoch.current++;
    cancel.current?.abort();
    release();
    press.current = null;
  }
  useEffect(() => () => cleanup(), []);
  function reset() {
    cleanup();
    setStage("idle");
    preview(undefined);
    fail("");
    tick(0);
    onActive(false);
  }
  useEffect(() => {
    if (stage === "idle") return;
    function stop() {
      if (document.hidden && rec.current?.state === "recording") finish();
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape" && stage !== "sending") reset();
    }
    document.addEventListener("visibilitychange", stop);
    window.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("visibilitychange", stop);
      window.removeEventListener("keydown", escape);
    };
  }, [stage]);
  async function start() {
    const id = ++epoch.current;
    onActive(true);
    setStage("request");
    fail("");
    let stream: MediaStream | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (epoch.current !== id) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = new MediaRecorder(stream);
      rec.current = r;
      const parts: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      r.onstop = () => {
        if (epoch.current !== id) return;
        release();
        preview(new Blob(parts, { type: r.mimeType }));
        setStage("preview");
      };
      r.onerror = () => {
        reset();
        fail("Recording interrupted. Try again.");
      };
      const ctx = new AudioContext();
      sound.current = ctx;
      const analyser = ctx.createAnalyser();
      ctx.createMediaStreamSource(stream).connect(analyser);
      const levels = new Uint8Array(analyser.frequencyBinCount);
      const bars: number[] = [];
      let ms = 0,
        last = performance.now();
      r.start(250);
      setStage("record");
      timer.current = window.setInterval(() => {
        const now = performance.now(),
          dt = now - last;
        last = now;
        if (r.state !== "recording") return;
        ms += dt;
        tick(Math.floor(ms / 1000));
        if (ms >= 60000) {
          finish();
          return;
        }
        analyser.getByteTimeDomainData(levels);
        bars.push(
          Math.min(31, Math.max(3, Math.max(...levels) - Math.min(...levels))),
        );
        if (bars.length > 54) bars.shift();
        const pen = canvas.current?.getContext("2d");
        if (pen) {
          pen.clearRect(0, 0, 216, 32);
          pen.fillStyle = "#15846c";
          bars.forEach((h, i) => pen.fillRect(i * 4, 16 - h / 2, 2, h));
        }
      }, 80);
    } catch (e) {
      stream?.getTracks().forEach((t) => t.stop());
      if (epoch.current === id) {
        reset();
        fail(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Microphone blocked. Allow microphone access for this site to record."
            : "Microphone unavailable. Use HTTPS or localhost and check your input device.",
        );
      }
    }
  }
  function finish() {
    const r = rec.current;
    if (r && r.state !== "inactive") r.stop();
  }
  function pause() {
    const r = rec.current;
    if (r?.state === "paused") {
      r.resume();
      setStage("record");
    } else if (r?.state === "recording") {
      r.pause();
      setStage("paused");
    }
  }
  async function send() {
    if (!clip) return;
    const id = epoch.current;
    setStage("sending");
    fail("");
    try {
      const controller = new AbortController();
      cancel.current = controller;
      const body = await wav(clip);
      if (epoch.current !== id) return;
      const res = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "audio/wav", "x-compass-voice": "1" },
        body,
        signal: controller.signal,
      });
      const reply = await res.json();
      if (epoch.current !== id) return;
      if (!res.ok || !reply.text) {
        setStage("preview");
        fail(reply.detail || "No speech detected. Please record again.");
        return;
      }
      reset();
      onSend({ ...reply, audio: clip });
    } catch {
      if (epoch.current === id) {
        setStage("preview");
        fail("Couldn’t transcribe. Retry or record again.");
      }
    }
  }
  return (
    <>
      {error && (
        <div className="voiceError" role="alert">
          {error}
        </div>
      )}
      <button
        type="button"
        className="send mic"
        hidden={stage !== "idle"}
        title="Tap to record or hold to speak"
        aria-label="Record voice message"
        disabled={busy}
        onPointerDown={(e) => {
          if (e.button !== 0 || busy) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          press.current = { x: e.clientX, time: performance.now() };
          void start();
        }}
        onPointerUp={(e) => {
          const hold = press.current;
          press.current = null;
          if (!hold) return;
          if (hold.x - e.clientX > 65) reset();
          else if (performance.now() - hold.time > 450) finish();
        }}
        onPointerCancel={() => {
          if (press.current) reset();
        }}
        onClick={(e) => {
          if (e.detail === 0 && stage === "idle") void start();
        }}
      >
        <Mic size={23} />
      </button>
      {stage !== "idle" && (
        <div className="recorder">
          <div className="recLine">
            <button
              type="button"
              aria-label="Discard recording"
              onClick={reset}
              disabled={stage === "sending"}
            >
              <Trash2 />
            </button>
            {stage === "request" ? (
              <span>Waiting for microphone…</span>
            ) : stage === "sending" ? (
              <span role="status">
                <LoaderCircle className="spin" />
                Transcribing…
              </span>
            ) : stage === "preview" && clip ? (
              <>
                <Player clip={clip} />
                <button
                  className="send"
                  type="button"
                  aria-label="Send voice message"
                  onClick={send}
                >
                  <Send size={20} />
                </button>
              </>
            ) : (
              <>
                <span className="recTime">
                  <i />0{Math.floor(elapsed / 60)}:
                  {String(elapsed % 60).padStart(2, "0")}
                </span>
                <canvas ref={canvas} width="216" height="32" />
                <button
                  type="button"
                  aria-label={
                    stage === "paused" ? "Resume recording" : "Pause recording"
                  }
                  onClick={pause}
                >
                  {stage === "paused" ? <Play /> : <Pause />}
                </button>
                <button
                  type="button"
                  className="stopVoice"
                  aria-label="Stop and preview"
                  onClick={finish}
                >
                  <Square fill="currentColor" size={17} />
                </button>
              </>
            )}
          </div>
          <div className="recHint">
            {stage === "preview"
              ? "Send to Gemini for transcription · Audio saved in this browser"
              : stage === "sending"
                ? "Processing your voice message"
                : stage === "paused"
                  ? "Paused · Resume or stop to preview"
                  : "Up to 60 seconds · Stop to preview"}
          </div>
        </div>
      )}
    </>
  );
}
