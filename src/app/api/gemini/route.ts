import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

export const runtime = "nodejs";

interface UploadedFile {
  name: string;
  content: string;
  mimeType: string;
}

const SYSTEM_PROMPT = `From the user's documents, write one strategic scenario paragraph (about 90–140 words): who is involved, the central conflict or goal, and one or two hard constraints (time, money, competition, or resources). Plain, concrete language—interesting enough that multiple advisors could disagree on what to do. Output only that paragraph—no title, bullets, or preamble.`;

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

  const userPrompt = `Documents:\n\n${filesSummary}\n\n→ One scenario paragraph.`;

  try {
    const message = await client.messages.create({
      model: "claude-haiku-4-5",
      max_tokens: 384,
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
