import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  ChatMessage,
  Conversation,
  GeminiModel,
  SystemPreset,
  ThinkingLevelOption,
} from '../types/chat';

const LOCAL_CONVERSATIONS_KEY = 'cadence.local.conversations.v1';
const LOCAL_MESSAGES_KEY = 'cadence.local.messages.v1';
const LOCAL_PRESETS_KEY = 'cadence.local.presets.v1';

export function generateValidId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function timestampToMs(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (value && typeof value === 'object' && 'toMillis' in value && typeof value.toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'number') {
    return value;
  }
  return Date.now();
}

function sanitizeTitle(title: string): string {
  const trimmed = title.trim().replace(/\s+/g, ' ');
  return (trimmed.length > 0 ? trimmed : 'New Chat').slice(0, 160);
}

// --- Local Storage Layer ---

export function loadLocalConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(LOCAL_CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Conversation[];
    return Array.isArray(parsed)
      ? parsed.sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      : [];
  } catch {
    return [];
  }
}

export function saveLocalConversations(conversations: Conversation[]): void {
  try {
    localStorage.setItem(LOCAL_CONVERSATIONS_KEY, JSON.stringify(conversations));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadLocalMessages(conversationId: string): ChatMessage[] {
  try {
    const raw = localStorage.getItem(LOCAL_MESSAGES_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw) as Record<string, ChatMessage[]>;
    const list = all[conversationId];
    return Array.isArray(list) ? list.sort((a, b) => a.createdAtMs - b.createdAtMs) : [];
  } catch {
    return [];
  }
}

export function saveLocalMessages(conversationId: string, messages: ChatMessage[]): void {
  try {
    const raw = localStorage.getItem(LOCAL_MESSAGES_KEY);
    const all: Record<string, ChatMessage[]> = raw ? JSON.parse(raw) : {};
    all[conversationId] = messages;
    localStorage.setItem(LOCAL_MESSAGES_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota issues
  }
}

export function deleteLocalMessages(conversationId: string): void {
  try {
    const raw = localStorage.getItem(LOCAL_MESSAGES_KEY);
    if (!raw) return;
    const all: Record<string, ChatMessage[]> = JSON.parse(raw);
    delete all[conversationId];
    localStorage.setItem(LOCAL_MESSAGES_KEY, JSON.stringify(all));
  } catch {
    // Ignore
  }
}

export function loadLocalPresets(): SystemPreset[] {
  try {
    const raw = localStorage.getItem(LOCAL_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SystemPreset[];
    return Array.isArray(parsed)
      ? parsed.sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      : [];
  } catch {
    return [];
  }
}

export function saveLocalPresets(presets: SystemPreset[]): void {
  try {
    localStorage.setItem(LOCAL_PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // Ignore
  }
}

// --- Cloud Firestore Layer ---

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const existingSnap = await getDoc(userRef);
    const displayName = (user.displayName ?? 'User').slice(0, 120);
    const email = (user.email ?? 'user@example.com').slice(0, 254);
    const photoURL = (user.photoURL ?? '').slice(0, 500);

    if (!existingSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudConversations(uid: string): Promise<Conversation[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const list: Conversation[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: typeof data.title === 'string' ? data.title : 'Untitled Chat',
        systemInstruction: typeof data.systemInstruction === 'string' ? data.systemInstruction : '',
        model: (data.model === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen') as GeminiModel,
        thinkingLevel: (['LOW', 'MEDIUM', 'HIGH'].includes(data.thinkingLevel)
          ? data.thinkingLevel
          : 'MEDIUM') as ThinkingLevelOption,
        messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
        createdAtMs: timestampToMs(data.createdAt),
        updatedAtMs: timestampToMs(data.updatedAt),
      };
    });
    return list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCloudMessages(uid: string, conversationId: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      where('ownerId', '==', uid),
      limit(250)
    );
    const snap = await getDocs(q);
    const list: ChatMessage[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        conversationId,
        role: data.role === 'model' ? 'model' : 'user',
        content: typeof data.content === 'string' ? data.content : '',
        model: typeof data.model === 'string' ? data.model : '',
        createdAtMs: timestampToMs(data.createdAt),
      };
    });
    return list.sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudConversation(
  uid: string,
  conv: Conversation
): Promise<void> {
  const path = `users/${uid}/conversations/${conv.id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', conv.id), {
      ownerId: uid,
      title: sanitizeTitle(conv.title),
      systemInstruction: conv.systemInstruction.slice(0, 12000),
      model: conv.model,
      thinkingLevel: conv.thinkingLevel,
      messageCount: Math.max(0, Math.min(10000, Math.floor(conv.messageCount))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudConversationTitle(
  uid: string,
  conversationId: string,
  title: string
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), {
      title: sanitizeTitle(title),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCloudConversationConfig(
  uid: string,
  conversationId: string,
  config: {
    systemInstruction: string;
    model: GeminiModel;
    thinkingLevel: ThinkingLevelOption;
  }
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'conversations', conversationId), {
      systemInstruction: config.systemInstruction.slice(0, 12000),
      model: config.model,
      thinkingLevel: config.thinkingLevel,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistCloudExchange(params: {
  uid: string;
  conversation: Conversation;
  isNewConversation: boolean;
  messagesToAdd: ChatMessage[];
  newTotalMessageCount: number;
  updatedTitle?: string;
}): Promise<void> {
  const { uid, conversation, isNewConversation, messagesToAdd, newTotalMessageCount, updatedTitle } = params;
  const path = `users/${uid}/conversations/${conversation.id}`;
  try {
    const batch = writeBatch(db);
    const convRef = doc(db, 'users', uid, 'conversations', conversation.id);

    if (isNewConversation) {
      batch.set(convRef, {
        ownerId: uid,
        title: sanitizeTitle(updatedTitle ?? conversation.title),
        systemInstruction: conversation.systemInstruction.slice(0, 12000),
        model: conversation.model,
        thinkingLevel: conversation.thinkingLevel,
        messageCount: Math.max(0, Math.min(10000, Math.floor(newTotalMessageCount))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (updatedTitle !== undefined) {
      batch.update(convRef, {
        title: sanitizeTitle(updatedTitle),
        messageCount: Math.max(0, Math.min(10000, Math.floor(newTotalMessageCount))),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(convRef, {
        messageCount: Math.max(0, Math.min(10000, Math.floor(newTotalMessageCount))),
        updatedAt: serverTimestamp(),
      });
    }

    for (const msg of messagesToAdd) {
      const cleanContent = msg.content.trim().length > 0 ? msg.content.slice(0, 100000) : ' ';
      const msgRef = doc(db, 'users', uid, 'conversations', conversation.id, 'messages', msg.id);
      batch.set(msgRef, {
        ownerId: uid,
        conversationId: conversation.id,
        role: msg.role,
        content: cleanContent,
        model: msg.model.slice(0, 64),
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudMessagesByIds(
  uid: string,
  conversationId: string,
  messageIds: string[],
  remainingCount: number
): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    const batch = writeBatch(db);
    for (const msgId of messageIds) {
      batch.delete(doc(db, 'users', uid, 'conversations', conversationId, 'messages', msgId));
    }
    batch.update(doc(db, 'users', uid, 'conversations', conversationId), {
      messageCount: Math.max(0, Math.min(10000, Math.floor(remainingCount))),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteCloudConversation(uid: string, conversationId: string): Promise<void> {
  const path = `users/${uid}/conversations/${conversationId}`;
  try {
    const messagesQuery = query(
      collection(db, 'users', uid, 'conversations', conversationId, 'messages'),
      where('ownerId', '==', uid),
      limit(300)
    );
    const messagesSnap = await getDocs(messagesQuery);
    const batch = writeBatch(db);
    messagesSnap.docs.forEach((d) => {
      batch.delete(d.ref);
    });
    batch.delete(doc(db, 'users', uid, 'conversations', conversationId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchCloudPresets(uid: string): Promise<SystemPreset[]> {
  const path = `users/${uid}/presets`;
  try {
    const q = query(
      collection(db, 'users', uid, 'presets'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    const list: SystemPreset[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: typeof data.name === 'string' ? data.name : 'Preset',
        description: typeof data.description === 'string' ? data.description : '',
        instruction: typeof data.instruction === 'string' ? data.instruction : '',
        createdAtMs: timestampToMs(data.createdAt),
        updatedAtMs: timestampToMs(data.updatedAt),
      };
    });
    return list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCloudPreset(
  uid: string,
  preset: SystemPreset,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}/presets/${preset.id}`;
  try {
    const ref = doc(db, 'users', uid, 'presets', preset.id);
    if (isNew) {
      await setDoc(ref, {
        ownerId: uid,
        name: preset.name.trim().slice(0, 80) || 'Custom Preset',
        description: preset.description.trim().slice(0, 240),
        instruction: preset.instruction.trim().slice(0, 12000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: preset.name.trim().slice(0, 80) || 'Custom Preset',
        description: preset.description.trim().slice(0, 240),
        instruction: preset.instruction.trim().slice(0, 12000),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteCloudPreset(uid: string, presetId: string): Promise<void> {
  const path = `users/${uid}/presets/${presetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'presets', presetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
