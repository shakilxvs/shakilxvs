import { getAssistantIndex } from "@/modules/assistant/server";

/**
 * The assistant's search index as static JSON. Prerendered at build time (which also fills the
 * data cache the chat route reads) and rebuilt when published content changes.
 */
export const dynamic = "force-static";

export async function GET() {
  const index = await getAssistantIndex();
  return Response.json(
    { version: index.version, docs: index.docs.length, urls: index.docs.map((d) => d.url) },
    { headers: { "X-Robots-Tag": "noindex" } },
  );
}
