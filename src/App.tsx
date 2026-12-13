import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import {
  deleteCloudConversation,
  deleteCloudMessagesByIds,
  deleteCloudPreset,
  deleteLocalMessages,
  ensureUserProfile,
  fetchCloudConversations,
  fetchCloudMessages,
  fetchCloudPresets,
  generateValidId,
  loadLocalConversations,
  loadLocalMessages,
  loadLocalPresets,
  persistCloudExchange,
  saveCloudPreset,
  saveLocalConversations,
  saveLocalMessages,
  saveLocalPresets,
  updateCloudConversationConfig,
  updateCloudConversationTitle,
} from './lib/storage';
import {
  DEFAULT_SYSTEM_INSTRUCTION,
  type ChatMessage,
  type Conversation,
  type GeminiModel,
  type SystemPreset,
  type ThinkingLevelOption,
} from './types/chat';
import { Sidebar } from './components/Sidebar';
import { ChatWorkspace } from './components/ChatWorkspace';
import { SystemInstructionsPanel } from './components/SystemInstructionsPanel';

const THEME_STORAGE_KEY = 'cadence.theme.v1';

function createDraftConversation(
  overrides?: Partial<Pick<Conversation, 'systemInstruction' | 'model' | 'thinkingLevel'>>
): Conversation {
  const now = Date.now();
  return {
    id: generateValidId(),
    title: 'New Chat',
    systemInstruction: overrides?.systemInstruction ?? DEFAULT_SYSTEM_INSTRUCTION,
    model: overrides?.model ?? 'gemini-4-hydrogen',
    thinkingLevel: overrides?.thinkingLevel ?? 'MEDIUM',
    messageCount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // Ignore
    }
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [isDark]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [persistedIds, setPersistedIds] = useState<Set<string>>(new Set());
  const [activeConversationId, setActiveConversationId] = useState<string>('');
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessage[]>>({});
  const [savedPresets, setSavedPresets] = useState<SystemPreset[]>([]);
  const [localCountForImport, setLocalCountForImport] = useState<number>(0);
  const [isImportingLocal, setIsImportingLocal] = useState(false);

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [isInstructionsOpen, setIsInstructionsOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1280 : true
  );

  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load workspace data whenever authReady or user changes
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;

    async function loadWorkspace() {
      setErrorMessage(null);

      if (user && user.emailVerified) {
        try {
          await ensureUserProfile(user);
          const [cloudConvs, cloudPresets] = await Promise.all([
            fetchCloudConversations(user.uid),
            fetchCloudPresets(user.uid),
          ]);
          if (cancelled) return;

          setLocalCountForImport(loadLocalConversations().length);
          setSavedPresets(cloudPresets);

          if (cloudConvs.length > 0) {
            setConversations(cloudConvs);
            setPersistedIds(new Set(cloudConvs.map((c) => c.id)));
            setActiveConversationId(cloudConvs[0].id);
            const firstMsgs = await fetchCloudMessages(user.uid, cloudConvs[0].id);
            if (!cancelled) {
              setMessagesByConv({ [cloudConvs[0].id]: firstMsgs });
            }
          } else {
            const draft = createDraftConversation();
            setConversations([draft]);
            setPersistedIds(new Set());
            setActiveConversationId(draft.id);
            setMessagesByConv({ [draft.id]: [] });
          }
        } catch (err) {
          if (!cancelled) {
            setErrorMessage(err instanceof Error ? err.message : 'Failed to load cloud history.');
          }
        }
      } else {
        const localConvs = loadLocalConversations();
        const localPresets = loadLocalPresets();
        setLocalCountForImport(0);
        setSavedPresets(localPresets);

        if (localConvs.length > 0) {
          setConversations(localConvs);
          setPersistedIds(new Set(localConvs.map((c) => c.id)));
          setActiveConversationId(localConvs[0].id);
          setMessagesByConv({
            [localConvs[0].id]: loadLocalMessages(localConvs[0].id),
          });
        } else {
          const draft = createDraftConversation();
          setConversations([draft]);
          setPersistedIds(new Set());
          setActiveConversationId(draft.id);
          setMessagesByConv({ [draft.id]: [] });
        }
      }
    }

    loadWorkspace();
    return () => {
      cancelled = true;
    };
  }, [authReady, user]);

  const activeConversation = useMemo(() => {
    return (
      conversations.find((c) => c.id === activeConversationId) ??
      conversations[0] ??
      createDraftConversation()
    );
  }, [conversations, activeConversationId]);

  const activeMessages = messagesByConv[activeConversation.id] ?? [];

  const handleSelectConversation = useCallback(
    async (id: string) => {
      if (isStreaming) return;
      setErrorMessage(null);
      setActiveConversationId(id);

      if (messagesByConv[id]) return;

      if (user && user.emailVerified && persistedIds.has(id)) {
        const msgs = await fetchCloudMessages(user.uid, id);
        setMessagesByConv((prev) => ({ ...prev, [id]: msgs }));
      } else {
        setMessagesByConv((prev) => ({ ...prev, [id]: loadLocalMessages(id) }));
      }
    },
    [isStreaming, messagesByConv, user, persistedIds]
  );

  const handleNewChat = useCallback(() => {
    if (isStreaming) return;
    setErrorMessage(null);

    // If current conversation is already an empty draft, just focus it
    const currentMsgs = messagesByConv[activeConversation.id] ?? [];
    if (currentMsgs.length === 0 && !persistedIds.has(activeConversation.id)) {
      return;
    }

    const draft = createDraftConversation({
      systemInstruction: activeConversation.systemInstruction,
      model: activeConversation.model,
      thinkingLevel: activeConversation.thinkingLevel,
    });
    setConversations((prev) => [draft, ...prev]);
    setMessagesByConv((prev) => ({ ...prev, [draft.id]: [] }));
    setActiveConversationId(draft.id);
  }, [isStreaming, messagesByConv, activeConversation, persistedIds]);

  const handleRenameConversation = useCallback(
    async (id: string, title: string) => {
      const clean = title.trim().slice(0, 160);
      if (!clean) return;
      const now = Date.now();

      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id === id ? { ...c, title: clean, updatedAtMs: now } : c
        );
        if (!user && persistedIds.has(id)) {
          saveLocalConversations(next.filter((c) => persistedIds.has(c.id)));
        }
        return next;
      });

      if (user && user.emailVerified && persistedIds.has(id)) {
        await updateCloudConversationTitle(user.uid, id, clean);
      }
    },
    [user, persistedIds]
  );

  const handleDeleteConversation = useCallback(
    async (id: string) => {
      if (isStreaming && id === activeConversation.id) {
        abortControllerRef.current?.abort();
      }

      const wasPersisted = persistedIds.has(id);
      const remaining = conversations.filter((c) => c.id !== id);

      if (remaining.length === 0) {
        const draft = createDraftConversation({
          systemInstruction: activeConversation.systemInstruction,
          model: activeConversation.model,
          thinkingLevel: activeConversation.thinkingLevel,
        });
        setConversations([draft]);
        setActiveConversationId(draft.id);
        setMessagesByConv({ [draft.id]: [] });
      } else {
        setConversations(remaining);
        if (activeConversation.id === id) {
          const nextId = remaining[0].id;
          setActiveConversationId(nextId);
          if (!messagesByConv[nextId]) {
            if (user && user.emailVerified && persistedIds.has(nextId)) {
              fetchCloudMessages(user.uid, nextId).then((msgs) =>
                setMessagesByConv((prev) => ({ ...prev, [nextId]: msgs }))
              );
            } else {
              setMessagesByConv((prev) => ({ ...prev, [nextId]: loadLocalMessages(nextId) }));
            }
          }
        }
      }

      setPersistedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });

      if (wasPersisted) {
        if (user && user.emailVerified) {
          await deleteCloudConversation(user.uid, id);
        } else {
          deleteLocalMessages(id);
          saveLocalConversations(remaining.filter((c) => c.id !== id && persistedIds.has(c.id)));
        }
      }
    },
    [isStreaming, activeConversation, persistedIds, conversations, messagesByConv, user]
  );

  const handleUpdateConfig = useCallback(
    async (config: {
      systemInstruction: string;
      model: GeminiModel;
      thinkingLevel: ThinkingLevelOption;
    }) => {
      const convId = activeConversation.id;
      const now = Date.now();

      setConversations((prev) => {
        const next = prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                systemInstruction: config.systemInstruction,
                model: config.model,
                thinkingLevel: config.thinkingLevel,
                updatedAtMs: now,
              }
            : c
        );
        if (!user && persistedIds.has(convId)) {
          saveLocalConversations(next.filter((c) => persistedIds.has(c.id)));
        }
        return next;
      });

      if (user && user.emailVerified && persistedIds.has(convId)) {
        await updateCloudConversationConfig(user.uid, convId, config);
      }
    },
    [activeConversation.id, user, persistedIds]
  );

  const handleSavePreset = useCallback(
    async (input: { name: string; description: string; instruction: string }) => {
      const now = Date.now();
      const newPreset: SystemPreset = {
        id: generateValidId(),
        name: input.name,
        description: input.description,
        instruction: input.instruction,
        createdAtMs: now,
        updatedAtMs: now,
      };

      setSavedPresets((prev) => {
        const next = [newPreset, ...prev];
        if (!user) {
          saveLocalPresets(next);
        }
        return next;
      });

      if (user && user.emailVerified) {
        await saveCloudPreset(user.uid, newPreset, true);
      }
    },
    [user]
  );

  const handleDeletePreset = useCallback(
    async (presetId: string) => {
      setSavedPresets((prev) => {
        const next = prev.filter((p) => p.id !== presetId);
        if (!user) {
          saveLocalPresets(next);
        }
        return next;
      });

      if (user && user.emailVerified) {
        await deleteCloudPreset(user.uid, presetId);
      }
    },
    [user]
  );

  const streamExchange = useCallback(
    async (params: {
      conversation: Conversation;
      priorHistory: ChatMessage[];
      promptText: string;
      existingUserMsg?: ChatMessage;
    }) => {
      const { conversation, priorHistory, promptText, existingUserMsg } = params;
      const convId = conversation.id;
      const now = Date.now();

      const userMsg: ChatMessage =
        existingUserMsg ??
        {
          id: generateValidId(),
          conversationId: convId,
          role: 'user',
          content: promptText,
          model: '',
          createdAtMs: now,
        };

      const optimisticHistory = [...priorHistory, userMsg];
      setMessagesByConv((prev) => ({
        ...prev,
        [convId]: optimisticHistory,
      }));

      setIsStreaming(true);
      setStreamingText('');
      setErrorMessage(null);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      let accumulated = '';
      let streamError: string | null = null;

      try {
        const response = await fetch('/api/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            message: promptText,
            history: priorHistory.map((m) => ({
              role: m.role,
              content: m.content,
            })),
            systemInstruction: conversation.systemInstruction,
            model: conversation.model,
            thinkingLevel: conversation.thinkingLevel,
          }),
        });

        if (!response.ok) {
          let errMsg = `Request failed with status ${response.status}`;
          try {
            const errJson = (await response.json()) as { error?: string };
            if (errJson?.error) errMsg = errJson.error;
          } catch {
            // Non-JSON error
          }
          throw new Error(errMsg);
        }

        const reader = response.body?.getReader();
        if (!reader) {
          throw new Error('Streaming response body unavailable.');
        }

        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() ?? '';

          for (const rawEvent of events) {
            const line = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data: '));
            if (!line) continue;

            const payload = JSON.parse(line.slice(6)) as {
              type: 'chunk' | 'done' | 'error';
              text?: string;
              message?: string;
            };

            if (payload.type === 'chunk' && typeof payload.text === 'string') {
              accumulated += payload.text;
              setStreamingText(accumulated);
            } else if (payload.type === 'error') {
              streamError = payload.message || 'Stream error from Gemini API.';
            }
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          // User clicked stop; keep partial accumulated text if any
        } else {
          streamError = err instanceof Error ? err.message : 'Network error communicating with Gemini.';
        }
      } finally {
        abortControllerRef.current = null;
        setIsStreaming(false);
        setStreamingText('');
      }

      if (streamError) {
        setErrorMessage(streamError);
      }

      const finalMessages = [...optimisticHistory];
      const messagesToPersist: ChatMessage[] = existingUserMsg ? [] : [userMsg];

      if (accumulated.trim().length > 0) {
        const modelMsg: ChatMessage = {
          id: generateValidId(),
          conversationId: convId,
          role: 'model',
          content: accumulated,
          model: conversation.model,
          createdAtMs: Date.now(),
        };
        finalMessages.push(modelMsg);
        messagesToPersist.push(modelMsg);
      }

      setMessagesByConv((prev) => ({
        ...prev,
        [convId]: finalMessages,
      }));

      // Determine conversation title on first exchange
      const wasPersisted = persistedIds.has(convId);
      let nextTitle = conversation.title;
      if (priorHistory.length === 0 && conversation.title === 'New Chat') {
        nextTitle = promptText.replace(/\s+/g, ' ').trim().slice(0, 56) || 'New Chat';
      }

      const updatedAtMs = Date.now();
      const updatedConv: Conversation = {
        ...conversation,
        title: nextTitle,
        messageCount: finalMessages.length,
        updatedAtMs,
      };

      setConversations((prev) => {
        const mapped = prev.map((c) => (c.id === convId ? updatedConv : c));
        return mapped.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      });
      setPersistedIds((prev) => new Set(prev).add(convId));

      if (user && user.emailVerified) {
        await persistCloudExchange({
          uid: user.uid,
          conversation: updatedConv,
          isNewConversation: !wasPersisted,
          messagesToAdd: messagesToPersist,
          newTotalMessageCount: finalMessages.length,
          updatedTitle: nextTitle !== conversation.title ? nextTitle : undefined,
        });
      } else {
        saveLocalMessages(convId, finalMessages);
        const currentAll = loadLocalConversations().filter((c) => c.id !== convId);
        saveLocalConversations([updatedConv, ...currentAll]);
      }

      // Request concise AI-generated title on first turn (non-blocking)
      if (priorHistory.length === 0 && accumulated.trim().length > 0) {
        try {
          const titleRes = await fetch('/api/chat/title', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: promptText }),
          });
          if (titleRes.ok) {
            const { title } = (await titleRes.json()) as { title?: string };
            if (title && title.trim().length > 0) {
              const polishedTitle = title.trim().slice(0, 160);
              setConversations((prev) => {
                const next = prev.map((c) =>
                  c.id === convId ? { ...c, title: polishedTitle } : c
                );
                if (!user) {
                  saveLocalConversations(next);
                }
                return next;
              });
              if (user && user.emailVerified) {
                await updateCloudConversationTitle(user.uid, convId, polishedTitle);
              }
            }
          }
        } catch {
          // Keep prompt-derived title if auto-title request fails
        }
      }
    },
    [persistedIds, user]
  );

  const handleSendMessage = useCallback(
    async (text: string) => {
      if (isStreaming) return;
      await streamExchange({
        conversation: activeConversation,
        priorHistory: activeMessages,
        promptText: text,
      });
    },
    [isStreaming, streamExchange, activeConversation, activeMessages]
  );

  const handleStopStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleRegenerateLast = useCallback(async () => {
    if (isStreaming || activeMessages.length === 0) return;

    // Find last user message
    let lastUserIdx = -1;
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      if (activeMessages[i].role === 'user') {
        lastUserIdx = i;
        break;
      }
    }
    if (lastUserIdx === -1) return;

    const targetUserMsg = activeMessages[lastUserIdx];
    const priorHistory = activeMessages.slice(0, lastUserIdx);
    const removedMessages = activeMessages.slice(lastUserIdx + 1);

    if (removedMessages.length > 0 && user && user.emailVerified && persistedIds.has(activeConversation.id)) {
      await deleteCloudMessagesByIds(
        user.uid,
        activeConversation.id,
        removedMessages.map((m) => m.id),
        lastUserIdx + 1
      );
    }

    await streamExchange({
      conversation: activeConversation,
      priorHistory,
      promptText: targetUserMsg.content,
      existingUserMsg: targetUserMsg,
    });
  }, [isStreaming, activeMessages, user, persistedIds, activeConversation, streamExchange]);

  const handleEditAndResend = useCallback(
    async (messageId: string, newText: string) => {
      if (isStreaming) return;
      const idx = activeMessages.findIndex((m) => m.id === messageId);
      if (idx === -1) return;

      const priorHistory = activeMessages.slice(0, idx);
      const removedMessages = activeMessages.slice(idx);

      if (removedMessages.length > 0 && user && user.emailVerified && persistedIds.has(activeConversation.id)) {
        await deleteCloudMessagesByIds(
          user.uid,
          activeConversation.id,
          removedMessages.map((m) => m.id),
          priorHistory.length
        );
      }

      await streamExchange({
        conversation: activeConversation,
        priorHistory,
        promptText: newText,
      });
    },
    [isStreaming, activeMessages, user, persistedIds, activeConversation, streamExchange]
  );

  const handleSignIn = useCallback(async () => {
    setErrorMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setErrorMessage(null);
    await signOut(auth);
  }, []);

  const handleImportLocalToCloud = useCallback(async () => {
    if (!user || !user.emailVerified || isImportingLocal) return;
    setIsImportingLocal(true);
    try {
      const localConvs = loadLocalConversations();
      const existingIds = new Set(conversations.map((c) => c.id));
      let importedAny = false;

      for (const localConv of localConvs) {
        if (existingIds.has(localConv.id)) continue;
        const localMsgs = loadLocalMessages(localConv.id);
        await persistCloudExchange({
          uid: user.uid,
          conversation: localConv,
          isNewConversation: true,
          messagesToAdd: localMsgs,
          newTotalMessageCount: localMsgs.length,
        });
        importedAny = true;
      }

      const localPresets = loadLocalPresets();
      const existingPresetIds = new Set(savedPresets.map((p) => p.id));
      for (const preset of localPresets) {
        if (!existingPresetIds.has(preset.id)) {
          await saveCloudPreset(user.uid, preset, true);
        }
      }

      if (importedAny || localPresets.length > 0) {
        const [cloudConvs, cloudPresets] = await Promise.all([
          fetchCloudConversations(user.uid),
          fetchCloudPresets(user.uid),
        ]);
        setConversations(cloudConvs);
        setPersistedIds(new Set(cloudConvs.map((c) => c.id)));
        setSavedPresets(cloudPresets);
        if (cloudConvs.length > 0) {
          setActiveConversationId(cloudConvs[0].id);
          const msgs = await fetchCloudMessages(user.uid, cloudConvs[0].id);
          setMessagesByConv((prev) => ({ ...prev, [cloudConvs[0].id]: msgs }));
        }
      }

      // Clear local cache after successful cloud import
      for (const localConv of localConvs) {
        deleteLocalMessages(localConv.id);
      }
      saveLocalConversations([]);
      saveLocalPresets([]);
      setLocalCountForImport(0);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to import local chats.');
    } finally {
      setIsImportingLocal(false);
    }
  }, [user, isImportingLocal, conversations, savedPresets]);

  const handleExportMarkdown = useCallback(() => {
    const lines: string[] = [
      `# ${activeConversation.title}`,
      '',
      `- **Model**: ${activeConversation.model}`,
      `- **System Instruction**: ${activeConversation.systemInstruction || 'None'}`,
      '',
      '---',
      '',
    ];

    for (const msg of activeMessages) {
      lines.push(`### ${msg.role === 'user' ? 'User' : 'Gemini'}`);
      lines.push('');
      lines.push(msg.content);
      lines.push('');
    }

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConversation.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 48) || 'chat'}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [activeConversation, activeMessages]);

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      <Sidebar
        isOpen={isSidebarOpen}
        onCloseMobile={() => setIsSidebarOpen(false)}
        conversations={conversations}
        activeConversationId={activeConversation.id}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        user={user}
        authLoading={!authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        localConversationCount={localCountForImport}
        onImportLocalToCloud={handleImportLocalToCloud}
        isImportingLocal={isImportingLocal}
      />

      <ChatWorkspace
        conversation={activeConversation}
        messages={activeMessages}
        streamingText={streamingText}
        isStreaming={isStreaming}
        errorMessage={errorMessage}
        onDismissError={() => setErrorMessage(null)}
        onSendMessage={handleSendMessage}
        onStopStreaming={handleStopStreaming}
        onRegenerateLast={handleRegenerateLast}
        onEditAndResend={handleEditAndResend}
        onRenameConversation={handleRenameConversation}
        isSidebarOpen={isSidebarOpen}
        onToggleSidebar={() => setIsSidebarOpen((v) => !v)}
        isInstructionsOpen={isInstructionsOpen}
        onToggleInstructions={() => setIsInstructionsOpen((v) => !v)}
        isDark={isDark}
        onToggleTheme={() => setIsDark((v) => !v)}
        onExportMarkdown={handleExportMarkdown}
      />

      <SystemInstructionsPanel
        isOpen={isInstructionsOpen}
        onClose={() => setIsInstructionsOpen(false)}
        systemInstruction={activeConversation.systemInstruction}
        model={activeConversation.model}
        thinkingLevel={activeConversation.thinkingLevel}
        onUpdateConfig={handleUpdateConfig}
        savedPresets={savedPresets}
        onSavePreset={handleSavePreset}
        onDeletePreset={handleDeletePreset}
      />
    </div>
  );
}
