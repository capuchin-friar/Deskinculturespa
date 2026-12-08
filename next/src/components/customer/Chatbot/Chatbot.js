"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { IoChatbubbleEllipsesOutline, IoClose, IoSend } from "react-icons/io5";
import { baseApi } from "@/app/api/shared/config";
import "./styles/xxl.css";
import "./styles/mobile.css";
import "./styles/tablet.css";
import "./styles/ipad.css";

const STORAGE_KEY = "dsc_site_chat";
const SUGGESTIONS = [
  "Where are you located?",
  "How do I book a treatment?",
  "Show me products",
  "Do I need a consultation?",
  "Shipping and returns",
];

const WELCOME = {
  role: "assistant",
  content:
    "Hi, I am the DeSkinCulture assistant. Ask about treatments, products, consultations, bookings, or how to visit us.",
  links: [
    { label: "Services", href: "/services" },
    { label: "Store", href: "/store" },
    { label: "Contact", href: "/contact" },
  ],
};

function loadMessages() {
  if (typeof window === "undefined") return [WELCOME];
  try {
    const stored = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "[]");
    if (Array.isArray(stored) && stored.length > 0) return stored;
  } catch {
    /* ignore */
  }
  return [WELCOME];
}

export function Chatbot() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [ready, setReady] = useState(false);
  const listRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    setMessages(loadMessages());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-20)));
    } catch {
      /* ignore */
    }
  }, [messages, ready]);

  useEffect(() => {
    const node = listRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, open, busy]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    inputRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const send = async (text) => {
    const content = String(text || "").trim();
    if (!content || busy) return;
    const nextMessages = [...messages, { role: "user", content }];
    setMessages(nextMessages);
    setDraft("");
    setBusy(true);
    try {
      const { data } = await baseApi.post("customers/chat", {
        message: content,
        messages: nextMessages.map((entry) => ({ role: entry.role, content: entry.content })),
      });
      if (!data?.success) throw new Error(data?.message || "Could not send that message.");
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: data.data?.reply || "I could not find an answer for that.",
          links: Array.isArray(data.data?.links) ? data.data.links : [],
        },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content:
            error?.response?.data?.message ||
            error?.message ||
            "I could not answer just now. Please try again, or use the contact page.",
          links: [{ label: "Contact us", href: "/contact" }],
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dsc-chatbot">
      {open && (
        <section className="dsc-chatbot-panel" aria-label="DeSkinCulture chat">
          <header className="dsc-chatbot-header">
            <div>
              <p>DeSkinCulture</p>
              <h2>Ask us anything</h2>
            </div>
            <button type="button" className="dsc-chatbot-icon-btn" onClick={() => setOpen(false)} aria-label="Close chat">
              <IoClose />
            </button>
          </header>

          <div className="dsc-chatbot-thread" ref={listRef}>
            {messages.map((entry, index) => (
              <article key={`${entry.role}-${index}`} className={`dsc-chatbot-bubble dsc-chatbot-bubble--${entry.role}`}>
                <p>{entry.content}</p>
                {Array.isArray(entry.links) && entry.links.length > 0 && (
                  <div className="dsc-chatbot-links">
                    {entry.links.map((link) => (
                      <Link key={`${link.href}-${link.label}`} href={link.href} onClick={() => setOpen(false)}>
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}
              </article>
            ))}
            {busy && (
              <p className="dsc-chatbot-status" aria-live="polite">Thinking…</p>
            )}
          </div>

          <div className="dsc-chatbot-suggestions" aria-label="Suggested questions">
            {SUGGESTIONS.map((suggestion) => (
              <button key={suggestion} type="button" onClick={() => send(suggestion)} disabled={busy}>
                {suggestion}
              </button>
            ))}
          </div>

          <form
            className="dsc-chatbot-composer"
            onSubmit={(event) => {
              event.preventDefault();
              send(draft);
            }}
          >
            <label className="visually-hidden" htmlFor="dsc-chatbot-input">Your question</label>
            <input
              id="dsc-chatbot-input"
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Ask about treatments, products, visits…"
              maxLength={500}
              autoComplete="off"
              disabled={busy}
            />
            <button type="submit" disabled={busy || !draft.trim()} aria-label="Send message">
              <IoSend />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className={`dsc-chatbot-toggle${open ? " is-open" : ""}`}
        aria-expanded={open}
        aria-label={open ? "Close chat" : "Open chat"}
        onClick={() => setOpen((current) => !current)}
      >
        {open ? <IoClose /> : <IoChatbubbleEllipsesOutline />}
      </button>
    </div>
  );
}
