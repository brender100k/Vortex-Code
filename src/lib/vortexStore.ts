import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  EXTENSION_VERSION,
  maskApiKey,
  type ActionStatus,
  type ApiKeyProviderId,
  type ApiKeyRecord,
  type ChatMessage,
  type ChatProviderId,
  type Conversation,
  type PermissionRule,
  type ProviderModelItem,
  type ProviderVoiceItem,
  type SystemConfig,
  type UserProfile,
  type VortexAction,
  type WorkspaceMode,
} from '../types/vortex';

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function ensureUserProfile(uid: string, email: string, displayName: string): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as UserProfile;
      return {
        ...data,
        cursorId: data.cursorId || 'default',
        cursorOnWindows: Boolean(data.cursorOnWindows),
        sphereColor:
          typeof data.sphereColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(data.sphereColor)
            ? data.sphereColor
            : '#E53935',
        continuousListening: Boolean(data.continuousListening),
      };
    }
    const cleanName = (displayName || email.split('@')[0] || 'Senhor').trim().slice(0, 80);
    const fresh: UserProfile = {
      ownerId: uid,
      email: email.slice(0, 254),
      displayName: cleanName,
      activeProvider: 'free_gemini',
      activeModel: 'gemini-helium',
      activeModelHasVision: true,
      voiceProvider: 'browser',
      voiceId: '',
      voiceName: 'Voz do navegador',
      floatingPanelEnabled: false,
      floatingPanelX: 28,
      floatingPanelY: 20,
      runInBackground: true,
      cursorId: 'default',
      cursorOnWindows: false,
      sphereColor: '#E53935',
      continuousListening: false,
    };
    await setDoc(ref, {
      ...fresh,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return fresh;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(uid: string, partial: Partial<UserProfile>): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (partial.displayName !== undefined) allowed.displayName = partial.displayName.slice(0, 80);
  if (partial.activeProvider !== undefined) allowed.activeProvider = partial.activeProvider;
  if (partial.activeModel !== undefined) allowed.activeModel = partial.activeModel.slice(0, 120);
  if (partial.activeModelHasVision !== undefined) allowed.activeModelHasVision = Boolean(partial.activeModelHasVision);
  if (partial.voiceProvider !== undefined) allowed.voiceProvider = partial.voiceProvider;
  if (partial.voiceId !== undefined) allowed.voiceId = partial.voiceId.slice(0, 120);
  if (partial.voiceName !== undefined) allowed.voiceName = partial.voiceName.slice(0, 120);
  if (partial.floatingPanelEnabled !== undefined) allowed.floatingPanelEnabled = Boolean(partial.floatingPanelEnabled);
  if (partial.floatingPanelX !== undefined) allowed.floatingPanelX = Math.max(-200, Math.min(5000, Number(partial.floatingPanelX) || 0));
  if (partial.floatingPanelY !== undefined) allowed.floatingPanelY = Math.max(-200, Math.min(5000, Number(partial.floatingPanelY) || 0));
  if (partial.runInBackground !== undefined) allowed.runInBackground = Boolean(partial.runInBackground);
  if (partial.cursorId !== undefined) allowed.cursorId = String(partial.cursorId).slice(0, 40) || 'default';
  if (partial.cursorOnWindows !== undefined) allowed.cursorOnWindows = Boolean(partial.cursorOnWindows);
  if (partial.sphereColor !== undefined) {
    const cleanHex = String(partial.sphereColor).trim();
    if (/^#[0-9a-fA-F]{6}$/.test(cleanHex)) {
      allowed.sphereColor = cleanHex.toUpperCase();
    }
  }
  if (partial.continuousListening !== undefined) {
    allowed.continuousListening = Boolean(partial.continuousListening);
  }

  try {
    await updateDoc(ref, allowed);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadSystemConfig(): Promise<SystemConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'systemConfig', 'global'));
    if (snap.exists()) return snap.data() as SystemConfig;
    return null;
  } catch {
    return null;
  }
}

export async function saveSystemConfig(
  adminEmail: string,
  config: { announcement: string; extensionVersion?: string; maintenanceMode: boolean }
): Promise<SystemConfig> {
  const path = 'systemConfig/global';
  const payload: SystemConfig = {
    announcement: config.announcement.slice(0, 400),
    extensionVersion: (config.extensionVersion || EXTENSION_VERSION).slice(0, 24),
    maintenanceMode: Boolean(config.maintenanceMode),
    updatedBy: adminEmail.slice(0, 254),
  };
  try {
    await setDoc(doc(db, 'systemConfig', 'global'), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadAllUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadApiKeys(uid: string): Promise<Partial<Record<ApiKeyProviderId, ApiKeyRecord>>> {
  const path = `users/${uid}/apiKeys`;
  try {
    const q = query(
      collection(db, 'users', uid, 'apiKeys'),
      where('ownerId', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    const out: Partial<Record<ApiKeyProviderId, ApiKeyRecord>> = {};
    snap.forEach((d) => {
      const data = d.data() as ApiKeyRecord;
      out[data.providerId] = data;
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveApiKeyRecord(
  uid: string,
  providerId: ApiKeyProviderId,
  apiKey: string,
  items: Array<ProviderModelItem | ProviderVoiceItem>
): Promise<ApiKeyRecord> {
  const path = `users/${uid}/apiKeys/${providerId}`;
  const ref = doc(db, 'users', uid, 'apiKeys', providerId);
  const compactItems = items.map((it) => ({
    id: String(it.id).slice(0, 160),
    name: String(it.name || it.id).slice(0, 120),
    ...('hasVision' in it ? { hasVision: Boolean(it.hasVision) } : {}),
    ...('isFree' in it ? { isFree: Boolean(it.isFree) } : {}),
    ...('description' in it && it.description ? { description: String(it.description).slice(0, 120) } : {}),
  }));

  const record: ApiKeyRecord = {
    ownerId: uid,
    providerId,
    apiKey: apiKey.trim().slice(0, 512),
    maskedKey: maskApiKey(apiKey),
    items: compactItems,
    verified: true,
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        apiKey: record.apiKey,
        maskedKey: record.maskedKey,
        items: record.items,
        verified: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        providerId,
        apiKey: record.apiKey,
        maskedKey: record.maskedKey,
        items: record.items,
        verified: true,
        updatedAt: serverTimestamp(),
      });
    }
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeApiKeyRecord(uid: string, providerId: ApiKeyProviderId): Promise<void> {
  const path = `users/${uid}/apiKeys/${providerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'apiKeys', providerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadPermissions(uid: string): Promise<PermissionRule[]> {
  const path = `users/${uid}/permissions`;
  try {
    const q = query(
      collection(db, 'users', uid, 'permissions'),
      where('ownerId', '==', uid),
      limit(40)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PermissionRule);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePermanentPermission(
  uid: string,
  actionKey: string,
  label: string
): Promise<PermissionRule> {
  const safeKey = actionKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const path = `users/${uid}/permissions/${safeKey}`;
  const ref = doc(db, 'users', uid, 'permissions', safeKey);
  const rule: PermissionRule = {
    ownerId: uid,
    actionKey: safeKey,
    label: label.slice(0, 120),
    decision: 'always',
  };
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...rule,
        createdAt: serverTimestamp(),
      });
    }
    return rule;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePermissionRule(uid: string, actionKey: string): Promise<void> {
  const path = `users/${uid}/permissions/${actionKey}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'permissions', actionKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadConversations(uid: string): Promise<Conversation[]> {
  const path = `users/${uid}/conversations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Conversation, 'id'>) }));
    return list.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createConversation(
  uid: string,
  title: string,
  provider: ChatProviderId,
  model: string,
  options?: {
    mode?: WorkspaceMode;
    pinned?: boolean;
    projectName?: string;
    projectPath?: string;
  }
): Promise<Conversation> {
  const id = makeId('conv');
  const path = `users/${uid}/conversations/${id}`;
  const mode: WorkspaceMode = options?.mode === 'dev' ? 'dev' : 'chat';
  const conv: Conversation = {
    id,
    ownerId: uid,
    title: (title.trim() || (mode === 'dev' ? 'Novo projeto' : 'Nova conversa')).slice(0, 120),
    provider,
    model: model.slice(0, 120),
    pinned: Boolean(options?.pinned),
    mode,
    ...(options?.projectName ? { projectName: options.projectName.slice(0, 120) } : {}),
    ...(options?.projectPath ? { projectPath: options.projectPath.slice(0, 500) } : {}),
  };
  try {
    const payload: Record<string, unknown> = {
      ownerId: conv.ownerId,
      title: conv.title,
      provider: conv.provider,
      model: conv.model,
      pinned: Boolean(conv.pinned),
      mode: conv.mode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (conv.projectName !== undefined) payload.projectName = conv.projectName;
    if (conv.projectPath !== undefined) payload.projectPath = conv.projectPath;
    await setDoc(doc(db, 'users', uid, 'conversations', id), payload);
    return conv;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteConversation(uid: string, convId: string): Promise<void> {
  const path = `users/${uid}/conversations/${convId}`;
  try {
    const msgsSnap = await getDocs(
      query(
        collection(db, 'users', uid, 'conversations', convId, 'messages'),
        where('ownerId', '==', uid),
        limit(100)
      )
    );
    for (const m of msgsSnap.docs) {
      await deleteDoc(m.ref);
    }
    await deleteDoc(doc(db, 'users', uid, 'conversations', convId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function touchConversation(
  uid: string,
  convId: string,
  updates: {
    title?: string;
    provider?: ChatProviderId;
    model?: string;
    pinned?: boolean;
    mode?: WorkspaceMode;
    projectName?: string;
    projectPath?: string;
  }
): Promise<void> {
  const path = `users/${uid}/conversations/${convId}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (updates.title !== undefined && updates.title.trim()) payload.title = updates.title.trim().slice(0, 120);
    if (updates.provider !== undefined) payload.provider = updates.provider;
    if (updates.model !== undefined) payload.model = updates.model.slice(0, 120);
    if (updates.pinned !== undefined) payload.pinned = Boolean(updates.pinned);
    if (updates.mode !== undefined) payload.mode = updates.mode;
    if (updates.projectName !== undefined) payload.projectName = updates.projectName.slice(0, 120);
    if (updates.projectPath !== undefined) payload.projectPath = updates.projectPath.slice(0, 500);
    await updateDoc(doc(db, 'users', uid, 'conversations', convId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadMessages(uid: string, convId: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/conversations/${convId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'conversations', convId, 'messages'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function appendMessage(
  uid: string,
  convId: string,
  msg: {
    role: 'user' | 'assistant';
    content: string;
    hasAttachment?: boolean;
    attachmentName?: string;
    actionStatus?: ActionStatus;
    action?: VortexAction | null;
    localImagePreview?: string;
  }
): Promise<ChatMessage> {
  const id = makeId('msg');
  const path = `users/${uid}/conversations/${convId}/messages/${id}`;
  const docData = {
    ownerId: auth.currentUser?.uid || uid,
    role: msg.role,
    content: msg.content.slice(0, 900000),
    hasAttachment: Boolean(msg.hasAttachment),
    attachmentName: (msg.attachmentName || '').slice(0, 120),
    actionStatus: msg.actionStatus || (msg.action ? 'pending' : 'none'),
    actionType: (msg.action?.type || '').slice(0, 48),
    actionTitle: (msg.action?.title || '').slice(0, 160),
    actionPayload: (msg.action?.payload || '').slice(0, 3900),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'conversations', convId, 'messages', id), {
      ...docData,
      createdAt: serverTimestamp(),
    });
    return {
      id,
      ...docData,
      localImagePreview: msg.localImagePreview,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateMessageActionStatus(
  uid: string,
  convId: string,
  messageId: string,
  actionStatus: ActionStatus,
  content?: string
): Promise<void> {
  const path = `users/${uid}/conversations/${convId}/messages/${messageId}`;
  try {
    const payload: Record<string, unknown> = { actionStatus };
    if (content !== undefined) payload.content = content.slice(0, 900000);
    await updateDoc(doc(db, 'users', uid, 'conversations', convId, 'messages', messageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
