"use client";
import { useEffect, useRef, useState } from "react"; import { AGENT_ID, readResult, STAGE_IF_REAL, type Result, type Turn } from "@/lib/calls"; import { saveCall } from "./actions";
type Session = { endSession: () => Promise<void> };
export default function Caller({ companyId, vars }: { companyId: string; vars: Record<string, string> }) {
  const [state, setState] = useState<"idle" | "connecting" | "live" | "ended">("idle"), [turns, setTurns] = useState<Turn[]>([]), [talking, setTalking] = useState(false), [result, setResult] = useState<Result | null>(null), [error, setError] = useState(""), [secs, setSecs] = useState(0);
  const session = useRef<Session | null>(null), log = useRef<Turn[]>([]), callId = useRef(""), got = useRef<unknown>(null), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (state !== "live") return; const t = setInterval(() => setSecs((x) => x + 1), 1000); return () => clearInterval(t); }, [state]);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [turns]);
  useEffect(() => () => { session.current?.endSession().catch(() => {}); }, []);
  const store = () => saveCall({ companyId, callId: callId.current, result: got.current, turns: log.current });
  async function start() {
    setError(""); setTurns([]); setResult(null); setSecs(0); log.current = []; got.current = null; callId.current = ""; setState("connecting");
    try { (await navigator.mediaDevices.getUserMedia({ audio: true })).getTracks().forEach((t) => t.stop()); } catch { setState("idle"); return setError("The microphone is blocked. Click the icon left of the web address, allow the microphone and try again."); }
    try {
      const { Conversation } = await import("@elevenlabs/client");
      session.current = await Conversation.startSession({
        agentId: AGENT_ID, dynamicVariables: vars,
        onConnect: ({ conversationId }) => { callId.current = conversationId; setState("live"); },
        onModeChange: ({ mode }) => setTalking(mode === "speaking"),
        onMessage: (m) => { log.current = [...log.current, { who: m.source === "ai" ? "Mia" : "Prospect", text: m.message }]; setTurns(log.current); },
        onError: (m) => setError(`The call had a problem: ${m}`),
        onDisconnect: async () => { session.current = null; setState("ended"); setTalking(false); if (callId.current) { const r = await store().catch(() => null); if (!r?.ok) setError("The call could not be saved. Check your internet connection."); } },
        clientTools: { save_result: async (p: unknown) => { const r = readResult(p); if (!r) return "Not saved: the outcome is missing or wrong. Try again."; got.current = p; setResult(r); const x = await store().catch(() => null); return x?.ok ? "Saved. Now say goodbye and end the call." : "Saving failed. Say goodbye and end the call."; } },
      }) as unknown as Session;
    } catch { setState("idle"); setError("The call could not start. The free minutes may be used up, or the internet connection dropped."); }
  }
  const live = state === "live" || state === "connecting";
  return <div className="stack" style={{ gap: 18 }}>
    <div className="acts">{live ? <button className="go" onClick={() => session.current?.endSession()} disabled={state === "connecting"}>End call</button> : <button className="go" onClick={start}>{state === "ended" ? "Call again" : "Start simulated call"}</button>}
      <strong role="status">{state === "connecting" ? "Connecting" : state === "live" ? (talking ? "Mia is talking" : "Mia is listening") : state === "ended" ? "Call ended" : ""}</strong>{state !== "idle" && <span className="muted">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>}</div>
    {error && <p className="err" role="alert">{error}</p>}
    {turns.length > 0 && <div className="talk" ref={box} tabIndex={0} aria-label="Transcript">{turns.map((t, i) => <p key={i} className={t.who === "Mia" ? "" : "me"}><strong>{t.who}</strong> {t.text}</p>)}</div>}
    {result && <Outcome r={result} />}
  </div>;
}
export function Outcome({ r }: { r: Pick<Result, "outcome" | "summary" | "next_step" | "objections"> }) {
  return <div className="empty"><h2>{r.outcome[0].toUpperCase() + r.outcome.slice(1)}</h2><p>{r.summary}</p><dl className="facts"><div><dt>Next step</dt><dd>{r.next_step || "None"}</dd></div><div><dt>Objections</dt><dd>{r.objections.join(", ") || "None"}</dd></div><div><dt>If this were real</dt><dd>{STAGE_IF_REAL[r.outcome]}</dd></div></dl></div>;
}
