import { convertConfig } from "../../src/core/converter.mjs";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type"
};

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost({ request }) {
  try {
    const body = await request.json();
    const { input = "", sourceFormat = "auto", targetFormat = "cursor" } = body || {};
    if (!String(input).trim()) {
      return Response.json({ error: "Input configuration is required." }, { status: 400, headers: CORS_HEADERS });
    }
    const result = convertConfig({ input: String(input), sourceFormat, targetFormat });
    return Response.json(result, { headers: CORS_HEADERS });
  } catch (err) {
    return Response.json({ error: err.message || "Conversion failed." }, { status: 400, headers: CORS_HEADERS });
  }
}
