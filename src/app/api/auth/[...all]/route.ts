import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

// Handler is built per request so `next build` never needs auth secrets or a database.
export async function GET(request: Request) {
  return toNextJsHandler(getAuth()).GET(request);
}

export async function POST(request: Request) {
  return toNextJsHandler(getAuth()).POST(request);
}
