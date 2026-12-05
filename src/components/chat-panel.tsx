"use client";

import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card, cx } from "./ui";

interface Message {
  role: "user" | "assistant";
  content: string;
}

const SUGGESTIONS = ["Fiyatlarınız nedir?", "Yarın lazer için boş saat var mı?", "Pazar açık mısınız?", "Neredesiniz?"];

export function ChatPanel({ slug, salonName }: { slug: string; salonName: string }) {
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: `Merhaba! Ben ${salonName} asistanıyım. Fiyat, çalışma saatleri ve boş saatler için yazabilirsiniz.` },
  ]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, busy]);

  async function send(content: string) {
    const trimmed = content.trim();
    if (!trimmed || busy) return;
    const next: Message[] = [...messages, { role: "user", content: trimmed }];
    setMessages(next);
    setText("");
    setBusy(true);
    try {
      // The greeting is UI-only; the API expects the conversation to start with the user.
      const history = next.slice(1).slice(-12);
      const res = await fetch(`/api/s/${slug}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      const data = await res.json();
      setMessages([...next, { role: "assistant", content: res.ok ? data.reply : (data.error ?? "Bir sorun oluştu.") }]);
      if (res.ok) setMode(data.mode);
    } catch {
      setMessages([...next, { role: "assistant", content: "Bağlantı sorunu oluştu, lütfen tekrar deneyin." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex h-[640px] max-h-[85vh] flex-col p-0 lg:sticky lg:top-6">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <div className="font-semibold">Asistana sorun</div>
          <div className="text-xs text-good">● 7/24 çevrimiçi</div>
        </div>
        {mode === "demo" && <Badge tone="warn">Demo modu</Badge>}
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-4" aria-live="polite">
        {messages.map((m, i) => (
          <div
            key={i}
            className={cx(
              "max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm",
              m.role === "user" ? "ml-auto rounded-br-sm bg-accent text-accent-ink" : "rounded-bl-sm bg-accent-soft",
            )}
          >
            {m.content}
          </div>
        ))}
        {busy && <div className="w-16 rounded-2xl bg-accent-soft px-3 py-2 text-sm text-muted">…</div>}
        <div ref={endRef} />
      </div>
      <div className="flex gap-2 overflow-x-auto px-4 pb-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => send(s)}
            className="shrink-0 rounded-full border border-line px-3 py-1 text-xs hover:border-accent"
          >
            {s}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input
          aria-label="Mesaj"
          value={text}
          maxLength={1000}
          onChange={(e) => setText(e.target.value)}
          placeholder="Mesaj yazın…"
          className="min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <Button type="submit" disabled={busy || !text.trim()}>
          Gönder
        </Button>
      </form>
      <p className="px-4 pb-3 text-[11px] text-muted">
        Yapay zeka asistanıdır; ad ve telefon gibi bilgileri buraya yazmayın, randevu formunu kullanın.
      </p>
    </Card>
  );
}
