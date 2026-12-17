"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowUp,
  ArrowUpRight,
  BriefcaseBusiness,
  ChartLine,
  Check,
  CircleAlert,
  Copy,
  History as HistoryIcon,
  IdCard,
  Info,
  Keyboard,
  Mail,
  Mic,
  Plus,
  Search,
  ShieldCheck,
  Square,
  Volume2,
} from "lucide-react";
import type { Row } from "@/features/placement/lib/types";
import {
  MAX_PROFILE_LINKS,
  parseBulkEmail,
  parseDocumentLink,
  type DocumentLink,
  parseEmailSuggestion,
  parseProfileLink,
  speakable,
  sentences,
  type EmailSuggestion,
  type ProfileLink,
} from "@/features/assistant/lib/protocol";
import { pickVoice } from "@/shared/speech/voice";
import { interruptStreaming, streamError } from "@/features/assistant/lib/turns";
import { Answer } from "./friday/Answer";
import { History } from "./friday/History";
import { EmailDraft } from "./friday/EmailDraft";
import { BulkEmail } from "./friday/BulkEmail";
import { DocumentCard } from "./friday/DocumentCard";

type Turn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  state: "streaming" | "complete" | "interrupted";
  at: number | null;
  durationMs?: number;
  tokens?: number | null;
  // Student profiles resolved by the server's tools during this turn. They
  // arrive as profile_link events and are not stored with the saved text, so
  // a reloaded conversation shows the answer without these buttons.
  links?: ProfileLink[];
  // Emails FRIDAY prepared this turn (latest per student). They only fill the
  // Draft email panel; the officer reviews and confirms before anything sends.
  emails?: EmailSuggestion[];
  // Bulk emails FRIDAY prepared (or that are still sending) this turn. Each
  // panel loads its campaign from the server; nothing sends without a click.
  bulk?: string[];
  documents?: DocumentLink[];
  // Set when the answer finished but the server could not store it.
  unsaved?: string;
};

type Capabilities = {
  chat: boolean;
  model: string;
  provider: string;
  serverSpeechToText: boolean;
  serverTextToSpeech: boolean;
};

// Only shown when the underlying operation is actually running.
const STATE_LABEL: Record<string, string> = {
  ready: "Ready",
  listening: "Listening",
  transcribing: "Transcribing",
  preparing: "Preparing answer",
  retrieving: "Retrieving campus information",
  responding: "Responding",
  speaking: "Speaking",
  stopped: "Stopped",
  interrupted: "Connection interrupted",
};

const BARS = 28;

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onend: (() => void) | null;
};

function recognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return typeof ctor === "function"
    ? (ctor as new () => SpeechRecognitionLike)
    : null;
}

function starters(batch: string | null) {
  const b = batch ? `Batch ${batch}` : "the current batch";
  return [
    {
      label: `Check placement eligibility for ${b}`,
      prompt: `How many students in ${b} are placement eligible, by branch?`,
      Icon: ShieldCheck,
    },
    {
      label: `Summarize the academic profile of ${b}`,
      prompt: `Summarize the academic profile of ${b}.`,
      Icon: ChartLine,
    },
    {
      label: "See scheduled recruitment drives",
      prompt: "Which placement drives are currently scheduled?",
      Icon: BriefcaseBusiness,
    },
    {
      label: "Find a student by name or USN",
      prompt: "Help me find a student by name or USN.",
      Icon: Search,
    },
  ];
}

/**
 * The chat message that asks FRIDAY to rewrite a prepared email. It carries the
 * current draft (bounded to the 1,000-character message limit) so the model
 * edits what the officer sees rather than starting over.
 */
function refineRequest(student: ProfileLink, instruction: string, current: { subject: string; body: string }) {
  const head = `Refine the email draft to ${student.name} (${student.usn}). Change requested: ${instruction.trim().slice(0, 300)}
Current subject: ${current.subject}
Current message:
`;
  const room = Math.max(0, 990 - head.length);
  const body = current.body.length > room ? `${current.body.slice(0, Math.max(0, room - 1))}…` : current.body;
  return head + body;
}

export function FridayChat({
  initialHistory,
  initialCapabilities,
  focusBatch,
}: {
  initialHistory: Row[];
  initialCapabilities: Capabilities;
  focusBatch: string | null;
}) {
  const [history, setHistory] = useState(initialHistory);
  const [conversation, setConversation] = useState<string>();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [state, setState] = useState<string>("ready");
  const [toolNote, setToolNote] = useState("");
  const [error, setError] = useState("");
  const [announce, setAnnounce] = useState("");
  const [busy, setBusy] = useState(false);
  const [voiceOut, setVoiceOut] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceFlow, setVoiceFlow] = useState(false);
  const [inputLabel, setInputLabel] = useState("");
  const [speaking, setSpeaking] = useState(false);
  // One email composer at a time, attached to the answer it was opened from.
  const [emailFor, setEmailFor] = useState<{ turn: string; student: ProfileLink; draft?: EmailSuggestion }>();
  const [copied, setCopied] = useState<string>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const caps = initialCapabilities;

  const abort = useRef<AbortController | null>(null);
  const recognition = useRef<SpeechRecognitionLike | null>(null);
  const media = useRef<MediaStream | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const raf = useRef<number | null>(null);
  const bars = useRef<HTMLSpanElement>(null);
  const elapsed = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  // Guards against a late stream landing in a different conversation.
  const turnToken = useRef(0);
  const logEnd = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLDivElement>(null);
  // Follow new text only while the officer is at the bottom, so reading an
  // earlier answer during a stream is never interrupted.
  const stick = useRef(true);
  const lastTop = useRef(0);
  // Each spoken answer gets a generation; callbacks from cancelled speech
  // (browsers fire onerror on cancel) are ignored.
  const speechGen = useRef(0);
  // Held across the microphone permission prompt so a second click cannot
  // open a second stream.
  const micStarting = useRef(false);

  // Speech support can only be known in the browser, so it is detected after
  // mount. Detecting it during render made the server HTML differ from the
  // first client render and caused a hydration error.
  const [speech, setSpeech] = useState<{ stt: boolean; tts: boolean } | null>(
    null,
  );
  useEffect(() => {
    setSpeech({ stt: !!recognitionCtor(), tts: "speechSynthesis" in window });
  }, []);
  const sttAvailable = speech?.stt ?? false;
  const ttsAvailable = speech?.tts ?? false;

  /** Silence playback without ending the voice flow (used before a send). */
  const cancelSpeech = useCallback(() => {
    speechGen.current++;
    if (typeof window !== "undefined" && "speechSynthesis" in window)
      window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  /** Stop speaking: the spoken exchange is over, so the voice flow ends too. */
  const stopAudio = useCallback(() => {
    cancelSpeech();
    setVoiceFlow(false);
  }, [cancelSpeech]);

  const releaseMic = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    recognition.current?.abort();
    recognition.current = null;
    media.current?.getTracks().forEach((t) => t.stop());
    media.current = null;
    void audioCtx.current?.close().catch(() => {});
    audioCtx.current = null;
    setListening(false);
  }, []);

  useEffect(
    () => () => {
      abort.current?.abort();
      releaseMic();
      if (typeof window !== "undefined" && "speechSynthesis" in window)
        window.speechSynthesis.cancel();
    },
    [releaseMic],
  );

  // Follow the full scroll region, including its breathing room below replies.
  // The page itself only scrolls on smaller screens.
  useEffect(() => {
    if (!stick.current || !turns.length) return;
    if (window.matchMedia("(min-width: 1001px)").matches && main.current) {
      main.current.scrollTop = main.current.scrollHeight;
    } else {
      logEnd.current?.scrollIntoView({ block: "end" });
    }
  }, [turns, listening, busy]);

  useEffect(() => {
    if (!draft && input.current) input.current.style.height = "auto";
  }, [draft]);

  /**
   * Speak an answer. `force` is used by Replay, which must work even when
   * automatic spoken replies are switched off. Reading the toggle from state
   * here was a bug: setVoiceOut(true) had not applied yet, so Replay did
   * nothing.
   */
  function speak(text: string, force = false) {
    if ((!voiceOut && !force) || !ttsAvailable) return;
    const body = speakable(text);
    if (!body) return;
    window.speechSynthesis.cancel();
    const gen = ++speechGen.current;
    const live = () => gen === speechGen.current;
    // Queue complete sentences so playback stays in order.
    const parts = sentences(body);
    // Shared choice: a British voice, preferring natural/neural ones.
    const british = pickVoice("en-GB");
    parts.forEach((sentence, i) => {
      const u = new SpeechSynthesisUtterance(sentence.trim());
      if (british) u.voice = british;
      u.rate = 0.98;
      u.pitch = 1;
      if (i === 0) u.onstart = () => {
        if (live()) setSpeaking(true);
      };
      const finish = () => {
        if (!live()) return;
        setSpeaking(false);
        setVoiceFlow(false);
      };
      if (i === parts.length - 1) {
        u.onend = finish;
        u.onerror = finish;
      }
      window.speechSynthesis.speak(u);
    });
  }

  async function startListening() {
    if (micStarting.current || recognition.current || media.current) return;
    setError("");
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setError(
        "This browser does not provide speech recognition. Type your question instead.",
      );
      return;
    }
    // The microphone must never pick up the assistant's own playback.
    cancelSpeech();
    let stream: MediaStream;
    micStarting.current = true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      setError(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Microphone permission was declined. Type your question instead."
          : "No microphone is available. Type your question instead.",
      );
      return;
    } finally {
      micStarting.current = false;
    }
    media.current = stream;
    setInputLabel(stream.getAudioTracks()[0]?.label ?? "");

    const started = performance.now();
    // The level bars and the timer are written straight to the DOM from the
    // real input signal, so they cost no React renders and show nothing that
    // the microphone did not actually hear.
    try {
      const ctx = new AudioContext();
      audioCtx.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.6;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const freq = new Uint8Array(analyser.frequencyBinCount);
      let shownSecond = -1;
      const tick = () => {
        analyser.getByteFrequencyData(freq);
        const spans = bars.current?.children;
        if (spans) {
          // Speech energy sits in the lower bins; spread them across the bars.
          const usable = Math.floor(freq.length * 0.6);
          for (let b = 0; b < spans.length; b++) {
            const from = Math.floor((b / spans.length) * usable);
            const to = Math.max(
              from + 1,
              Math.floor(((b + 1) / spans.length) * usable),
            );
            let sum = 0;
            for (let k = from; k < to; k++) sum += freq[k];
            const v = sum / (to - from) / 255;
            (spans[b] as HTMLElement).style.transform =
              `scaleY(${(0.06 + v * 0.94).toFixed(3)})`;
          }
        }
        const secs = Math.floor((performance.now() - started) / 1000);
        if (secs !== shownSecond && elapsed.current) {
          shownSecond = secs;
          elapsed.current.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
        }
        raf.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // A missing AudioContext only costs the meter, not recognition.
    }

    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.continuous = false;
    rec.interimResults = true;
    rec.onresult = (event: unknown) => {
      const e = event as {
        results: ArrayLike<ArrayLike<{ transcript: string }>>;
      };
      let text = "";
      for (let i = 0; i < e.results.length; i++)
        text += e.results[i][0]?.transcript ?? "";
      setState("transcribing");
      setDraft(text.trim());
    };
    rec.onerror = (event: unknown) => {
      const e = event as { error?: string };
      if (e.error !== "aborted")
        setError(
          e.error === "no-speech"
            ? "No speech was detected. Try again or type the question."
            : "Speech recognition stopped unexpectedly. Type your question instead.",
        );
      releaseMic();
      setState("ready");
    };
    rec.onend = () => {
      releaseMic();
      setState((s) =>
        s === "transcribing" || s === "listening" ? "ready" : s,
      );
      // The transcript stays in the box for review; nothing is sent until the
      // officer chooses to send it.
      input.current?.focus();
    };
    recognition.current = rec;
    setVoiceFlow(true);
    setListening(true);
    setState("listening");
    rec.start();
  }

  function stopListening() {
    recognition.current?.stop();
    releaseMic();
    setState("ready");
  }

  const cancelListening = useCallback(() => {
    releaseMic();
    setDraft("");
    setVoiceFlow(false);
    setState("ready");
  }, [releaseMic]);

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancelListening();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [listening, cancelListening]);

  function stopGenerating() {
    abort.current?.abort();
    abort.current = null;
    setBusy(false);
    setState("stopped");
    setToolNote("");
    setTurns(interruptStreaming);
  }

  function patchTurn(id: string, patch: (t: Turn) => Turn) {
    setTurns((all) => all.map((x) => (x.id === id ? patch(x) : x)));
  }

  async function send(question: string) {
    if (!question.trim() || busy || listening) return;
    if (!caps.chat) {
      setError(
        "The assistant is not configured on this server. Ask an administrator to set OPENROUTER_API_KEY.",
      );
      return;
    }
    const spoken = voiceFlow;
    setError("");
    setToolNote("");
    setAnnounce("");
    // Keep the voice flow: a spoken question is still in progress.
    cancelSpeech();
    const token = ++turnToken.current;
    const conversationAtSend = conversation;
    const answerId = crypto.randomUUID();
    const sentAt = Date.now();
    const t0 = performance.now();
    // Context is the conversation as it stands on screen, so the assistant
    // remembers earlier turns immediately rather than only after a save.
    const context = turns
      .filter((t) => t.state === "complete" && t.content.trim())
      .map((t) => ({ role: t.role, content: t.content }));

    setTurns((t) => [
      ...t,
      {
        id: crypto.randomUUID(),
        role: "user",
        content: question,
        state: "complete",
        at: sentAt,
      },
      {
        id: answerId,
        role: "assistant",
        content: "",
        state: "streaming",
        at: null,
      },
    ]);
    setDraft("");
    setBusy(true);
    setState("preparing");
    stick.current = true;

    const controller = new AbortController();
    abort.current = controller;
    let text = "";
    let finished = false;
    let unsaved = "";
    // Tracked locally (not inside state updaters, which React runs later) so
    // the filled Draft email panel can open as soon as the answer completes.
    const turnLinks: ProfileLink[] = [];
    let prepared: { student: ProfileLink; draft: EmailSuggestion } | undefined;

    try {
      const res = await fetch("/placement/friday-api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          requestId: crypto.randomUUID(),
          message: question,
          spoken,
          id: conversationAtSend,
          history: context,
        }),
      });

      // Never parse blindly: an HTML error page must not become
      // "Unexpected token '<'".
      const contentType = res.headers.get("content-type") ?? "";
      if (!res.ok || !contentType.includes("text/event-stream")) {
        let detail = `The assistant request failed (${res.status}).`;
        if (contentType.includes("application/json")) {
          const body: unknown = await res.json().catch(() => null);
          if (
            body &&
            typeof body === "object" &&
            typeof (body as { error?: unknown }).error === "string"
          )
            detail = (body as { error: string }).error;
        }
        throw new Error(detail);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("The assistant returned an empty stream.");
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith("data:")) continue;
          let event: Record<string, unknown>;
          try {
            event = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
          } catch {
            continue;
          }
          // A late stream from a previous conversation is discarded.
          if (token !== turnToken.current) continue;

          if (event.type === "status" && typeof event.state === "string")
            setState(event.state);
          else if (event.type === "tool_status") {
            setToolNote(
              event.state === "running" ? String(event.label ?? "") : "",
            );
          } else if (event.type === "usage") {
            const u = event.usage as { totalTokens?: unknown } | undefined;
            const total =
              typeof u?.totalTokens === "number" ? u.totalTokens : null;
            patchTurn(answerId, (t) => ({ ...t, tokens: total }));
          } else if (event.type === "profile_link") {
            // Strictly validated; anything malformed is ignored.
            const link = parseProfileLink(event);
            if (link && !turnLinks.some((l) => l.id === link.id)) turnLinks.push(link);
            if (link)
              patchTurn(answerId, (t) => {
                const links = t.links ?? [];
                if (
                  links.length >= MAX_PROFILE_LINKS ||
                  links.some((l) => l.id === link.id)
                )
                  return t;
                return { ...t, links: [...links, link] };
              });
          } else if (event.type === "email_draft") {
            // Strictly validated; it must belong to a profile shown this turn.
            const draft = parseEmailSuggestion(event);
            const student = draft && turnLinks.find((l) => l.id === draft.student_id);
            if (draft && student) {
              prepared = { student, draft };
              patchTurn(answerId, (t) => ({
                ...t,
                emails: [...(t.emails ?? []).filter((e) => e.student_id !== draft.student_id), draft],
              }));
            }
          } else if (event.type === "bulk_email") {
            const id = parseBulkEmail(event);
            if (id)
              patchTurn(answerId, (t) =>
                t.bulk?.includes(id) || (t.bulk?.length ?? 0) >= 5 ? t : { ...t, bulk: [...(t.bulk ?? []), id] },
              );
          } else if (event.type === "document") {
            const doc = parseDocumentLink(event);
            if (doc)
              patchTurn(answerId, (t) =>
                t.documents?.some((d) => d.id === doc.id) || (t.documents?.length ?? 0) >= 6
                  ? t
                  : { ...t, documents: [...(t.documents ?? []), doc] },
              );
          } else if (event.type === "text_delta") {
            text += String(event.text ?? "");
            patchTurn(answerId, (t) => ({ ...t, content: text }));
          } else if (event.type === "done") {
            finished = true;
            text = String(event.text ?? text);
            const durationMs = performance.now() - t0;
            patchTurn(answerId, (t) => ({
              ...t,
              content: text,
              state: "complete",
              at: Date.now(),
              durationMs,
            }));
          } else if (event.type === "saved") {
            if (typeof event.conversationId === "string")
              setConversation(event.conversationId);
          } else if (event.type === "error") {
            const outcome = streamError(finished, String(event.message ?? ""));
            if (outcome.kind === "fatal") throw new Error(outcome.message);
            // The answer is complete and stays; only saving it failed.
            unsaved = outcome.notice;
            patchTurn(answerId, (t) => ({ ...t, unsaved: outcome.notice }));
          }
        }
      }

      if (token !== turnToken.current) return;
      if (!finished) throw new Error("The response ended before it completed.");
      setState("ready");
      setAnnounce(
        (prepared ? "F.R.I.D.A.Y. prepared an email for your approval." : "F.R.I.D.A.Y. has replied.") +
          (unsaved ? ` ${unsaved}` : ""),
      );
      if (prepared) setEmailFor({ turn: answerId, ...prepared });
      if (voiceOut && ttsAvailable) speak(text);
      else setVoiceFlow(false);
      void refreshHistory();
    } catch (e) {
      if (token !== turnToken.current) return;
      const aborted = e instanceof DOMException && e.name === "AbortError";
      if (!aborted) {
        const message =
          e instanceof Error ? e.message : "The assistant failed.";
        setError(message);
        setAnnounce(message);
        setState("interrupted");
      }
      setVoiceFlow(false);
      // A failed stream stays visibly interrupted and is not saved as success.
      patchTurn(answerId, (t) =>
        t.state === "streaming" ? { ...t, state: "interrupted" } : t,
      );
    } finally {
      if (token === turnToken.current) {
        setBusy(false);
        setToolNote("");
        abort.current = null;
      }
    }
  }

  async function refreshHistory() {
    try {
      const res = await fetch("/placement/assistant-api?assistant=friday");
      if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json"))
        return;
      const body: unknown = await res.json();
      const rows = (body as { data?: { rows?: Row[] } })?.data?.rows;
      if (Array.isArray(rows)) setHistory(rows);
    } catch {
      // History refresh is best effort; the answer is already on screen.
    }
  }

  async function open(id: string) {
    // The token doubles as this open's stale-result guard: a later open, a
    // send, or a new conversation bumps it and this response is dropped.
    const token = ++turnToken.current;
    abort.current?.abort();
    abort.current = null;
    stopAudio();
    releaseMic();
    setError("");
    setToolNote("");
    setBusy(false);
    setState("ready");
    // The abandoned stream's own catch returns early (its token is stale), so
    // its answer is marked interrupted here; otherwise a failed open would
    // leave it "streaming" forever.
    setTurns(interruptStreaming);
    try {
      const res = await fetch(
        `/placement/assistant-api?assistant=friday&id=${encodeURIComponent(id)}`,
      );
      if (!res.ok || !(res.headers.get("content-type") ?? "").includes("json"))
        throw new Error("That conversation could not be opened.");
      const body: unknown = await res.json();
      if (token !== turnToken.current) return;
      const messages = (body as { data?: { messages?: Row[] } })?.data
        ?.messages;
      setTurns(
        (Array.isArray(messages) ? messages : []).map((m) => {
          const at =
            typeof m.created_at === "string" ? Date.parse(m.created_at) : NaN;
          return {
            id: crypto.randomUUID(),
            role:
              m.role === "assistant"
                ? ("assistant" as const)
                : ("user" as const),
            content: String(m.content ?? ""),
            state: "complete" as const,
            at: Number.isNaN(at) ? null : at,
          };
        }),
      );
      setConversation(id);
    } catch (e) {
      if (token !== turnToken.current) return;
      setError(
        e instanceof Error
          ? e.message
          : "That conversation could not be opened.",
      );
    }
  }

  /** Throws on failure so the confirmation dialog can show the reason. */
  async function rename(id: string, title: string) {
    const res = await fetch("/placement/assistant-api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ operation: "rename", id, title, requestId: crypto.randomUUID() }),
    });
    const body = (res.headers.get("content-type") ?? "").includes("json")
      ? await res.json().catch(() => null) : null;
    if (!res.ok || typeof body?.data?.title !== "string")
      throw new Error(typeof body?.error === "string" ? body.error : "That conversation could not be renamed. Please try again.");
    setHistory((rows) => rows.map((row) => String(row.id) === id ? { ...row, ...body.data } : row));
    setAnnounce("Conversation renamed.");
  }

  /** Throws on failure so the confirmation dialog can show the reason. */
  async function remove(id: string) {
    const res = await fetch("/placement/assistant-api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requestId: crypto.randomUUID(),
        operation: "delete",
        id,
      }),
    });
    if (!res.ok) {
      let message = "That conversation could not be deleted.";
      if ((res.headers.get("content-type") ?? "").includes("json")) {
        const body: unknown = await res.json().catch(() => null);
        if (
          body &&
          typeof body === "object" &&
          typeof (body as { error?: unknown }).error === "string"
        )
          message = (body as { error: string }).error;
      }
      throw new Error(message);
    }
    setHistory((h) => h.filter((c) => String(c.id) !== id));
    if (conversation === id) reset();
    void refreshHistory();
  }

  function reset() {
    turnToken.current++;
    abort.current?.abort();
    stopAudio();
    releaseMic();
    setVoiceFlow(false);
    setTurns([]);
    setConversation(undefined);
    setDraft("");
    setError("");
    setToolNote("");
    setState("ready");
    setBusy(false);
    input.current?.focus();
  }

  async function copy(t: Turn) {
    try {
      await navigator.clipboard.writeText(t.content);
      setCopied(t.id);
      setTimeout(() => setCopied((c) => (c === t.id ? undefined : c)), 2000);
    } catch {
      setError(
        "Copying was blocked by the browser. Select the text and copy it instead.",
      );
    }
  }

  const activeLabel = speaking
    ? STATE_LABEL.speaking
    : toolNote || STATE_LABEL[state] || STATE_LABEL.ready;

  // The voice sequence is only drawn while a spoken question is in progress,
  // and a step is only marked current while that operation is actually
  // running. Between recording and sending, nothing is running: steps 1 and 2
  // are done and the officer is reviewing the transcript.
  const reviewing = voiceFlow && !listening && !busy && !speaking;
  const voiceStep = !voiceFlow
    ? 0
    : speaking
      ? 4
      : busy
        ? 3
        : reviewing
          ? 2.5
          : state === "transcribing"
            ? 2
            : 1;

  const speakToggle = (className: string) => (
    <label className={`fr-toggle ${className}`}>
      <input
        type="checkbox"
        checked={voiceOut}
        disabled={!ttsAvailable}
        onChange={(e) => {
          setVoiceOut(e.target.checked);
          // Silencing a reply that is playing ends the spoken exchange;
          // switching off mid-question keeps its progress steps.
          if (!e.target.checked) {
            if (speaking) stopAudio();
            else cancelSpeech();
          }
        }}
      />
      <span>Speak replies</span>
    </label>
  );

  const grow = (el: HTMLTextAreaElement) => {
    el.style.height = "auto";
    // Up to 12.5rem (200px at the default text size), then the field scrolls.
    const rem =
      parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    el.style.height = `${Math.min(el.scrollHeight, 12.5 * rem)}px`;
  };

  const stepsEl = voiceStep > 0 && (
    <ol className="fr-steps" aria-label="Voice question progress">
      {["Listening", "Transcribing", "Processing request", "Speaking"].map(
        (label, i) => {
          const n = i + 1;
          const status =
            n < voiceStep ? "done" : n === voiceStep ? "current" : "next";
          return (
            <li
              key={label}
              className={`is-${status}`}
              aria-current={status === "current" ? "step" : undefined}
            >
              {n}. {label}
              {n < 4 && <span aria-hidden="true"> →</span>}
            </li>
          );
        },
      )}
      <li className="fr-steps-end">
        <Volume2 size={13} aria-hidden="true" />
        {voiceOut ? "Spoken reply on" : "Spoken reply off"}
      </li>
    </ol>
  );

  const errorEl = error && (
    <p className="fr-notice fr-notice--error" role="alert">
      <CircleAlert size={15} aria-hidden="true" />
      {error}
    </p>
  );

  const liveEl = listening && (
    <article className="fr-live" aria-label="Live transcription">
      <p className="fr-turn-meta">
        <span className="fr-live-tag">
          <span className="fr-marker" aria-hidden="true" />
          Live transcription
        </span>
        <span>Placement officer</span>
      </p>
      <p className="fr-live-text">
        <Mic size={16} aria-hidden="true" />
        <span>
          {draft || (
            <span className="fr-live-wait">
              Start speaking. Your words appear here.
            </span>
          )}
          <span className="fr-caret" aria-hidden="true" />
        </span>
      </p>
    </article>
  );

  const recorderEl = (
    <div className="fr-recorder">
      <div className="fr-recorder-main">
        <span className="fr-recorder-state">
          <span className="fr-rec-dot" aria-hidden="true" />
          Listening
        </span>
        <span className="fr-recorder-meta">
          <span>
            {state === "transcribing"
              ? "Speech detected"
              : "Waiting for speech"}
          </span>
          <span>
            Recording <span ref={elapsed}>0:00</span>
          </span>
        </span>
        <span className="fr-bars" ref={bars} aria-hidden="true">
          {Array.from({ length: BARS }, (_, i) => (
            <span key={i} />
          ))}
        </span>
        <span className="fr-recorder-actions">
          <button
            type="button"
            className="fr-btn fr-btn--record"
            onClick={stopListening}
          >
            <Square size={13} aria-hidden="true" />
            Stop recording
          </button>
          <button
            type="button"
            className="fr-btn fr-btn--outline"
            onClick={cancelListening}
          >
            Cancel
          </button>
        </span>
      </div>
      <p className="fr-recorder-note">
        <Keyboard size={14} aria-hidden="true" />
        Typing is paused while the microphone is recording.
        <kbd>Esc</kbd> to cancel
        {inputLabel && (
          <span className="fr-recorder-device">Input: {inputLabel}</span>
        )}
      </p>
    </div>
  );

  // Keep the same compact composer before and after the first question.
  const composerEl = (
    <form
      className="fr-composer fr-composer--hero"
      onSubmit={(e) => {
        e.preventDefault();
        void send(draft);
      }}
    >
      <label htmlFor="friday-input" className="fr-sr">
        Ask F.R.I.D.A.Y.
      </label>
      <textarea
        id="friday-input"
        ref={input}
        value={draft}
        maxLength={1000}
        rows={1}
        placeholder="Ask F.R.I.D.A.Y."
        onChange={(e) => {
          setDraft(e.target.value);
          grow(e.currentTarget);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            void send(draft);
          }
        }}
      />
      <div className="fr-composer-foot">
        <span className="fr-composer-buttons">
          {(sttAvailable || !speech) && (
            <button
              type="button"
              className="fr-btn fr-btn--outline fr-btn--icon"
              onClick={() => void startListening()}
              disabled={busy || !speech}
              title="Voice input"
            >
              <Mic size={17} aria-hidden="true" />
              <span className="fr-sr">Voice input</span>
            </button>
          )}
          {busy ? (
            <button
              type="button"
              className="fr-btn fr-btn--outline fr-btn--icon"
              onClick={stopGenerating}
              title="Stop generating"
            >
              <Square size={13} aria-hidden="true" />
              <span className="fr-sr">Stop generating</span>
            </button>
          ) : (
            <button
              type="submit"
              className="fr-btn fr-btn--primary fr-btn--icon"
              disabled={!draft.trim()}
              title="Send"
            >
              <span className="fr-sr">Send</span>
              <ArrowUp size={17} aria-hidden="true" />
            </button>
          )}
        </span>
      </div>
      {voiceFlow && !listening && !busy && draft && (
        <p className="fr-review">
          Check the transcript, edit anything misheard, then send.
        </p>
      )}
    </form>
  );

  const promptEl = (
    <div className="fr-prompt">
      {turns.length === 0 && (
        <h2 id="fr-welcome-title">What would you like to know?</h2>
      )}
      {liveEl}
      {stepsEl}
      {errorEl}
      {listening ? recorderEl : composerEl}
      {(busy || speaking) && (
        <div className="fr-activity">
          <span role="status">{activeLabel}</span>
          {speaking && (
            <button type="button" className="fr-link-btn" onClick={stopAudio}>
              <Square size={12} aria-hidden="true" /> Stop speaking
            </button>
          )}
        </div>
      )}
      {speakToggle("fr-show-narrow fr-hero-toggle")}
    </div>
  );

  return (
    <div className="fr">
      <header className="fr-bar">
        {/* The name lives in the bar so it stays visible in every state
            without taking height away from the conversation. */}
        <h1 className="fr-bar-name">F.R.I.D.A.Y.</h1>
        <div className="fr-bar-actions">
          {speakToggle("fr-hide-narrow")}
          <button
            type="button"
            className="fr-btn fr-btn--outline fr-btn--quiet"
            onClick={() => setHistoryOpen(true)}
            aria-haspopup="dialog"
          >
            <HistoryIcon size={15} aria-hidden="true" />
            <span className="fr-hide-narrow">Conversations</span>
            <span className="fr-count" aria-label={`${history.length} saved`}>
              {history.length}
            </span>
          </button>
          <button
            type="button"
            className="fr-btn fr-btn--primary"
            onClick={reset}
          >
            <Plus size={15} aria-hidden="true" />
            <span className="fr-hide-narrow">New conversation</span>
            <span className="fr-show-narrow fr-sr">New conversation</span>
          </button>
        </div>
      </header>

      <div className="fr-column">

        {!caps.chat && (
          <p className="fr-notice fr-notice--error" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            The assistant is not configured on this server. Set
            OPENROUTER_API_KEY to enable replies. Saved conversations can still
            be opened.
          </p>
        )}

        <div
          className="fr-main"
          ref={main}
          onScroll={() => {
            const m = main.current;
            if (!m) return;
            // Content growing never moves scrollTop, so it cannot turn
            // following off; only the officer scrolling up does. Returning
            // to the bottom turns it back on.
            const atBottom = m.scrollHeight - m.scrollTop - m.clientHeight < 80;
            if (atBottom) stick.current = true;
            else if (m.scrollTop < lastTop.current) stick.current = false;
            lastTop.current = m.scrollTop;
          }}
        >
          <div className="fr-main-inner">
            <section
              className={turns.length === 0 ? "fr-welcome" : "fr-conversation"}
              aria-label={turns.length > 0 ? "Conversation" : undefined}
              aria-labelledby={turns.length === 0 ? "fr-welcome-title" : undefined}
            >
              {turns.length === 0 && promptEl}
              {turns.length === 0 ? (
                !listening && (
                  <ul className="fr-starters" aria-label="Suggested questions">
                    {starters(focusBatch).map(({ label, prompt, Icon }) => (
                      <li key={label}>
                        <button
                          type="button"
                          className="fr-starter"
                          onClick={() => void send(prompt)}
                          disabled={busy || !caps.chat}
                        >
                          <Icon size={18} aria-hidden="true" />
                          <span>{label}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              ) : (
              <div className="fr-log" aria-label="Conversation">
                {turns.map((t) =>
                  t.role === "user" ? (
                    <article
                      key={t.id}
                      className="fr-turn fr-turn--user"
                      aria-label="Your question"
                    >
                      <p className="fr-turn-meta">
                        <span className="fr-turn-who">You</span>
                      </p>
                      <div className="fr-question">{t.content}</div>
                    </article>
                  ) : (
                    <article
                      key={t.id}
                      className="fr-turn fr-turn--assistant"
                      aria-label="F.R.I.D.A.Y. reply"
                    >
                      <p className="fr-turn-meta">
                        <span className="fr-turn-who">
                          <span className="fr-marker" aria-hidden="true" />
                          F.R.I.D.A.Y.
                        </span>
                      </p>
                      <div className="fr-reply">
                        {t.content ? (
                          <Answer text={t.content} />
                        ) : t.state === "streaming" ? (
                          <p className="fr-pending">
                            {toolNote ||
                              STATE_LABEL[state] ||
                              "Preparing answer"}
                          </p>
                        ) : (
                          <p className="fr-pending">No reply was received.</p>
                        )}
                        {t.state === "streaming" && t.content && (
                          <span className="fr-caret" aria-hidden="true" />
                        )}

                        {t.state === "complete" && t.unsaved && (
                          <p className="fr-notice">
                            <Info size={15} aria-hidden="true" />
                            {t.unsaved}
                          </p>
                        )}

                        {t.state === "interrupted" && (
                          <p className="fr-notice fr-notice--error">
                            <CircleAlert size={15} aria-hidden="true" />
                            This answer was interrupted and has not been saved.
                          </p>
                        )}

                        {t.state === "complete" &&
                          t.content &&
                          t.links &&
                          t.links.length > 0 && (
                            <ul
                              className="fr-profile-links"
                              aria-label="Student profiles in this answer"
                            >
                              {t.links.map((l) => (
                                <li key={l.id}>
                                  <Link
                                    href={l.url}
                                    target="_blank"
                                    rel="noopener"
                                    prefetch={false}
                                    className="fr-btn fr-btn--outline fr-btn--small fr-profile-link"
                                    aria-label={`View student profile: ${l.name}, ${l.usn}`}
                                  >
                                    <IdCard size={15} aria-hidden="true" />
                                    <span className="fr-profile-link-text">
                                      View student profile
                                    </span>
                                    <span className="fr-profile-link-who">
                                      <span className="fr-profile-link-name">
                                        {l.name}
                                      </span>
                                      <span className="fr-profile-link-usn">
                                        {l.usn}
                                      </span>
                                    </span>
                                    <ArrowUpRight
                                      size={14}
                                      aria-hidden="true"
                                      className="fr-profile-link-go"
                                    />
                                  </Link>
                                  <button
                                    type="button"
                                    className="fr-btn fr-btn--outline fr-btn--small fr-email-open"
                                    aria-label={`Draft email to ${l.name}, ${l.usn}`}
                                    aria-expanded={emailFor?.turn === t.id && emailFor.student.id === l.id}
                                    onClick={() =>
                                      setEmailFor({
                                        turn: t.id,
                                        student: l,
                                        draft: t.emails?.find((e) => e.student_id === l.id),
                                      })
                                    }
                                  >
                                    <Mail size={15} aria-hidden="true" />
                                    <span>Draft email</span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}

                        {emailFor?.turn === t.id && (
                          <EmailDraft
                            key={`${emailFor.student.id}:${emailFor.draft?.subject ?? ""}:${emailFor.draft?.body.length ?? 0}`}
                            student={emailFor.student}
                            draft={emailFor.draft}
                            onClose={() => setEmailFor(undefined)}
                            onRefine={(instruction, current) => {
                              setEmailFor(undefined);
                              void send(refineRequest(emailFor.student, instruction, current));
                            }}
                          />
                        )}

                        {t.bulk?.map((id) => <BulkEmail key={id} id={id} />)}

                        {!!t.documents?.length && (
                          <div className="fr-docs">
                            {t.documents.map((d) => <DocumentCard key={d.id} doc={d} />)}
                          </div>
                        )}

                        {t.state === "complete" && t.content && (
                          <div className="fr-turn-actions">
                            <button
                              type="button"
                              className="fr-btn fr-btn--outline fr-btn--small"
                              onClick={() => void copy(t)}
                            >
                              {copied === t.id ? (
                                <Check size={14} aria-hidden="true" />
                              ) : (
                                <Copy size={14} aria-hidden="true" />
                              )}
                              {copied === t.id ? "Copied" : "Copy text"}
                            </button>
                            {ttsAvailable && (
                              <button
                                type="button"
                                className="fr-btn fr-btn--outline fr-btn--small"
                                onClick={() => speak(t.content, true)}
                                disabled={listening}
                              >
                                <Volume2 size={14} aria-hidden="true" />
                                Replay answer
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  ),
                )}
              </div>
            )}

              <div ref={logEnd} className="fr-log-end" />
            </section>
          </div>
        </div>

        {turns.length > 0 && (
          <div className="fr-dock fr-dock--sticky">{promptEl}</div>
        )}

        <footer className="fr-foot">
          <p>
            <Info size={13} aria-hidden="true" />
            Responses use campus data available to your account.
          </p>
          {speech && (
            <p className="fr-foot-end">
              {sttAvailable
                ? "Speech recognition: browser, en-IN"
                : "Speech input unavailable in this browser"}
              {!ttsAvailable && " · Speech output unavailable"}
            </p>
          )}
        </footer>

        <p className="fr-sr" aria-live="polite">
          {announce}
        </p>
      </div>

      <History
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        conversations={history}
        activeId={conversation}
        onOpen={(id) => void open(id)}
        onNew={reset}
        onDelete={remove}
        onRename={rename}
      />
    </div>
  );
}
