/**
 * Site search for the assistant: a small BM25 index over public content, built once (at build
 * time and again on publish) and serialised as plain JSON. Pure: no I/O, no Node APIs.
 */

export const DOC_KINDS = ["service", "project", "insight", "job", "person", "product", "faq", "page"] as const;
export type DocKind = (typeof DOC_KINDS)[number];

/** One searchable public page (or FAQ answer, which links to the page it lives on). */
export type AssistantDoc = {
  id: string;
  kind: DocKind;
  title: string;
  /** Site path ("/work/x") or an absolute URL (the shop subdomain, only while the shop is visible). Always a real public page. */
  url: string;
  /** One line shown under the link. */
  summary: string;
  /** Plain text body used for ranking and excerpts. */
  text: string;
  /** Extra keywords (tags, stack, industry, practice). */
  keywords?: string[];
};

export type SearchIndex = {
  version: 1;
  docs: AssistantDoc[];
  /** Per doc: weighted term frequencies. */
  tf: Record<string, number>[];
  /** Weighted length per doc. */
  len: number[];
  avgLen: number;
  /** Document frequency per term. */
  df: Record<string, number>;
};

export type SearchHit = {
  doc: AssistantDoc;
  score: number;
  /** Best sentence (or the summary) for the snippet. */
  excerpt: string;
};

const STOPWORDS = new Set(
  (
    "a an and are as at be but by can could do does for from have has how i if in into is it its me my no not of on or our " +
    "so that the their them then there these they this to us was we were what when where which who why will with you your " +
    "would should about any all also am been being did get got just more most much some such than too very want need like " +
    "looking look help tell show find please thanks thank hi hello hey there's i'm i'd you're do you do we " +
    // Studio verbs: every service page says them, so they carry no topic ("do you build X?").
    "build builds building built make makes making made create creates develop develops offer offers provide provides"
  ).split(" "),
);

/** Field weights: a hit in the title counts more than one in the body. */
const W = { title: 3, keywords: 2, summary: 1.5, text: 1 } as const;
const K1 = 1.2;
const B = 0.75;

/** Light English stemmer: enough to match "apps"/"app", "stores"/"store", "building"/"build". */
export function stem(word: string): string {
  if (word.length <= 3) return word;
  if (/(ss|us|is)$/.test(word)) return word;
  if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("ed") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("es") && /(ch|sh|x|z)es$/.test(word)) return word.slice(0, -2);
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

/** Lower-cased, accent-free, stemmed terms without stopwords. "e-commerce" also yields "ecommerce". */
export function tokenize(input: string): string[] {
  const plain = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const out: string[] = [];
  for (const raw of plain.match(/[a-z0-9]+(?:[-'][a-z0-9]+)*/g) ?? []) {
    const parts = raw.split(/[-']/);
    if (parts.length > 1) {
      const joined = parts.join("");
      if (!STOPWORDS.has(joined)) out.push(stem(joined));
    }
    for (const p of parts) if (p.length > 1 && !STOPWORDS.has(p)) out.push(stem(p));
  }
  return out;
}

function addTerms(target: Record<string, number>, text: string, weight: number): number {
  let n = 0;
  for (const t of tokenize(text)) {
    target[t] = (target[t] ?? 0) + weight;
    n += weight;
  }
  return n;
}

export function buildIndex(docs: AssistantDoc[]): SearchIndex {
  const tf: Record<string, number>[] = [];
  const len: number[] = [];
  const df: Record<string, number> = {};
  for (const d of docs) {
    const f: Record<string, number> = {};
    let l = 0;
    l += addTerms(f, d.title, W.title);
    l += addTerms(f, (d.keywords ?? []).join(" "), W.keywords);
    l += addTerms(f, d.summary, W.summary);
    l += addTerms(f, d.text, W.text);
    tf.push(f);
    len.push(l);
    for (const t of Object.keys(f)) df[t] = (df[t] ?? 0) + 1;
  }
  const avgLen = len.length ? len.reduce((a, b) => a + b, 0) / len.length : 0;
  return { version: 1, docs, tf, len, avgLen, df };
}

/** Splits text into sentences for excerpts. */
function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20);
}

/** The sentence with the most query terms, clipped to `max` characters; else the summary. */
export function bestExcerpt(doc: AssistantDoc, terms: string[], max = 180): string {
  const want = new Set(terms);
  let best = "";
  let bestScore = 0;
  for (const s of sentences(`${doc.summary}\n${doc.text}`)) {
    const score = new Set(tokenize(s).filter((t) => want.has(t))).size;
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  const pick = best || doc.summary || doc.text;
  return pick.length > max ? `${pick.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : pick;
}

/**
 * BM25 over the weighted fields. Returns hits above `minScore`, best first, at most one hit per
 * URL (an FAQ and its page don't both take a slot), at most `limit` hits.
 */
export function search(index: SearchIndex, query: string, opts: { limit?: number; minScore?: number; kinds?: DocKind[] } = {}): SearchHit[] {
  const { limit = 5, minScore = 0.5 } = opts;
  const terms = [...new Set(tokenize(query))];
  if (!terms.length || !index.docs.length) return [];
  const N = index.docs.length;
  const scored: { i: number; score: number }[] = [];
  for (let i = 0; i < N; i++) {
    if (opts.kinds && !opts.kinds.includes(index.docs[i].kind)) continue;
    const f = index.tf[i];
    let score = 0;
    for (const t of terms) {
      const freq = f[t];
      if (!freq) continue;
      const n = index.df[t] ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      score += (idf * (freq * (K1 + 1))) / (freq + K1 * (1 - B + (B * index.len[i]) / (index.avgLen || 1)));
    }
    if (score >= minScore) scored.push({ i, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const hits: SearchHit[] = [];
  for (const { i, score } of scored) {
    const doc = index.docs[i];
    if (seen.has(doc.url)) continue;
    seen.add(doc.url);
    hits.push({ doc, score: Math.round(score * 1000) / 1000, excerpt: bestExcerpt(doc, terms) });
    if (hits.length >= limit) break;
  }
  return hits;
}

/** Every URL the assistant may link to. */
export function knownUrls(index: SearchIndex): Set<string> {
  return new Set(index.docs.map((d) => d.url));
}
