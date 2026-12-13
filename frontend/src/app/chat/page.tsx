"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import { MessageCircle, Plus, Search, Send, UserRound, X } from "lucide-react";
import AppShell from "../components/AppShell";
import { api, apiBaseUrl } from "../lib/api";

type Person = { _id: string; name: string; employeeId?: string; role?: string };
type Conversation = {
  _id: string;
  name?: string;
  type: string;
  members: Array<Person | string>;
  updatedAt?: string;
};
type ChatMessage = {
  _id: string;
  text: string;
  createdAt: string;
  sender?: Person | string;
};

function idOf(person: Person | string) {
  return typeof person === "string" ? person : person._id;
}

function conversationName(conversation: Conversation, userId: string) {
  if (conversation.type === "DIRECT") {
    const otherPerson = conversation.members.find(member => idOf(member) !== userId);
    return typeof otherPerson === "string" ? "Employee" : otherPerson?.name || "Direct message";
  }
  return conversation.name || conversation.type.replaceAll("_", " ");
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "U";
}

function messageTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata"
  }).format(new Date(value));
}

export default function Chat() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [employees, setEmployees] = useState<Person[]>([]);
  const [currentUserId, setCurrentUserId] = useState("");
  const [activeId, setActiveId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [conversationSearch, setConversationSearch] = useState("");
  const [employeeSearch, setEmployeeSearch] = useState("");
  const [showNewChat, setShowNewChat] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [startingEmployee, setStartingEmployee] = useState("");
  const [sending, setSending] = useState(false);
  const [connectionState, setConnectionState] = useState<"connecting" | "connected" | "offline">("connecting");
  const [error, setError] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activeConversation = conversations.find(conversation => conversation._id === activeId) || null;

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api("/conversations"),
      api("/conversations/employee-options"),
      api("/auth/me")
    ]).then(([conversationData, employeeData, me]) => {
      if (cancelled) return;
      const loadedConversations = conversationData.conversations || [];
      setConversations(loadedConversations);
      setEmployees(employeeData.employees || []);
      setCurrentUserId(me.user?._id || me.user?.id || "");
      if (loadedConversations[0]) setActiveId(loadedConversations[0]._id);
    }).catch(problem => {
      if (!cancelled) setError(problem instanceof Error ? problem.message : "Could not load chats.");
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }

    let cancelled = false;
    setLoadingMessages(true);
    setError("");
    api(`/conversations/${activeId}/messages`).then(data => {
      if (!cancelled) setMessages(data.messages || []);
    }).catch(problem => {
      if (!cancelled) setError(problem instanceof Error ? problem.message : "Could not load messages.");
    }).finally(() => {
      if (!cancelled) setLoadingMessages(false);
    });
    return () => { cancelled = true; };
  }, [activeId]);

  useEffect(() => {
    if (!activeId) return;
    const socket = io(apiBaseUrl || "http://localhost:4000", { withCredentials: true });
    socket.on("connect", () => {
      setConnectionState("connected");
      socket.emit("conversation:join", activeId);
    });
    socket.on("disconnect", () => setConnectionState("offline"));
    socket.on("connect_error", () => setConnectionState("offline"));
    socket.on("message:new", (event: { conversationId: string; message: ChatMessage }) => {
      if (event.conversationId !== activeId) return;
      setMessages(current => current.some(message => message._id === event.message._id)
        ? current
        : [...current, event.message]);
      setConversations(current => [...current].sort((first, second) =>
        first._id === activeId ? -1 : second._id === activeId ? 1 : 0
      ));
    });
    return () => { socket.disconnect(); };
  }, [activeId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const filteredConversations = useMemo(() => conversations.filter(conversation =>
    conversationName(conversation, currentUserId).toLowerCase().includes(conversationSearch.toLowerCase())
  ), [conversations, conversationSearch, currentUserId]);
  const filteredEmployees = useMemo(() => employees.filter(employee =>
    `${employee.name} ${employee.employeeId || ""}`.toLowerCase().includes(employeeSearch.toLowerCase())
  ), [employees, employeeSearch]);

  async function startConversation(employee: Person) {
    setStartingEmployee(employee._id);
    setError("");
    try {
      const data = await api("/conversations", {
        method: "POST",
        body: JSON.stringify({ employeeId: employee._id })
      });
      setConversations(current => [data.conversation, ...current.filter(item => item._id !== data.conversation._id)]);
      setActiveId(data.conversation._id);
      setShowNewChat(false);
      setEmployeeSearch("");
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not start this chat.");
    } finally {
      setStartingEmployee("");
    }
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const messageText = text.trim();
    if (!activeConversation || !messageText || sending) return;

    setSending(true);
    setError("");
    try {
      const data = await api(`/conversations/${activeConversation._id}/messages`, {
        method: "POST",
        body: JSON.stringify({ text: messageText })
      });
      setMessages(current => current.some(message => message._id === data.message._id)
        ? current
        : [...current, data.message]);
      setText("");
      setConversations(current => [...current].sort((first, second) =>
        first._id === activeConversation._id ? -1 : second._id === activeConversation._id ? 1 : 0
      ));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Could not send this message.");
    } finally {
      setSending(false);
    }
  }

  const activeName = activeConversation ? conversationName(activeConversation, currentUserId) : "";

  return <AppShell>
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-sm font-semibold uppercase tracking-[0.14em] text-blue-700">Conversations</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-950">Team Chat</h1>
        <p className="mt-2 text-sm text-slate-600">Start a direct conversation with any active employee.</p>
      </div>
      <button type="button" onClick={() => { setShowNewChat(value => !value); setError(""); }} className="inline-flex items-center gap-2 rounded-lg bg-[#316fea] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
        {showNewChat ? <X size={17} /> : <Plus size={17} />}
        {showNewChat ? "Close" : "New chat"}
      </button>
    </div>

    {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</div>}

    <section className="grid min-h-[520px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:h-[min(70vh,760px)] md:grid-cols-[320px_1fr]">
      <aside className="flex min-h-0 flex-col border-b border-slate-200 md:border-b-0 md:border-r">
        <div className="border-b border-slate-100 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">{showNewChat ? "Start a chat" : "Your chats"}</h2>
            <span className="text-xs text-slate-500">{showNewChat ? employees.length : conversations.length}</span>
          </div>
          <label className="relative block">
            <Search size={16} className="absolute left-3 top-3 text-slate-400" />
            <input
              aria-label={showNewChat ? "Search employees" : "Search chats"}
              value={showNewChat ? employeeSearch : conversationSearch}
              onChange={event => showNewChat ? setEmployeeSearch(event.target.value) : setConversationSearch(event.target.value)}
              placeholder={showNewChat ? "Find an employee" : "Search chats"}
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </label>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {loading ? <p className="p-4 text-sm text-slate-500">Loading chats…</p> : showNewChat ? (
            filteredEmployees.length ? filteredEmployees.map(employee => (
              <button key={employee._id} type="button" disabled={Boolean(startingEmployee)} onClick={() => startConversation(employee)} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-blue-50 disabled:opacity-60">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-blue-100 text-sm font-bold text-blue-800">{initials(employee.name)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900">{employee.name}</span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">{employee.employeeId || employee.role || "Active employee"}</span>
                </span>
                <MessageCircle size={16} className="text-blue-600" />
              </button>
            )) : <p className="p-4 text-sm text-slate-500">No active employees match that search.</p>
          ) : filteredConversations.length ? filteredConversations.map(conversation => {
            const name = conversationName(conversation, currentUserId);
            return <button key={conversation._id} type="button" onClick={() => setActiveId(conversation._id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ${activeId === conversation._id ? "bg-blue-50" : "hover:bg-slate-50"}`}>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-bold text-slate-700">{initials(name)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900">{name}</span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">{conversation.type === "DIRECT" ? "Direct message" : conversation.type.replaceAll("_", " ")}</span>
              </span>
            </button>;
          }) : <div className="p-5 text-center">
            <MessageCircle size={24} className="mx-auto text-slate-300" />
            <p className="mt-2 text-sm font-medium text-slate-700">{conversationSearch ? "No chats match your search." : "No conversations yet."}</p>
            {!conversationSearch && <button type="button" onClick={() => setShowNewChat(true)} className="mt-2 text-sm font-semibold text-blue-700 hover:underline">Start a chat</button>}
          </div>}
        </div>
      </aside>

      <div className="flex min-h-[360px] min-w-0 flex-col">
        {activeConversation ? <>
          <header className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-blue-100 text-sm font-bold text-blue-800">{initials(activeName)}</span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-bold text-slate-950">{activeName}</h2>
              <p className="text-xs text-slate-500">{activeConversation.type === "DIRECT" ? "Direct message" : activeConversation.type.replaceAll("_", " ")}</p>
            </div>
            <span className={`inline-flex items-center gap-1.5 text-xs ${connectionState === "connected" ? "text-green-700" : "text-slate-500"}`}>
              <span className={`h-2 w-2 rounded-full ${connectionState === "connected" ? "bg-green-500" : "bg-slate-300"}`} />
              {connectionState === "connected" ? "Live" : "Connecting"}
            </span>
          </header>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/60 p-4 sm:p-6" aria-live="polite">
            {loadingMessages ? <p className="text-center text-sm text-slate-500">Loading messages…</p> : messages.length ? messages.map(message => {
              const isOwn = Boolean(message.sender && idOf(message.sender) === currentUserId);
              const senderName = typeof message.sender === "string" ? "Employee" : message.sender?.name || "Employee";
              return <div key={message._id} className={`flex ${isOwn ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm sm:max-w-[70%] ${isOwn ? "rounded-br-md bg-blue-600 text-white" : "rounded-bl-md border border-slate-200 bg-white text-slate-900"}`}>
                  {!isOwn && <p className="mb-1 text-xs font-semibold text-blue-700">{senderName}</p>}
                  <p className="whitespace-pre-wrap break-words text-sm">{message.text}</p>
                  <time className={`mt-1 block text-right text-[10px] ${isOwn ? "text-blue-100" : "text-slate-400"}`}>{messageTime(message.createdAt)}</time>
                </div>
              </div>;
            }) : <div className="grid h-full place-items-center text-center">
              <div><MessageCircle size={28} className="mx-auto text-slate-300" /><p className="mt-2 text-sm font-medium text-slate-700">This is the start of your conversation.</p><p className="mt-1 text-xs text-slate-500">Send a message to get things going.</p></div>
            </div>}
            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={sendMessage} className="flex items-end gap-2 border-t border-slate-100 p-3 sm:p-4">
            <input
              aria-label="Write a message"
              maxLength={4000}
              value={text}
              onChange={event => setText(event.target.value)}
              placeholder="Write a message…"
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
            <button type="submit" disabled={!text.trim() || sending} aria-label="Send message" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#316fea] text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              <Send size={17} />
            </button>
          </form>
        </> : <div className="grid flex-1 place-items-center p-8 text-center">
          <div>
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-blue-50 text-blue-700"><UserRound size={25} /></span>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Your conversations</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">Choose a chat or start a new direct conversation with any active employee.</p>
            <button type="button" onClick={() => setShowNewChat(true)} className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#316fea] px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"><Plus size={16} /> Start a chat</button>
          </div>
        </div>}
      </div>
    </section>
  </AppShell>;
}
