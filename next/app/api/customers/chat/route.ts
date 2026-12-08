import { NextResponse } from "next/server";
import { answerFromKnowledge, knowledgeSystemPrompt, type ChatReply } from "../../shared/chatKnowledge";
import { isRecord, readJsonObject } from "../../shared/utils/request";

export const runtime = "nodejs";

type ChatTurn = { role: "user" | "assistant"; content: string };

function env(name: string) {
  return String(process.env[name] || "").trim();
}

function asTurns(value: unknown): ChatTurn[] {
  if (!Array.isArray(value)) return [];
  const turns: ChatTurn[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    const role = entry.role === "assistant" ? "assistant" : entry.role === "user" ? "user" : null;
    const content = typeof entry.content === "string" ? entry.content.trim() : "";
    if (!role || !content) continue;
    turns.push({ role, content: content.slice(0, 2000) });
    if (turns.length >= 16) break;
  }
  return turns;
}

async function answerWithOpenAI(turns: ChatTurn[], fallback: ChatReply): Promise<ChatReply | null> {
  const key = env("OPENAI_API_KEY");
  if (!key) return null;

  const model = env("OPENAI_CHAT_MODEL") || "gpt-4o-mini";
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      max_tokens: 280,
      messages: [
        { role: "system", content: `${knowledgeSystemPrompt()}\n\nSuggested links: ${fallback.links.map((link) => `${link.label} (${link.href})`).join(", ")}` },
        ...turns.map((turn) => ({ role: turn.role, content: turn.content })),
      ],
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("Chatbot OpenAI request failed", response.status, detail.slice(0, 400));
    return null;
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const reply = String(payload.choices?.[0]?.message?.content || "").trim();
  if (!reply) return null;
  return { reply, links: fallback.links };
}

export async function POST(request: Request) {
  try {
    const body = await readJsonObject(request);
    const turns = asTurns(body.messages);
    const question =
      (typeof body.message === "string" ? body.message.trim() : "") ||
      [...turns].reverse().find((turn) => turn.role === "user")?.content ||
      "";

    if (!question) {
      return NextResponse.json({ success: false, message: "Type a question to continue." }, { status: 400 });
    }

    const history = turns.length ? turns : [{ role: "user" as const, content: question }];
    const fallback = await answerFromKnowledge(question);
    let data = fallback;
    try {
      const generated = await answerWithOpenAI(history, fallback);
      if (generated) data = generated;
    } catch (error) {
      console.error("Chatbot language model failed; using catalog answers", error);
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("Could not answer chatbot question", error);
    return NextResponse.json(
      { success: false, message: "I could not answer just now. Please try again in a moment." },
      { status: 500 },
    );
  }
}
