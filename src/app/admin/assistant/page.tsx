import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, PageHead, StatusPill, fmtDate } from "@/components/admin/ui";
import { requireAdmin } from "@/modules/admin/context";
import { providerEnv, providerInfo } from "@/modules/assistant/provider";
import { collectDocs } from "@/modules/assistant/docs";
import { allowed, KIND_LABELS } from "@/modules/assistant/exclude";
import { DOC_KINDS } from "@/modules/assistant/search";
import { dhakaDay } from "@/lib/format";
import { getAssistantSettings, listConversations, listUsage } from "@/modules/assistant/store";
import { contentFromDb } from "@/modules/content/source";
import { AssistantSettingsForm, AssistantTextForm, DeleteAllConversations } from "./assistant-forms";
import { AssistantSourcesForm, ProviderCheckButton, type SourceKind } from "./sources-form";

export const metadata: Metadata = { title: "Assistant" };

const FREE_NOTES: Record<string, string> = {
  cloudflare: "Workers AI's free plan gives 10,000 neurons a day; one answer uses about 10–30, so 150 stays near a third of it.",
  gateway: "AI Gateway's free credit is $5 a month; at about $0.0003 an answer, 150 a day stays well inside it.",
  "openai-compatible": "Keep this under the endpoint's free daily limit.",
  none: "No model is set, so this has no effect yet.",
};

export default async function Page() {
  const { db } = await requireAdmin("/admin/assistant");
  const [settings, usage, convos] = await Promise.all([getAssistantSettings(db), listUsage(db, 14), listConversations(db, { limit: 50 })]);
  const provider = providerInfo();
  const vars = providerEnv();
  // Every public page the assistant could use, before the owner's exclusions.
  const docs = await collectDocs().catch(() => []);
  const ex = settings.exclude;
  const sources: SourceKind[] = DOC_KINDS.map((kind) => {
    const seen = new Set<string>();
    const pages =
      kind === "faq" // FAQ answers all link to /services: they are switched as a type only.
        ? []
        : docs
            .filter((d) => d.kind === kind && !seen.has(d.url) && seen.add(d.url))
            .map((d) => ({ url: d.url, title: d.title, used: allowed({ kind: "page", url: d.url }, { kinds: [], urls: ex.urls }) }));
    return { kind, label: KIND_LABELS[kind], used: !ex.kinds.includes(kind), pages };
  });
  const listedUrls = new Set(sources.flatMap((k) => k.pages.map((p) => p.url)));
  const extra = ex.urls.filter((u) => !listedUrls.has(u));
  const today = usage.find((u) => u.day === dhakaDay());
  const used = today?.llmAnswers ?? 0;
  const live = settings.enabled && provider.configured && contentFromDb();
  const status = !settings.enabled ? "off" : !provider.configured ? "search only" : used >= settings.dailyCap ? "capped today" : "live";

  return (
    <>
      <PageHead
        title="Assistant"
        lead="The “Ask shakilxvs” chat on public pages. It answers only from published content and hands project questions to the inbox."
      />

      <section className="a-card a-kp" aria-label="Assistant status">
        <div>
          <span className="a-hint">Status</span>
          <p className="a-num" style={{ fontSize: 24 }}>
            <StatusPill status={live && status === "live" ? "published" : settings.enabled ? "draft" : "archived"} label={status} />
          </p>
          <span className="a-hint">{provider.label}</span>
        </div>
        <div>
          <span className="a-hint">Model answers today</span>
          <p className="a-num">
            {used}
            <small> / {settings.dailyCap}</small>
          </p>
          <span className="a-hint">{today?.fallbackAnswers ?? 0} answered from search</span>
        </div>
        <div>
          <span className="a-hint">Tokens today</span>
          <p className="a-num">
            {((today?.inputTokens ?? 0) + (today?.outputTokens ?? 0)).toLocaleString("en")}
          </p>
          <span className="a-hint">
            {(today?.inputTokens ?? 0).toLocaleString("en")} in · {(today?.outputTokens ?? 0).toLocaleString("en")} out
          </span>
        </div>
        <div>
          <span className="a-hint">Leads today</span>
          <p className="a-num">{today?.leads ?? 0}</p>
          <span className="a-hint">briefs sent from the chat</span>
        </div>
      </section>

      <div className="a-dg" style={{ marginTop: 20 }}>
        <div className="a-stack">
          <section className="a-card" aria-labelledby="as-provider">
            <div className="a-card-h">
              <h2 id="as-provider">Provider</h2>
            </div>
            <div className="a-card-b a-stack" style={{ gap: 8 }}>
              <p style={{ margin: 0 }}>
                <strong>{provider.label}</strong>
                {provider.model ? <span className="a-hint"> · {provider.model}</span> : null}
              </p>
              <p className="a-hint" style={{ margin: 0 }}>
                {provider.configured
                  ? "Configured. Free tier only: requests fail (and the assistant falls back to site search) rather than being billed."
                  : provider.reason}
              </p>
              {!contentFromDb() ? (
                <p className="a-hint" style={{ margin: 0 }}>
                  No database is configured, so the daily cap can&apos;t be enforced and the model is never called.
                </p>
              ) : null}
              {today?.lastError ? (
                <p className="a-banner" data-tone="error" style={{ margin: 0 }}>
                  {today.llmErrors} failed call{today.llmErrors === 1 ? "" : "s"} today. Last: {today.lastError}
                  {today.lastErrorAt ? ` at ${fmtDate(today.lastErrorAt, true)}` : ""}. Visitors got search answers instead.
                </p>
              ) : null}
              <dl className="a-dl" data-testid="provider-env" style={{ margin: 0 }}>
                {vars.map((v) => (
                  <div key={v.name} style={{ display: "flex", gap: 8, justifyContent: "space-between" }}>
                    <dt>
                      <code>{v.name}</code>
                    </dt>
                    <dd style={{ margin: 0 }}>{v.set ? "Set" : "Not set"}</dd>
                  </div>
                ))}
              </dl>
              <ProviderCheckButton configured={provider.configured} />
              <p className="a-hint" style={{ margin: 0 }}>
                Read-only: keys are never shown here. Change the provider with the ASSISTANT_PROVIDER env variable (see docs/DEPLOYMENT.md, “Assistant”).
              </p>
            </div>
          </section>

          <section className="a-card" aria-labelledby="as-usage">
            <div className="a-card-h">
              <h2 id="as-usage">Last 14 days</h2>
            </div>
            {usage.length ? (
              <div className="a-tbl-wrap">
                <table className="a-tbl">
                  <thead>
                    <tr>
                      <th>Day</th>
                      <th className="a-num-col">Model</th>
                      <th className="a-num-col">Search</th>
                      <th className="a-num-col">Errors</th>
                      <th className="a-num-col">Leads</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.map((u) => (
                      <tr key={u.day}>
                        <td>{u.day}</td>
                        <td className="a-num-col">{u.llmAnswers}</td>
                        <td className="a-num-col">{u.fallbackAnswers}</td>
                        <td className="a-num-col">{u.llmErrors}</td>
                        <td className="a-num-col">{u.leads}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState icon="chart">No questions yet. Each day with questions gets a row here.</EmptyState>
            )}
          </section>
        </div>

        <div className="a-stack">
          <section className="a-card" aria-labelledby="as-settings">
            <div className="a-card-h">
              <h2 id="as-settings">Settings</h2>
            </div>
            <div className="a-card-b">
              <AssistantSettingsForm v={settings} freeNote={FREE_NOTES[provider.id]} />
            </div>
          </section>
        </div>
      </div>

      {/* The conversation list gets the full width: it is the page's one growing list. */}
      <section className="a-card" aria-labelledby="as-convos" style={{ marginTop: 20 }}>
        <div className="a-card-h">
          <h2 id="as-convos">Conversations</h2>
          {convos.length ? <DeleteAllConversations count={convos.length} /> : null}
        </div>
        {convos.length ? (
          <div className="a-tbl-wrap">
            <table className="a-tbl">
              <thead>
                <tr>
                  <th>First question</th>
                  <th className="a-num-col">Turns</th>
                  <th>Visitor</th>
                  <th>Last message</th>
                </tr>
              </thead>
              <tbody>
                {convos.map((c) => {
                  const first = c.turns.find((t) => t.role === "user")?.content ?? "(empty)";
                  return (
                    <tr key={c.id}>
                      <td>
                        <Link href={`/admin/assistant/${c.id}`}>{first.length > 80 ? `${first.slice(0, 79)}…` : first}</Link>
                        {c.leadRef ? <span className="a-sub">Lead {c.leadRef}</span> : null}
                      </td>
                      <td className="a-num-col">{Math.ceil(c.turnCount / 2)}</td>
                      <td>
                        <code title="Daily-salted IP hash">{c.ipHash.slice(0, 8)}</code>
                      </td>
                      <td className="a-when">{fmtDate(c.updatedAt, true)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon="chat">
            {settings.logConversations ? "No conversations yet. Each chat with a visitor shows here, newest first." : "The conversation log is off. Turn on Keep a conversation log in Settings to see chats here."}
          </EmptyState>
        )}
      </section>

      <section className="a-card" aria-labelledby="as-sources" style={{ marginTop: 20 }}>
        <div className="a-card-h">
          <h2 id="as-sources">What it can use</h2>
          <span className="a-hint">
            {ex.kinds.length + ex.urls.length ? `${ex.kinds.length + ex.urls.length} left out` : "Every public page"}
          </span>
        </div>
        <div className="a-card-b">
          <AssistantSourcesForm kinds={sources} extra={extra} version={textVersion(ex)} />
        </div>
      </section>

      <section className="a-card" aria-labelledby="as-text" style={{ marginTop: 20 }}>
        <div className="a-card-h">
          <h2 id="as-text">Widget text and look</h2>
        </div>
        <div className="a-card-b">
          <AssistantTextForm c={settings.copy} version={textVersion(settings.copy)} />
        </div>
      </section>
    </>
  );
}

/** Short fingerprint of the saved text, to remount the form fields after a save or reset. */
function textVersion(copy: object): string {
  const json = JSON.stringify(copy);
  let h = 0;
  for (let i = 0; i < json.length; i++) h = (h * 31 + json.charCodeAt(i)) | 0;
  return String(h);
}
