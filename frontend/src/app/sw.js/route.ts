import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Next generates this response once per build. Every deployment gets a new
// worker revision even when the worker template itself has not changed.
export const dynamic = "force-static";

export async function GET() {
  let source: string;
  try {
    const worker = process.env.NODE_ENV === "development" ? "development-service-worker.js" : "service-worker.js";
    source = await readFile(join(process.cwd(), "src/pwa", worker), "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return new Response(`const BUILD_VERSION = ${JSON.stringify(new Date().toISOString())};\n${source}`, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      "Service-Worker-Allowed": "/",
    },
  });
}
