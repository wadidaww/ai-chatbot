import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Cloud,
  HardDrive,
  LogIn,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Conversation } from '../types/chat';

interface SidebarProps {
  isOpen: boolean;
  onCloseMobile: () => void;
  conversations: Conversation[];
  activeConversationId: string;
  onSelectConversation: (id: string) => void;
  onNewChat: () => void;
  onRenameConversation: (id: string, title: string) => void;
  onDeleteConversation: (id: string) => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  localConversationCount: number;
  onImportLocalToCloud: () => void;
  isImportingLocal: boolean;
}

function formatRelativeTime(ms: number): string {
  const date = new Date(ms);
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function groupConversations(conversations: Conversation[]) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 7 * 86_400_000;

  const groups: Array<{ label: string; items: Conversation[] }> = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Previous 7 Days', items: [] },
    { label: 'Earlier', items: [] },
  ];

  for (const conv of conversations) {
    if (conv.updatedAtMs >= startOfToday) {
      groups[0].items.push(conv);
    } else if (conv.updatedAtMs >= startOfYesterday) {
      groups[1].items.push(conv);
    } else if (conv.updatedAtMs >= startOfWeek) {
      groups[2].items.push(conv);
    } else {
      groups[3].items.push(conv);
    }
  }

  return groups.filter((g) => g.items.length > 0);
}

export function Sidebar({
  isOpen,
  onCloseMobile,
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewChat,
  onRenameConversation,
  onDeleteConversation,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  localConversationCount,
  onImportLocalToCloud,
  isImportingLocal,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [avatarError, setAvatarError] = useState(false);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.systemInstruction.toLowerCase().includes(q)
    );
  }, [conversations, searchQuery]);

  const grouped = useMemo(
    () => groupConversations(filteredConversations),
    [filteredConversations]
  );

  const startEditing = (conv: Conversation, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(conv.id);
    setDraftTitle(conv.title);
  };

  const commitEditing = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed.length > 0) {
      onRenameConversation(id, trimmed);
    }
    setEditingId(null);
  };

  const sidebarContent = (
    <aside className="w-[272px] h-full flex flex-col bg-zinc-100/80 dark:bg-zinc-900 border-r border-zinc-200 dark:border-zinc-800 select-none">
      {/* Top Brand + New Chat */}
      <div className="p-4 flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800">
        <span className="font-display text-lg font-bold tracking-tight text-zinc-950 dark:text-zinc-50 whitespace-nowrap shrink-0">
          Cadence
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onNewChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="p-3 border-b border-zinc-200/70 dark:border-zinc-800/70">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations..."
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-teal-600/30 focus:border-teal-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Conversation History */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {grouped.length === 0 ? (
          <div className="px-3 py-8 text-center space-y-2">
            <MessageSquare className="w-6 h-6 mx-auto text-zinc-400" />
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              {searchQuery ? 'No matching conversations' : 'No saved conversations yet'}
            </p>
            <p className="text-[11px] text-zinc-500">
              {searchQuery
                ? 'Try a different keyword or clear search.'
                : 'Send a message to start your conversation history.'}
            </p>
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-2.5 pb-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                {group.label}
              </div>
              {group.items.map((conv) => {
                const isActive = conv.id === activeConversationId;
                const isEditing = editingId === conv.id;

                return (
                  <div
                    key={conv.id}
                    onClick={() => {
                      if (!isEditing) {
                        onSelectConversation(conv.id);
                        onCloseMobile();
                      }
                    }}
                    className={`group relative rounded-lg px-2.5 py-2 cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-950 dark:text-zinc-50'
                        : 'border border-transparent hover:bg-zinc-200/60 dark:hover:bg-zinc-800/60 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitEditing(conv.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          maxLength={160}
                          className="flex-1 min-w-0 px-2 py-1 text-xs rounded bg-zinc-50 dark:bg-zinc-950 border border-teal-600 text-zinc-900 dark:text-zinc-100 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitEditing(conv.id)}
                          className="p-1 text-teal-600 hover:text-teal-700"
                          aria-label="Save title"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium truncate">
                            {conv.title}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                            <span>{conv.messageCount} msgs</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(conv.updatedAtMs)}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={(e) => startEditing(conv, e)}
                            className="p-1 rounded text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                            aria-label="Rename conversation"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteConversation(conv.id);
                            }}
                            className="p-1 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-zinc-200 dark:hover:bg-zinc-700"
                            aria-label="Delete conversation"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))
        )}
      </div>

      {/* Bottom Storage & Account */}
      <div className="p-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5 bg-zinc-100/60 dark:bg-zinc-900">
        {authLoading ? (
          <div className="h-10 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 animate-pulse" />
        ) : user ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL && !avatarError ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName ?? 'User avatar'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarError(true)}
                    className="w-8 h-8 rounded-lg object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center text-xs font-semibold shrink-0">
                    {(user.displayName?.[0] ?? user.email?.[0] ?? 'U').toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                    {user.displayName || 'Signed In'}
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-teal-700 dark:text-teal-400">
                    <Cloud className="w-3 h-3 shrink-0" />
                    <span className="truncate">Cloud synced</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors shrink-0"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
            {localConversationCount > 0 && (
              <button
                type="button"
                onClick={onImportLocalToCloud}
                disabled={isImportingLocal}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {isImportingLocal
                    ? 'Importing...'
                    : `Import ${localConversationCount} local chat${localConversationCount > 1 ? 's' : ''}`}
                </span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 px-0.5">
              <HardDrive className="w-3.5 h-3.5 shrink-0" />
              <span>Local browser history · Sign in for cloud sync</span>
            </div>
            <button
              type="button"
              onClick={onSignIn}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sign in with Google</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop sidebar */}
      {isOpen && <div className="hidden lg:block h-full shrink-0">{sidebarContent}</div>}

      {/* Mobile overlay drawer */}
      {isOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
