interface ChatMessage {
  id: string;
  tenant: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
}

const CHAT_BUCKETS = new Map<string, ChatMessage[]>();
const TTL_MS = 10_000; // 10 seconds expiration

function cleanupMessages(messages: ChatMessage[]): ChatMessage[] {
  const now = Date.now();
  return messages.filter((msg) => now - msg.timestamp < TTL_MS);
}

export async function GET({ url }: { url: URL }) {
  const tenant = url.searchParams.get("tenant") || "9xm";
  let messages = CHAT_BUCKETS.get(tenant) || [];

  messages = cleanupMessages(messages);
  CHAT_BUCKETS.set(tenant, messages);

  return new Response(JSON.stringify({ messages, serverTime: Date.now() }), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

export async function POST({ request, url }: { request: Request; url: URL }) {
  try {
    const body = await request.json();
    const tenant = body.tenant || url.searchParams.get("tenant") || "9xm";
    const senderId = body.senderId || "anon";
    const rawName = (body.senderName || "Listener").trim();
    const senderName = rawName ? rawName.slice(0, 20) : "Listener";
    const text = (body.text || "").trim().slice(0, 150);

    if (!text) {
      return new Response(JSON.stringify({ error: "Empty message" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    let messages = CHAT_BUCKETS.get(tenant) || [];
    messages = cleanupMessages(messages);

    const newMessage: ChatMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      tenant,
      senderId,
      senderName,
      text,
      timestamp: Date.now(),
    };

    messages.push(newMessage);
    CHAT_BUCKETS.set(tenant, messages);

    return new Response(JSON.stringify({ success: true, message: newMessage, messages, serverTime: Date.now() }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: "Invalid payload" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
}
