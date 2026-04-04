import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

export const runtime = "nodejs";

interface UploadedFile {
  name: string;
  content: string;
  mimeType: string;
}

const SYSTEM_PROMPT = `You are a strategic scenario synthesis engine. Given documents provided by the user, extract and synthesize a rich, detailed strategic scenario description suitable for a multi-agent simulation engine.

Your output must be a single coherent scenario paragraph (150-300 words) that:
- Describes the organization, players, or entities involved
- States the core challenge, tension, or objective
- Mentions key constraints (time, budget, competitive landscape, resources)
- Frames it as a situation that multiple strategic agents could debate and analyze
- Avoids jargon and is written in clear business/strategic language

Return ONLY the scenario text. No headings, no bullet points, no preamble like "Here is the scenario:" — just the scenario paragraph itself.`;

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY is not configured" },
      { status: 500 }
    );
  }

  let body: { files: UploadedFile[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { files } = body;
  if (!files || files.length === 0) {
    return NextResponse.json({ error: "No files provided" }, { status: 400 });
  }

  const client = new Anthropic({ apiKey });

  const filesSummary = files
    .map((f) => `--- File: ${f.name} ---\n${f.content}`)
    .join("\n\n");

  const userPrompt = `Here are the uploaded documents:\n\n${filesSummary}\n\nSynthesize these into a strategic simulation scenario.`;

  try {
    const message = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userPrompt }],
    });

    const scenario =
      message.content[0].type === "text" ? message.content[0].text.trim() : "";

    return NextResponse.json({ scenario });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Anthropic API error";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
