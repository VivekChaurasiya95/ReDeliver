"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, Square, Volume2 } from "lucide-react";
import { opsApi } from "@/lib/api";
import { getLanguageLocale, VOICE_LANGUAGES } from "@/lib/workflow";

export async function playVoiceReply(options: {
  audio_base64?: string | null;
  mime_type?: string | null;
  text: string;
  language?: string | null;
}) {
  if (options.audio_base64) {
    try {
      const audio = new Audio(
        `data:${options.mime_type || "audio/mpeg"};base64,${options.audio_base64}`
      );
      await audio.play();
      return;
    } catch {
      // Fallback to browser SpeechSynthesis below
    }
  }

  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(options.text);
    utterance.lang = getLanguageLocale(options.language || "en");
    window.speechSynthesis.speak(utterance);
  }
}

export function SpeakMessageButton({
  text,
  language,
  className = "",
}: {
  text: string;
  language?: string | null;
  className?: string;
}) {
  const [loading, setLoading] = useState(false);

  async function handleSpeak() {
    if (loading || !text.trim()) return;
    setLoading(true);
    try {
      const res = await opsApi.synthesizeVoice(text, language || "en");
      await playVoiceReply({
        audio_base64: res.audio_base64,
        mime_type: res.mime_type,
        text,
        language: res.language || language,
      });
    } catch {
      await playVoiceReply({ text, language });
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      onClick={handleSpeak}
      title="Listen to voice"
      aria-label="Listen to voice"
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium opacity-80 transition hover:opacity-100 ${className}`}
    >
      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : <Volume2 className="h-3 w-3" />}
      <span>Listen</span>
    </button>
  );
}

interface VoiceRecorderButtonProps {
  disabled?: boolean;
  busy?: boolean;
  languageHint?: string;
  onLanguageHintChange?: (lang: string) => void;
  showLanguageSelect?: boolean;
  onRecorded: (payload: { blob: Blob | null; transcript: string; languageHint: string }) => Promise<void> | void;
}

export function VoiceRecorderButton({
  disabled = false,
  busy = false,
  languageHint = "",
  onLanguageHintChange,
  showLanguageSelect = true,
  onRecorded,
}: VoiceRecorderButtonProps) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const transcriptRef = useRef<string>("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function startRecording() {
    if (disabled || busy || recording) return;
    setSpeechError(null);
    transcriptRef.current = "";
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        // Allow SpeechRecognition a brief moment to flush final results
        await new Promise((resolve) => setTimeout(resolve, 250));
        const blob = chunksRef.current.length
          ? new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" })
          : null;
        await onRecorded({
          blob,
          transcript: transcriptRef.current.trim(),
          languageHint,
        });
      };

      // Optional browser SpeechRecognition for instant fallback transcript
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.continuous = true;
          rec.interimResults = true;
          if (languageHint) rec.lang = getLanguageLocale(languageHint);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          rec.onresult = (event: any) => {
            let text = "";
            for (let i = 0; i < event.results.length; i++) {
              text += event.results[i][0].transcript + " ";
            }
            transcriptRef.current = text.trim();
          };
          rec.start();
          recognitionRef.current = rec;
        } catch {
          // Ignore if SpeechRecognition cannot start alongside MediaRecorder
        }
      }

      recorder.start();
      setRecording(true);
      setSeconds(0);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setSpeechError("Microphone permission denied or unavailable.");
    }
  }

  function stopRecording() {
    if (!recording) return;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    mediaRecorderRef.current?.stop();
    setRecording(false);
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {showLanguageSelect && onLanguageHintChange && (
        <select
          value={languageHint}
          onChange={(e) => onLanguageHintChange(e.target.value)}
          disabled={disabled || recording || busy}
          aria-label="Voice language"
          title="Voice language (auto-detected or manual)"
          className="h-9 rounded-lg border border-line bg-card px-2 text-[11px] font-medium text-ink-secondary focus:outline-none"
        >
          <option value="">Auto language</option>
          {VOICE_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.label}
            </option>
          ))}
        </select>
      )}
      <button
        type="button"
        disabled={disabled || busy}
        onClick={recording ? stopRecording : startRecording}
        title={recording ? "Stop & send voice" : "Record voice message"}
        className={`focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition ${
          recording
            ? "border-danger-border bg-danger-bg text-danger-text animate-pulse"
            : "border-line bg-card text-ink-secondary hover:border-line-strong hover:bg-hover"
        } disabled:cursor-not-allowed disabled:opacity-50`}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : recording ? (
          <Square className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Mic className="h-3.5 w-3.5" />
        )}
        <span>{recording ? `Stop (${seconds}s)` : busy ? "Processing..." : "Voice"}</span>
      </button>
      {speechError && <span className="text-[11px] text-danger-text">{speechError}</span>}
    </div>
  );
}
