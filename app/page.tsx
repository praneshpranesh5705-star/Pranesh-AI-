"use client";

import { useEffect, useRef, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import { Bot, Plus, Send, Paperclip, Image as ImageIcon, Trash2, Menu, Sparkles, X, MessageSquare, Download, Copy, Mic, Volume2, VolumeX } from "lucide-react";

type Attachment = { name: string; type: string; data: string; preview?: string };
type Message = { id?: string; role: "user" | "assistant"; content: string; attachments?: Attachment[] };
type Chat = { id: string; title: string; messages: Message[]; updatedAt: number };

const STORAGE_KEY = "pranesh-ai-chats-v1";
const starters = [
  ["Learn something", "Explain a difficult topic in simple words with an example."],
  ["Write & create", "Help me write a clear and professional project proposal."],
  ["Understand an image", "I want to upload an image and understand what is in it."],
  ["Build a project", "Help me plan and build a useful website step by step."]
];

export default function Home() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeId, setActiveId] = useState("");
  const [input, setInput] = useState("");
  const [provider, setProvider] = useState("gemini");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [accountId, setAccountId] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [cloudReady, setCloudReady] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState("");
  const recognitionRef = useRef<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const active = chats.find(c => c.id === activeId);
  const messages = active?.messages ?? [];

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Chat[];
        if (Array.isArray(parsed) && parsed.length) {
          const normalized = parsed.map(chat => ({ ...chat, messages: chat.messages.map(message => ({ ...message, id: message.id || crypto.randomUUID() })) }));
          setChats(normalized); setActiveId(normalized[0].id); return;
        }
      }
    } catch { /* Ignore damaged local history and start clean. */ }
    const id = crypto.randomUUID();
    setChats([{ id, title: "New conversation", messages: [], updatedAt: Date.now() }]);
    setActiveId(id);
  }, []);

  useEffect(() => {
    if (chats.length) {
      try {
        const compact = chats.map(chat => ({ ...chat, messages: chat.messages.map(message => ({
          ...message,
          attachments: message.attachments?.map(file => ({ name: file.name, type: file.type, data: "", preview: undefined }))
        })) }));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      } catch { /* Keep the active conversation usable if browser storage is full. */ }
    }
  }, [chats]);


  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      setAccountId(data.user?.id ?? "");
      setAccountEmail(data.user?.email ?? "");
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccountId(session?.user?.id ?? "");
      setAccountEmail(session?.user?.email ?? "");
      if (!session) {
        setCloudReady(false);
        const signedOutChat: Chat = { id: crypto.randomUUID(), title: "New conversation", messages: [], updatedAt: Date.now() };
        setChats([signedOutChat]); setActiveId(signedOutChat.id);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!accountId) { setCloudReady(false); return; }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    async function loadCloudHistory() {
      setCloudReady(false);
      const { data: conversations, error: conversationError } = await supabase!
        .from("pranesh_conversations").select("id,title,updated_at")
        .eq("user_id", accountId).order("updated_at", { ascending: false });
      if (cancelled) return;
      if (conversationError) { setError("Cloud history could not be loaded: " + conversationError.message); return; }
      if (conversations?.length) {
        const ids = conversations.map(item => item.id);
        const { data: cloudMessages, error: messageError } = await supabase!
          .from("pranesh_messages").select("id,conversation_id,role,content,attachments,created_at")
          .eq("user_id", accountId).in("conversation_id", ids).order("created_at", { ascending: true });
        if (cancelled) return;
        if (messageError) { setError("Cloud messages could not be loaded: " + messageError.message); return; }
        const mapped: Chat[] = conversations.map(item => ({
          id: item.id, title: item.title, updatedAt: new Date(item.updated_at).getTime(),
          messages: (cloudMessages || []).filter(message => message.conversation_id === item.id).map(message => ({
            id: message.id, role: message.role as "user" | "assistant", content: message.content,
            attachments: (Array.isArray(message.attachments) ? message.attachments : []).map((file: {name?: string;type?: string}) => ({
              name: file.name || "Attachment", type: file.type || "application/octet-stream", data: ""
            }))
          }))
        }));
        setChats(mapped); setActiveId(mapped[0]?.id || "");
      } else {
        // Never import browser-local history automatically: this device may have
        // been used by another account. Start a clean private cloud conversation.
        const fresh: Chat = { id: crypto.randomUUID(), title: "New conversation", messages: [], updatedAt: Date.now() };
        const { error: createError } = await supabase!.from("pranesh_conversations").insert({
          id: fresh.id, user_id: accountId, title: fresh.title
        });
        if (cancelled) return;
        if (createError) { setError("A cloud conversation could not be created: " + createError.message); return; }
        setChats([fresh]); setActiveId(fresh.id);
      }
      if (!cancelled) setCloudReady(true);
    }
    loadCloudHistory();
    return () => { cancelled = true; };
  }, [accountId]);

  useEffect(() => {
    if (!accountId || !cloudReady || !chats.length) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const persist = async () => {
      const conversations = chats.map(chat => ({
        id: chat.id, user_id: accountId, title: chat.title || "New conversation",
        updated_at: new Date(chat.updatedAt || Date.now()).toISOString()
      }));
      const { error: saveConversationsError } = await supabase.from("pranesh_conversations").upsert(conversations);
      if (saveConversationsError) { setError("Cloud sync paused: " + saveConversationsError.message); return; }
      const messageRows = chats.flatMap(chat => chat.messages.map(message => ({
        id: message.id || crypto.randomUUID(), conversation_id: chat.id, user_id: accountId,
        role: message.role, content: message.content || "",
        attachments: (message.attachments || []).map(file => ({ name: file.name, type: file.type }))
      })));
      if (messageRows.length) {
        const { error: saveMessagesError } = await supabase.from("pranesh_messages").upsert(messageRows);
        if (saveMessagesError) setError("Cloud messages could not be saved: " + saveMessagesError.message);
      }
    };
    persist();
  }, [accountId, cloudReady, chats]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length, busy]);

  useEffect(() => () => {
    recognitionRef.current?.stop?.();
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
  }, []);

  function toggleVoiceInput() {
    if (listening) { recognitionRef.current?.stop?.(); setListening(false); return; }
    const speechWindow = window as any;
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (!Recognition) { setError("Voice input is not supported in this browser. Try the latest Chrome browser."); return; }
    const recognition = new Recognition();
    recognition.lang = navigator.language || "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results as any[]).map((item: any) => item[0]?.transcript || "").join(" ").trim();
      if (transcript) setInput(current => current ? current + " " + transcript : transcript);
    };
    recognition.onerror = (event: any) => setError(event.error === "not-allowed" ? "Microphone permission was denied. Allow microphone access in your browser settings." : "Voice input failed. Please try again.");
    recognition.onend = () => { setListening(false); recognitionRef.current = null; };
    recognitionRef.current = recognition;
    try { recognition.start(); setListening(true); setError(""); }
    catch { setListening(false); setError("Could not start the microphone. Please try again."); }
  }

  function toggleSpeak(messageId: string, text: string) {
    if (!("speechSynthesis" in window)) { setError("Text-to-speech is not supported in this browser."); return; }
    if (speakingId === messageId) { window.speechSynthesis.cancel(); setSpeakingId(""); return; }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = navigator.language || "en-IN";
    utterance.onend = () => setSpeakingId("");
    utterance.onerror = () => setSpeakingId("");
    setSpeakingId(messageId);
    window.speechSynthesis.speak(utterance);
  }

  function newChat() {
    const id = crypto.randomUUID();
    setChats(prev => [{ id, title: "New conversation", messages: [], updatedAt: Date.now() }, ...prev]);
    setActiveId(id); setInput(""); setFiles([]); setError(""); setSidebarOpen(false);
  }

  function selectChat(id: string) { setActiveId(id); setError(""); setSidebarOpen(false); }

  function deleteChat(id: string) {
    const supabase = getSupabaseClient();
    if (accountId && supabase) supabase.from("pranesh_conversations").delete().eq("id", id).then(({ error }) => { if (error) setError("Could not delete cloud conversation: " + error.message); });
    const remaining = chats.filter(c => c.id !== id);
    if (!remaining.length) {
      const next = { id: crypto.randomUUID(), title: "New conversation", messages: [], updatedAt: Date.now() };
      setChats([next]); setActiveId(next.id);
    } else {
      setChats(remaining);
      if (activeId === id) setActiveId(remaining[0].id);
    }
  }

  function exportChat() {
    if (!active) return;
    const lines = [
      "# " + active.title,
      "",
      "Exported from Pranesh AI · " + new Date(active.updatedAt).toLocaleString(),
      "",
      ...active.messages.flatMap(message => [
        "## " + (message.role === "user" ? "You" : "Pranesh AI"),
        "",
        message.content || "",
        ...(message.attachments?.length ? ["", "Attachments: " + message.attachments.map(file => file.name).join(", ")] : []),
        "",
      ]),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = (active.title || "pranesh-ai-chat").replace(/[^a-z0-9-_]+/gi, "-").slice(0, 60) + ".md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const accepted = Array.from(list);
    for (const file of accepted) {
      if (file.size > 5 * 1024 * 1024) { setError(file.name + " is larger than 5 MB. Please choose a smaller file."); continue; }
      const allowed = file.type.startsWith("image/") || ["text/plain", "text/markdown", "application/pdf"].includes(file.type) || /\.(txt|md|pdf)$/i.test(file.name);
      if (!allowed) { setError("Please attach an image, PDF, TXT or Markdown file."); continue; }
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file);
      }).catch(() => "");
      if (data) setFiles(prev => [...prev, { name: file.name, type: file.type || "application/octet-stream", data, preview: file.type.startsWith("image/") ? data : undefined }]);
    }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function sendMessage(text = input) {
    const trimmed = text.trim();
    if ((!trimmed && !files.length) || busy || !activeId) return;
    const outgoing: Message = { id: crypto.randomUUID(), role: "user", content: trimmed, attachments: files };
    const history = [...messages, outgoing];
    setChats(prev => prev.map(c => c.id === activeId ? { ...c, title: c.messages.length ? c.title : (trimmed.slice(0, 42) || "Image conversation"), messages: history, updatedAt: Date.now() } : c));
    setInput(""); setFiles([]); setError(""); setBusy(true);
    try {
      const response = await fetch("/api/chat", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, messages: history.map(m => ({ role: m.role, content: m.content, attachments: m.attachments?.map(({name,type,data}) => ({name,type,data})) })) })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "The request failed. Please try again.");
      setChats(prev => prev.map(c => c.id === activeId ? { ...c, messages: [...c.messages, { id: crypto.randomUUID(), role: "assistant", content: result.reply }], updatedAt: Date.now() } : c));
    } catch (e) {
      const message = e instanceof Error ? e.message : "Something went wrong.";
      setError(message);
    } finally { setBusy(false); }
  }

  return <main className="app-shell">
    <aside className={sidebarOpen ? "sidebar open" : "sidebar"}>
      <div className="brand"><div className="brand-mark"><Sparkles size={18}/></div><span>Pranesh <b>AI</b></span><button className="icon-button close-sidebar" onClick={() => setSidebarOpen(false)} aria-label="Close sidebar"><X size={17}/></button></div>
      <button className="new-chat" onClick={newChat}><Plus size={17}/> New chat <span>⌘ K</span></button>
      <div className="side-caption">YOUR WORKSPACE</div>
      <div className="chat-list">{chats.map(chat => <div className={chat.id === activeId ? "chat-row selected" : "chat-row"} key={chat.id}><button className="chat-select" onClick={() => selectChat(chat.id)}><MessageSquare size={15}/><span>{chat.title}</span></button><button className="delete-chat" onClick={() => deleteChat(chat.id)} aria-label="Delete conversation"><Trash2 size={14}/></button></div>)}</div>
      <div className="sidebar-bottom"><a className="account-entry" href="/account">{accountId ? "☁ Cloud sync · " + accountEmail : "Sign in · Account & cloud sync →"}</a><div className="profile"><div className="profile-avatar">P</div><div><strong>Personal workspace</strong><small>Free plan · API usage may apply</small></div></div><p>Your conversations are saved in this browser.</p></div>
    </aside>
    {sidebarOpen && <button className="scrim" onClick={() => setSidebarOpen(false)} aria-label="Close menu"/>}
    <section className="main-panel">
      <header className="topbar"><div className="top-left"><button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={19}/></button><div className="mobile-brand">Pranesh <b>AI</b></div><span className="top-label">PERSONAL INTELLIGENCE</span><div className="top-status"><i/> Systems ready</div></div><div className="top-right"><button className="export-button" onClick={exportChat} disabled={!messages.length} title="Export this conversation as Markdown"><Download size={14}/> Export</button><span className="model-label">Model provider</span><select value={provider} onChange={e => setProvider(e.target.value)} aria-label="AI provider"><option value="gemini">Google Gemini</option><option value="groq">Groq</option><option value="openrouter">OpenRouter</option></select></div></header>
      <div className="conversation">
        {messages.length === 0 ? <div className="welcome"><div className="welcome-icon"><Bot size={27}/></div><div className="eyebrow"><span className="eyebrow-line"/> YOUR PERSONAL AI WORKSPACE</div><h1>Your ideas deserve<br/><span>intelligence.</span></h1><p className="welcome-copy">A clearer way to think, create and get things done. Start a conversation with your personal AI workspace.</p><div className="starter-grid">{starters.map(([title, prompt]) => <button key={title} className="starter-card" onClick={() => setInput(prompt)}><strong>{title}</strong><span>{prompt}</span></button>)}</div></div> : <div className="messages">{messages.map((m, i) => <article className={"message " + m.role} key={i}><div className="message-avatar">{m.role === "assistant" ? <Sparkles size={16}/> : "P"}</div><div className="message-content"><div className="message-heading"><div className="message-name">{m.role === "assistant" ? "PRANESH AI" : "YOU"}</div>{m.role === "assistant" && <><button className="copy-message" onClick={() => toggleSpeak(m.id || String(i), m.content)} aria-label={speakingId === (m.id || String(i)) ? "Stop reading response" : "Read response aloud"} title={speakingId === (m.id || String(i)) ? "Stop reading" : "Read aloud"}>{speakingId === (m.id || String(i)) ? <VolumeX size={13}/> : <Volume2 size={13}/>}</button><button className="copy-message" onClick={() => navigator.clipboard.writeText(m.content).catch(() => setError("Clipboard access is unavailable in this browser."))} aria-label="Copy response" title="Copy response"><Copy size={13}/></button></>}</div>{m.attachments?.length ? <div className="message-files">{m.attachments.map((f,j) => f.type.startsWith("image/") ? <img key={j} src={f.preview || f.data} alt={f.name}/> : <span key={j}>📎 {f.name}</span>)}</div> : null}<p>{m.content}</p></div></article>)}{busy && <article className="message assistant"><div className="message-avatar"><Sparkles size={16}/></div><div className="message-content"><div className="message-name">PRANESH AI</div><div className="typing"><i/><i/><i/></div></div></article>}<div ref={endRef}/></div>}
        <div className="composer-area"><div className="composer">
          {files.length > 0 && <div className="pending-files">{files.map((f,i) => <div className="pending-file" key={i}>{f.type.startsWith("image/") ? <ImageIcon size={14}/> : <Paperclip size={14}/>}<span>{f.name}</span><button onClick={() => setFiles(prev => prev.filter((_,j) => j !== i))} aria-label={"Remove " + f.name}><X size={13}/></button></div>)}</div>}
          <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="Message Pranesh AI..." rows={2} aria-label="Message Pranesh AI"/>
          <div className="composer-tools"><div className="tool-left"><button className="tool-button" onClick={() => fileRef.current?.click()}><Paperclip size={16}/> Attach</button><button className={listening ? "tool-button voice-active" : "tool-button"} onClick={toggleVoiceInput} aria-label={listening ? "Stop voice input" : "Start voice input"} title={listening ? "Listening… tap to stop" : "Speak your message"}><Mic size={16}/>{listening ? "Listening…" : "Voice"}</button><span className="attach-hint">Images · PDF · TXT · MD</span></div><button className="send-button" onClick={() => sendMessage()} disabled={busy || (!input.trim() && !files.length)} aria-label="Send message">{busy ? "Thinking…" : <>Send <Send size={15}/></>}</button></div>
          <input ref={fileRef} type="file" accept="image/*,.pdf,.txt,.md" multiple hidden onChange={e => addFiles(e.target.files)}/>
        </div><div className="disclaimer">Pranesh AI can make mistakes. Check important information. Avoid sharing sensitive personal data.</div>{error && <div className="error-message">{error}<button onClick={() => setError("")} aria-label="Dismiss error"><X size={14}/></button></div>}</div>
      </div>
    </section>
  </main>;
}
