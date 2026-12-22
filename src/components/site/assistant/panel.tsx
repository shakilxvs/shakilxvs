"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import s from "./panel.module.css";

type Source = { title: string; url: string; excerpt: string; kind: string };
type Msg = {
  id: number;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  mode?: "llm" | "fallback";
  lead?: boolean;
  pending?: boolean;
};
type Wire =
  | { type: "meta"; mode: "llm" | "fallback"; lead: boolean; sources: Source[] }
  | { type: "text"; delta: string }
  | { type: "done"; links: string[] };

const CHIPS = ["Which service fits my project?", "Show me SaaS work", "Are you hiring?", "I'd like a quote"];
const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const KIND_LABEL: Record<string, string> = {
  service: "Service",
  project: "Work",
  insight: "Insight",
  job: "Careers",
  product: "Shop",
  faq: "FAQ",
  page: "Page",
};

function sessionId(): string {
  try {
    const existing = sessionStorage.getItem("assistant-session");
    if (existing) return existing;
    const id = crypto.randomUUID();
    sessionStorage.setItem("assistant-session", id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** Markdown links become links; everything else stays text (no HTML is ever injected). */
function Rich({ text }: { text: string }) {
  const parts: React.ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const [, label, url] = m;
    parts.push(
      url.startsWith("/") ? (
        <Link key={m.index} href={url}>
          {label}
        </Link>
      ) : (
        <a key={m.index} href={url}>
          {label}
        </a>
      ),
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

function SourceList({ sources }: { sources: Source[] }) {
  if (!sources.length) return null;
  return (
    <ul className={s.sources} aria-label="Related pages">
      {sources.map((src) => (
        <li key={src.url}>
          {src.url.startsWith("/") ? <Link href={src.url}>{src.title}</Link> : <a href={src.url}>{src.title}</a>}
          <span className={s.kind}>{KIND_LABEL[src.kind] ?? "Page"}</span>
          <p>{src.excerpt}</p>
        </li>
      ))}
    </ul>
  );
}

/** Turnstile rendered explicitly: the widget's form appears long after page load. */
function TurnstileBox() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!SITE_KEY || !ref.current) return;
    type TS = { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void };
    const w = window as unknown as { turnstile?: TS };
    let id: string | undefined;
    const el = ref.current;
    const render = () => {
      if (w.turnstile && el && !id) id = w.turnstile.render(el, { sitekey: SITE_KEY, theme: "auto", size: "flexible" });
    };
    if (w.turnstile) render();
    else {
      const existing = document.querySelector<HTMLScriptElement>('script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]');
      const script = existing ?? Object.assign(document.createElement("script"), { src: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit", async: true });
      script.addEventListener("load", render);
      if (!existing) document.head.appendChild(script);
    }
    return () => {
      if (id && w.turnstile) w.turnstile.remove(id);
    };
  }, []);
  if (!SITE_KEY) return null;
  return <div ref={ref} />;
}

function LeadForm({ session, seed, onDone }: { session: string; seed: string; onDone: (ref: string, name: string) => void }) {
  const [state, setState] = useState<{ busy: boolean; error?: string; fields?: Record<string, string> }>({ busy: false });
  const uid = useId();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set("sessionId", session);
    setState({ busy: true });
    try {
      const res = await fetch("/api/assistant/lead", { method: "POST", body: fd });
      const data = (await res.json()) as { status: string; ref?: string; message?: string; fieldErrors?: Record<string, string> };
      if (data.status === "success" && data.ref) onDone(data.ref, String(fd.get("name") ?? ""));
      else setState({ busy: false, error: data.message ?? "That didn't go through.", fields: data.fieldErrors });
    } catch {
      setState({ busy: false, error: "We couldn't reach the server. Please try again." });
    }
  }
  const err = (k: string) =>
    state.fields?.[k] ? (
      <span className={s.fieldError} id={`${uid}-${k}-err`}>
        {state.fields[k]}
      </span>
    ) : null;
  const described = (k: string) => (state.fields?.[k] ? `${uid}-${k}-err` : undefined);
  return (
    <form className={s.lead} onSubmit={submit} aria-label="Project brief" noValidate>
      <strong className={s.leadTitle}>Tell us about your project</strong>
      <label>
        Name
        <input name="name" autoComplete="name" required maxLength={120} aria-invalid={!!state.fields?.name} aria-describedby={described("name")} />
        {err("name")}
      </label>
      <label>
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          maxLength={200}
          aria-invalid={!!state.fields?.email}
          aria-describedby={described("email")}
        />
        {err("email")}
      </label>
      <label>
        What do you need?
        <textarea name="brief" rows={3} required maxLength={2000} defaultValue={seed} aria-invalid={!!state.fields?.brief} aria-describedby={described("brief")} />
        {err("brief")}
      </label>
      <label className={s.consent}>
        <input type="checkbox" name="consent" required aria-invalid={!!state.fields?.consent} aria-describedby={described("consent")} />
        <span>
          I agree to the <Link href="/privacy">privacy notice</Link>.
        </span>
      </label>
      {err("consent")}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className={s.hp} aria-hidden="true" />
      <TurnstileBox />
      {state.error ? (
        <p className={s.formError} role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className={s.primary} disabled={state.busy}>
        {state.busy ? "Sending…" : "Send brief"}
      </button>
      <p className={s.fine}>
        Nothing is sent until you press Send. Prefer the full form? <Link href="/contact">Start a project</Link>.
      </p>
    </form>
  );
}

export default function Panel({
  open,
  onClose,
  mark,
  keepDays,
}: {
  open: boolean;
  onClose: () => void;
  mark: React.ReactNode;
  /** Days chats are kept (0: not kept). */
  keepDays: number;
}) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [busy, setBusy] = useState(false);
  const [leadOpen, setLeadOpen] = useState(false);
  const [leadSent, setLeadSent] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const session = useRef<string>("");
  const nextId = useRef(1);

  useEffect(() => {
    session.current = sessionId();
  }, []);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [msgs, leadOpen]);

  const patch = (id: number, f: (m: Msg) => Msg) => setMsgs((list) => list.map((m) => (m.id === id ? f(m) : m)));

  async function ask(text: string) {
    const q = text.trim().slice(0, 500);
    if (!q || busy) return;
    const userMsg: Msg = { id: nextId.current++, role: "user", content: q };
    const reply: Msg = { id: nextId.current++, role: "assistant", content: "", pending: true };
    const history = [...msgs.filter((m) => !m.pending && m.content), userMsg].slice(-12).map((m) => ({ role: m.role, content: m.content }));
    setMsgs((list) => [...list, userMsg, reply]);
    setBusy(true);
    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: session.current || sessionId(), messages: history }),
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        patch(reply.id, (m) => ({ ...m, pending: false, content: data.error ?? "Sorry, that didn't work. Please try again." }));
        return;
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as Wire;
          if (ev.type === "meta") {
            patch(reply.id, (m) => ({ ...m, mode: ev.mode, sources: ev.sources, lead: ev.lead }));
            if (ev.lead && !leadSent) setLeadOpen(true);
          } else if (ev.type === "text") patch(reply.id, (m) => ({ ...m, content: m.content + ev.delta }));
          else if (ev.type === "done") patch(reply.id, (m) => ({ ...m, pending: false }));
        }
      }
      patch(reply.id, (m) => ({ ...m, pending: false }));
    } catch {
      patch(reply.id, (m) => ({ ...m, pending: false, content: m.content || "We couldn't reach the server. Please try again." }));
    } finally {
      setBusy(false);
    }
  }

  const lastQuestion = [...msgs].reverse().find((m) => m.role === "user")?.content ?? "";

  return (
    <section
      id="assistant-panel"
      className={s.panel}
      role="dialog"
      aria-modal="false"
      aria-label="Ask shakilxvs"
      hidden={!open}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <header className={s.head}>
        <span className={s.badge}>{mark}</span>
        <span className={s.headText}>
          <strong>Ask shakilxvs</strong>
          <span>Answers from our public pages</span>
        </span>
        <button type="button" className={s.close} onClick={onClose} aria-label="Close assistant">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div className={s.log} ref={log} aria-live="polite" aria-busy={busy}>
        <p className={s.bot}>Hi, I can help you find the right service, show related work, or start a project brief. What are you working on?</p>
        {msgs.length === 0 ? (
          <div className={s.chips}>
            {CHIPS.map((c) => (
              <button key={c} type="button" className={s.chip} onClick={() => ask(c)}>
                {c}
              </button>
            ))}
          </div>
        ) : null}
        {msgs.map((m) =>
          m.role === "user" ? (
            <p key={m.id} className={s.user}>
              {m.content}
            </p>
          ) : (
            <div key={m.id} className={s.botBlock} data-mode={m.mode} data-testid="assistant-answer">
              {m.content ? (
                <p className={s.bot}>
                  <Rich text={m.content} />
                </p>
              ) : (
                <p className={s.bot} aria-label="Thinking">
                  <span className={s.dots} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </p>
              )}
              {!m.pending && m.sources?.length ? <SourceList sources={m.sources} /> : null}
              {!m.pending && m.mode === "fallback" && !m.lead && !leadSent ? (
                <button type="button" className={s.handoff} onClick={() => setLeadOpen(true)}>
                  Start a project
                </button>
              ) : null}
            </div>
          ),
        )}
        {leadOpen && !leadSent ? (
          <LeadForm
            session={session.current}
            seed={/quote|price|cost|project/i.test(lastQuestion) && lastQuestion.length > 24 ? lastQuestion : ""}
            onDone={(ref, name) => {
              setLeadSent(true);
              setLeadOpen(false);
              setMsgs((list) => [
                ...list,
                {
                  id: nextId.current++,
                  role: "assistant",
                  content: `Thanks${name ? `, ${name.split(" ")[0]}` : ""}! Your brief is in (reference ${ref}). We'll reply by email, and a copy is on its way to you.`,
                },
              ]);
            }}
          />
        ) : null}
      </div>

      <form
        className={s.compose}
        onSubmit={(e) => {
          e.preventDefault();
          const v = input.current?.value ?? "";
          if (input.current) input.current.value = "";
          void ask(v);
        }}
      >
        <label htmlFor="assistant-input" className={s.sr}>
          Message
        </label>
        <input id="assistant-input" ref={input} className={s.input} placeholder="Ask about services, work or careers" maxLength={500} autoComplete="off" />
        <button type="submit" className={s.send} disabled={busy} aria-label="Send">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M4 12h14M13 6l6 6-6 6" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </form>
      <p className={s.note}>
        Answers come from our public pages and can be wrong. Please don&apos;t share passwords or payment details.{" "}
        {keepDays > 0 ? `Chats are kept for ${keepDays} days, without your IP address. ` : "Chats are not stored. "}
        <Link href="/privacy#assistant">Privacy</Link>
      </p>
    </section>
  );
}
