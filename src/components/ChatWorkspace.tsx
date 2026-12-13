import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Check,
  Copy,
  Download,
  Moon,
  PanelLeft,
  Pencil,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Sun,
} from 'lucide-react';
import {
  DEFAULT_SYSTEM_INSTRUCTION,
  STARTER_PROMPTS,
  type ChatMessage,
  type Conversation,
} from '../types/chat';
import { MarkdownRenderer } from './MarkdownRenderer';

interface ChatWorkspaceProps {
  conversation: Conversation;
  messages: ChatMessage[];
  streamingText: string;
  isStreaming: boolean;
  errorMessage: string | null;
  onDismissError: () => void;
  onSendMessage: (text: string) => void;
  onStopStreaming: () => void;
  onRegenerateLast: () => void;
  onEditAndResend: (messageId: string, newText: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  isInstructionsOpen: boolean;
  onToggleInstructions: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onExportMarkdown: () => void;
}

function formatMessageTime(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function ChatWorkspace({
  conversation,
  messages,
  streamingText,
  isStreaming,
  errorMessage,
  onDismissError,
  onSendMessage,
  onStopStreaming,
  onRegenerateLast,
  onEditAndResend,
  onRenameConversation,
  isSidebarOpen,
  onToggleSidebar,
  isInstructionsOpen,
  onToggleInstructions,
  isDark,
  onToggleTheme,
  onExportMarkdown,
}: ChatWorkspaceProps) {
  const [inputValue, setInputValue] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [isEditingHeaderTitle, setIsEditingHeaderTitle] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState(conversation.title);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setHeaderTitleDraft(conversation.title);
    setIsEditingHeaderTitle(false);
    setEditingMsgId(null);
  }, [conversation.id, conversation.title]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
  }, [messages.length, streamingText, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [inputValue]);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Clipboard ignored
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = inputValue.trim();
    if (!trimmed || isStreaming) return;
    setInputValue('');
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const commitHeaderTitle = () => {
    const trimmed = headerTitleDraft.trim();
    if (trimmed.length > 0 && trimmed !== conversation.title) {
      onRenameConversation(conversation.id, trimmed);
    } else {
      setHeaderTitleDraft(conversation.title);
    }
    setIsEditingHeaderTitle(false);
  };

  const isCustomInstruction =
    conversation.systemInstruction.trim().length > 0 &&
    conversation.systemInstruction.trim() !== DEFAULT_SYSTEM_INSTRUCTION;

  const modelLabel =
    conversation.model === 'gemini-4-hydrogen'
      ? `Gemini 4 Hydrogen · ${
          conversation.thinkingLevel === 'LOW'
            ? 'Low'
            : conversation.thinkingLevel === 'HIGH'
              ? 'High'
              : 'Medium'
        } reasoning`
      : 'Gemini 3.5 Lite';

  const lastModelMsgIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'model') return i;
    }
    return -1;
  })();

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col bg-zinc-50 dark:bg-zinc-950">
      {/* Top Bar */}
      <header className="h-14 px-4 sm:px-6 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          {!isSidebarOpen && (
            <button
              type="button"
              onClick={onToggleSidebar}
              className="p-2 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors shrink-0"
              aria-label="Open sidebar"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleSidebar}
            className={`${isSidebarOpen ? 'lg:hidden' : 'hidden'} p-2 rounded-lg text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors shrink-0`}
            aria-label="Toggle sidebar"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            {isEditingHeaderTitle ? (
              <input
                type="text"
                value={headerTitleDraft}
                onChange={(e) => setHeaderTitleDraft(e.target.value)}
                onBlur={commitHeaderTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitHeaderTitle();
                  if (e.key === 'Escape') {
                    setHeaderTitleDraft(conversation.title);
                    setIsEditingHeaderTitle(false);
                  }
                }}
                autoFocus
                maxLength={160}
                className="px-2 py-0.5 text-sm font-display font-semibold rounded bg-zinc-100 dark:bg-zinc-900 border border-teal-600 text-zinc-950 dark:text-zinc-50 focus:outline-none w-64 max-w-full"
              />
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingHeaderTitle(true)}
                className="group flex items-center gap-1.5 text-left min-w-0 max-w-full"
                title="Click to rename conversation"
              >
                <h1 className="font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50 truncate">
                  {conversation.title}
                </h1>
                <Pencil className="w-3 h-3 text-zinc-400 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </button>
            )}
            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
              {modelLabel}
            </div>
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportMarkdown}
            disabled={messages.length === 0}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-zinc-50 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition-colors shrink-0"
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleInstructions}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              isInstructionsOpen
                ? 'bg-teal-700 border-teal-700 text-white'
                : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-900'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Instructions</span>
          </button>
        </div>
      </header>

      {/* Main Message Scroll Viewport */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="max-w-[760px] mx-auto">
          {messages.length === 0 && !isStreaming ? (
            <div className="py-10 sm:py-16 space-y-8">
              <div className="space-y-3">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 text-balance">
                  Start a focused conversation with Gemini
                </h2>
                <p className="text-[15px] text-zinc-600 dark:text-zinc-400 leading-relaxed max-w-xl">
                  Customize the system instruction to shape persona, output format, or reasoning constraints—and switch or save presets anytime.
                </p>
              </div>

              {/* Active System Instruction Preview */}
              <div className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Active System Instruction
                    {isCustomInstruction ? ' · Custom' : ' · Default'}
                  </span>
                  <button
                    type="button"
                    onClick={onToggleInstructions}
                    className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0"
                  >
                    Edit instructions
                  </button>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed line-clamp-3">
                  {conversation.systemInstruction.trim() || 'No system instruction set (raw model behavior).'}
                </p>
              </div>

              {/* Starter Prompts */}
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  Suggested starters
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => onSendMessage(item.prompt)}
                      className="text-left p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 hover:border-teal-600/60 dark:hover:border-teal-500/60 transition-colors space-y-1.5"
                    >
                      <div className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                        {item.title}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6 pb-4">
              {messages.map((msg, idx) => {
                const isUser = msg.role === 'user';
                const isEditingThis = editingMsgId === msg.id;
                const isLastModel = idx === lastModelMsgIndex;

                return (
                  <article
                    key={msg.id}
                    className={`group flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    {isUser ? (
                      <div className="max-w-[85%] sm:max-w-[78%] space-y-1.5">
                        {isEditingThis ? (
                          <div className="w-full min-w-[280px] sm:min-w-[420px] p-3 rounded-xl bg-white dark:bg-zinc-900 border border-teal-600 space-y-2.5">
                            <textarea
                              value={editingMsgText}
                              onChange={(e) => setEditingMsgText(e.target.value)}
                              rows={3}
                              className="w-full text-sm bg-transparent text-zinc-900 dark:text-zinc-100 focus:outline-none resize-y"
                              autoFocus
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="px-3 py-1.5 text-xs font-medium rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const trimmed = editingMsgText.trim();
                                  if (trimmed) {
                                    setEditingMsgId(null);
                                    onEditAndResend(msg.id, trimmed);
                                  }
                                }}
                                disabled={!editingMsgText.trim() || isStreaming}
                                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50"
                              >
                                Save &amp; Resend
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="px-4 py-3 rounded-2xl bg-zinc-200/75 dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 text-[15px] leading-[1.6] whitespace-pre-wrap break-words">
                            {msg.content}
                          </div>
                        )}

                        {!isEditingThis && (
                          <div className="flex items-center justify-end gap-2 px-1 text-[11px] text-zinc-500">
                            <span className="tabular-nums">{formatMessageTime(msg.createdAtMs)}</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(msg.id, msg.content)}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-zinc-900 dark:hover:text-zinc-200 transition-opacity inline-flex items-center gap-1"
                              aria-label="Copy message"
                            >
                              {copiedId === msg.id ? (
                                <Check className="w-3 h-3 text-teal-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                            {!isStreaming && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMsgId(msg.id);
                                  setEditingMsgText(msg.content);
                                }}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-zinc-900 dark:hover:text-zinc-200 transition-opacity inline-flex items-center gap-1"
                                aria-label="Edit and resend message"
                                title="Edit and resend from here"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="w-full space-y-2">
                        <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                          <span className="font-display font-semibold text-zinc-900 dark:text-zinc-100">
                            Gemini
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[11px]">
                            {msg.model || conversation.model}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums text-[11px]">
                            {formatMessageTime(msg.createdAtMs)}
                          </span>
                        </div>

                        <div className="text-zinc-800 dark:text-zinc-200">
                          <MarkdownRenderer content={msg.content} />
                        </div>

                        <div className="flex items-center gap-3 pt-0.5 text-xs text-zinc-500">
                          <button
                            type="button"
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="inline-flex items-center gap-1.5 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                                <span className="text-teal-700 dark:text-teal-400">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          {isLastModel && !isStreaming && (
                            <button
                              type="button"
                              onClick={onRegenerateLast}
                              className="inline-flex items-center gap-1.5 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>Regenerate</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}

              {/* Live Streaming Assistant Response */}
              {isStreaming && (
                <article className="w-full space-y-2">
                  <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-display font-semibold text-zinc-900 dark:text-zinc-100">
                      Gemini
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[11px]">{conversation.model}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-teal-700 dark:text-teal-400 text-[11px] font-medium">
                      Generating
                    </span>
                  </div>

                  {streamingText ? (
                    <div className="text-zinc-800 dark:text-zinc-200">
                      <MarkdownRenderer content={streamingText} />
                    </div>
                  ) : (
                    <div className="py-2 space-y-2 max-w-md">
                      <div className="h-3.5 rounded bg-zinc-200 dark:bg-zinc-800 w-3/4 animate-pulse" />
                      <div className="h-3.5 rounded bg-zinc-200 dark:bg-zinc-800 w-1/2 animate-pulse" />
                    </div>
                  )}
                </article>
              )}

              {/* Error Banner */}
              {errorMessage && (
                <div
                  role="alert"
                  className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-semibold text-red-900 dark:text-red-200">
                        Request failed
                      </div>
                      <p className="text-xs text-red-700 dark:text-red-300 leading-relaxed break-words">
                        {errorMessage}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onDismissError}
                    className="text-xs font-medium text-red-700 dark:text-red-300 hover:underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="px-4 sm:px-6 pb-4 pt-2 bg-zinc-50 dark:bg-zinc-950 shrink-0">
        <div className="max-w-[760px] mx-auto space-y-2">
          <form
            onSubmit={handleSubmit}
            className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus-within:border-teal-600 dark:focus-within:border-teal-500 transition-colors"
          >
            <textarea
              ref={textareaRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Message Gemini... (Shift+Enter for new line)"
              rows={1}
              maxLength={100000}
              className="w-full px-4 pt-3.5 pb-2 bg-transparent text-[15px] leading-relaxed text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-400 focus:outline-none resize-none max-h-[220px]"
            />

            <div className="px-3 pb-2.5 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onToggleInstructions}
                className="text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200 truncate text-left transition-colors"
              >
                <span className="font-medium text-zinc-700 dark:text-zinc-300">System:</span>{' '}
                {conversation.systemInstruction.trim()
                  ? conversation.systemInstruction.trim().slice(0, 72) +
                    (conversation.systemInstruction.trim().length > 72 ? '...' : '')
                  : 'None'}
              </button>

              <div className="flex items-center gap-2 shrink-0">
                {inputValue.length > 0 && (
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    {inputValue.length.toLocaleString()}
                  </span>
                )}
                {isStreaming ? (
                  <button
                    type="button"
                    onClick={onStopStreaming}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!inputValue.trim()}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors disabled:opacity-40 whitespace-nowrap"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    <span>Send</span>
                  </button>
                )}
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
