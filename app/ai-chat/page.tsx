"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { AppShell } from "@/src/components/app-shell";
import { getCurrentUser } from "@/src/lib/supabase/data";

const suggestedPrompts = [
  "Help me plan my day using my open tasks",
  "What should I focus on next?",
  "Break a big project into clear next steps",
  "Create a task to review my priorities",
];

function restoreMessages(raw: string): UIMessage[] {
  const saved: unknown = JSON.parse(raw);
  if (!Array.isArray(saved)) return [];

  return saved.flatMap((value): UIMessage[] => {
    if (!value || typeof value !== "object") return [];
    const record = value as Record<string, unknown>;
    if (
      typeof record.id !== "string" ||
      (record.role !== "user" && record.role !== "assistant") ||
      !Array.isArray(record.parts)
    ) return [];

    const text = record.parts.flatMap((part) => {
      if (!part || typeof part !== "object") return [];
      const item = part as Record<string, unknown>;
      return item.type === "text" && typeof item.text === "string" ? [item.text] : [];
    }).join("");

    return text ? [{ id: record.id, role: record.role, parts: [{ type: "text", text }] }] : [];
  });
}

function messageText(message: UIMessage) {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

export default function AiChatPage() {
  const [draft, setDraft] = useState("");
  const [historyKey, setHistoryKey] = useState("");
  const [historyReady, setHistoryReady] = useState(false);
  const [accountName, setAccountName] = useState("");
  const [requestError, setRequestError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const transport = useMemo(() => new DefaultChatTransport({ api: "/api/assistant" }), []);
  const { messages, setMessages, sendMessage, status, error, clearError } = useChat({ transport });
  const isSending = status === "submitted" || status === "streaming";

  useEffect(() => {
    let active = true;

    async function loadHistory() {
      try {
        const user = await getCurrentUser();
        if (!user) throw new Error("Sign in again to open your private AI workspace.");
        const key = `zenvyx-ai-history:${user.id}`;
        const saved = window.localStorage.getItem(key);
        if (!active) return;
        if (saved) {
          try {
            setMessages(restoreMessages(saved).slice(-40));
          } catch {
            window.localStorage.removeItem(key);
            setRequestError("Saved conversation history was unreadable and has been cleared.");
          }
        }
        setAccountName(user.user_metadata?.full_name?.trim() || user.email?.split("@")[0] || "");
        setHistoryKey(key);
      } catch (loadError) {
        if (active) setRequestError(loadError instanceof Error ? loadError.message : "The assistant workspace could not be opened.");
      } finally {
        if (active) setHistoryReady(true);
      }
    }

    void loadHistory();
    return () => {
      active = false;
    };
  }, [setMessages]);

  useEffect(() => {
    if (!historyReady || !historyKey) return;
    try {
      const saved = messages.slice(-40).map((message) => ({
        id: message.id,
        role: message.role,
        parts: [{ type: "text", text: messageText(message) }],
      }));
      window.localStorage.setItem(historyKey, JSON.stringify(saved));
    } catch {
      window.setTimeout(() => setRequestError("Conversation history could not be saved in this browser."), 0);
    }
  }, [historyKey, historyReady, messages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending]);

  async function sendPrompt(value: string) {
    const content = value.trim();
    if (!content || isSending) return;
    setRequestError("");
    clearError();
    setDraft("");
    try {
      await sendMessage({ text: content });
    } catch (sendError) {
      setRequestError(sendError instanceof Error ? sendError.message : "The assistant could not complete that request.");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendPrompt(draft);
  }

  function clearConversation() {
    setMessages([]);
    clearError();
    setRequestError("");
    if (historyKey) window.localStorage.removeItem(historyKey);
  }

  return (
    <AppShell active="ai">
      <header className="flex flex-col gap-3 border-b border-[#dbe4ef] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-[#1664d8]">A private space to think out loud</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Zenvyx AI</h1>
          <p className="mt-2 max-w-2xl text-sm text-[#60738c]">Plan your day, work through a challenge, or create tasks with an assistant grounded in your own workspace.</p>
        </div>
        {messages.length > 0 && <button type="button" onClick={clearConversation} className="w-fit rounded-lg border border-[#dbe4ef] px-3 py-2 text-xs font-medium text-[#60738c] transition hover:bg-[#f5f8fc]">Clear conversation</button>}
      </header>

      <div className="mt-6 grid min-h-[min(68vh,720px)] gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
        <section className="flex min-h-[540px] flex-col overflow-hidden rounded-2xl border border-[#dbe4ef] bg-white shadow-sm" aria-label="Chat with Zenvyx AI">
          <div className="flex items-center justify-between gap-3 border-b border-[#edf1f6] px-4 py-4 sm:px-5">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#286be0] to-[#7558e8] font-semibold text-white shadow-sm" aria-hidden="true">Z</span>
              <div><p className="text-sm font-semibold">Your productivity partner</p><p className="text-xs text-[#7b8da5]">{accountName ? `Private workspace for ${accountName}` : "Private workspace"}</p></div>
            </div>
            <span className="rounded-full bg-[#f1f5fa] px-3 py-1 text-[10px] font-medium text-[#60738c]">AI provider required</span>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6" aria-live="polite">
            {messages.length === 0 && (
              <div className="mx-auto max-w-xl py-6 text-center sm:py-12">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#eaf2ff] to-[#f0eaff] text-2xl text-[#6555c7]" aria-hidden="true">✦</div>
                <h2 className="mt-4 text-lg font-semibold">What would make today clearer?</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#7b8da5]">The assistant can read your own tasks and goals, and can create a task when you ask. Choose a starting point or write your own.</p>
                <div className="mt-5 grid gap-2 text-left sm:grid-cols-2">
                  {suggestedPrompts.map((prompt) => <button key={prompt} type="button" onClick={() => void sendPrompt(prompt)} disabled={isSending} className="rounded-xl border border-[#dbe4ef] bg-white px-3 py-3 text-left text-xs leading-5 text-[#48627e] transition hover:-translate-y-0.5 hover:border-[#9dbbec] hover:bg-[#f8fbff] disabled:opacity-50">{prompt}<span className="float-right ml-2 text-[#286be0]" aria-hidden="true">↗</span></button>)}
                </div>
              </div>
            )}

            {messages.map((message) => (
              <article key={message.id} className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                {message.role !== "user" && <span className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eaf2ff] text-xs font-semibold text-[#286be0]" aria-hidden="true">Z</span>}
                <div className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[78%] ${message.role === "user" ? "rounded-br-sm bg-[#286be0] text-white" : "rounded-bl-sm bg-[#f1f5fa] text-[#243b5a]"}`}>
                  {message.parts.map((part, index) => {
                    if (part.type === "text") return <span key={`${message.id}-text-${index}`} className="whitespace-pre-wrap">{part.text}</span>;
                    if (part.type.startsWith("tool-")) return <p key={`${message.id}-tool-${index}`} className="mt-2 border-t border-current/10 pt-2 text-xs opacity-70">Workspace action: {part.type.replace("tool-", "")}{"state" in part && part.state === "output-available" ? " complete" : " in progress"}</p>;
                    return null;
                  })}
                </div>
              </article>
            ))}

            {isSending && <div className="flex items-center gap-3" role="status"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#eaf2ff] text-xs text-[#286be0]">Z</span><div className="flex items-center gap-1 rounded-2xl rounded-bl-sm bg-[#f1f5fa] px-4 py-3 text-xs text-[#7b8da5]"><span>Thinking</span><span className="animate-pulse">···</span></div></div>}
            {(requestError || error) && <p className="rounded-xl border border-[#f1c1bc] bg-[#fff7f6] p-3 text-sm text-[#8f2d24]" role="alert">{requestError || error?.message}</p>}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2 border-t border-[#edf1f6] p-3 sm:gap-3 sm:p-4">
            <label className="sr-only" htmlFor="assistant-message">Message Zenvyx AI</label>
            <input id="assistant-message" value={draft} onChange={(event) => setDraft(event.target.value)} disabled={isSending || !historyReady} className="min-w-0 flex-1 rounded-xl border border-[#dbe4ef] px-3 py-3 text-sm outline-none transition placeholder:text-[#9aabc0] focus:border-[#1664d8] focus:ring-4 focus:ring-[#5b9bea]/10 sm:px-4" placeholder="Ask a question or describe a task…" />
            <button type="submit" disabled={isSending || !draft.trim() || !historyReady} className="rounded-xl bg-[#155fcf] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#104fae] disabled:cursor-not-allowed disabled:opacity-50 sm:px-5">{isSending ? "Sending…" : "Send"}</button>
          </form>
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-[#dbe4ef] bg-white p-5 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#7b8da5]">What it can do</p>
            <div className="mt-4 space-y-3 text-sm text-[#48627e]"><p>Plan around your open tasks and deadlines.</p><p>Break a project into manageable next steps.</p><p>Create tasks when you explicitly ask.</p><p>Use your goals and completed focus sessions as context.</p></div>
          </section>
          <section className="rounded-2xl border border-[#dbe4ef] bg-[#f8fbff] p-4">
            <p className="text-xs font-semibold text-[#48627e]">Conversation privacy</p>
            <p className="mt-1 text-xs leading-5 text-[#7b8da5]">Your context is loaded on the server for your signed-in account. Conversation text is stored only in this browser.</p>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}
