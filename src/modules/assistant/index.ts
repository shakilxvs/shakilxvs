/**
 * assistant module: the "Ask shakilxvs" site assistant (Phase 10).
 *
 * - search.ts   BM25 over a static index of published pages (built once, cached by tag).
 * - guard.ts    intent, off-topic and injection checks; post-checks every answer sentence so
 *               links point at real pages and no price or claim is invented.
 * - provider.ts free-tier model selection from env (Workers AI, AI Gateway, OpenAI-compatible
 *               or none), never billable.
 * - engine.ts   the chat turn: retrieval, daily cap, streamed answer or search fallback.
 * - store.ts    settings, daily usage and the conversation log (hashed IP, auto-deleted).
 *
 * Client components import nothing from here: they talk to /api/assistant/*.
 */
export {};
