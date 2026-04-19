const BASE = (import.meta.env.BASE_URL?.replace(/\/$/, "") || "") + "/api";

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem("sciquest_token");
  return token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" };
}

async function apiFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, { ...options, headers: { ...authHeaders(), ...options?.headers } });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }
  return res.json();
}

// ─── Users ───────────────────────────────────────────────────────────────────
export interface SocialUser {
  id: number;
  username: string;
  avatarUrl: string | null;
  displayId: string;
}

export function findUserByDisplayId(displayId: string): Promise<SocialUser> {
  return apiFetch(`/friends/find?displayId=${encodeURIComponent(displayId)}`);
}

// ─── Friends ─────────────────────────────────────────────────────────────────
export interface FriendEntry {
  friendshipId: number;
  status: "pending" | "accepted" | "rejected";
  isRequester: boolean;
  user: SocialUser | null;
  nickname: string | null;
  createdAt: string;
}

export function getFriends(): Promise<FriendEntry[]> {
  return apiFetch("/friends");
}

export function sendFriendRequest(displayId: string): Promise<FriendEntry> {
  return apiFetch("/friends/request", { method: "POST", body: JSON.stringify({ displayId }) });
}

export function acceptFriendRequest(friendshipId: number): Promise<void> {
  return apiFetch(`/friends/${friendshipId}/accept`, { method: "POST" });
}

export function removeFriend(friendshipId: number): Promise<void> {
  return apiFetch(`/friends/${friendshipId}`, { method: "DELETE" });
}

export function setNickname(friendshipId: number, nickname: string | null): Promise<{ success: boolean; nickname: string | null }> {
  return apiFetch(`/friends/${friendshipId}/nickname`, { method: "PATCH", body: JSON.stringify({ nickname }) });
}

// ─── Conversations ────────────────────────────────────────────────────────────
export interface ConversationEntry {
  id: number;
  type: "direct" | "group";
  name: string;
  avatarUrl: string | null;
  createdBy: number;
  otherUserId: number | null;
  participants: (SocialUser & { displayId: string })[];
  lastMessage: { content: string; senderId: number; senderUsername: string | null; createdAt: string } | null;
  createdAt: string;
}

export interface MessageEntry {
  id: number;
  content: string;
  senderId: number;
  senderUsername: string;
  senderAvatar: string | null;
  editedAt: string | null;
  createdAt: string;
}

export function getConversations(): Promise<ConversationEntry[]> {
  return apiFetch("/conversations");
}

export function createDirectConversation(participantId: number): Promise<{ id: number }> {
  return apiFetch("/conversations", {
    method: "POST",
    body: JSON.stringify({ type: "direct", participantIds: [participantId] }),
  });
}

export function createGroupConversation(name: string, participantIds: number[]): Promise<{ id: number }> {
  return apiFetch("/conversations", {
    method: "POST",
    body: JSON.stringify({ type: "group", name, participantIds }),
  });
}

export function updateConversation(conversationId: number, updates: { name?: string; avatarUrl?: string | null }): Promise<{ id: number; name: string | null; avatarUrl: string | null }> {
  return apiFetch(`/conversations/${conversationId}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export function leaveConversation(conversationId: number): Promise<{ success: boolean }> {
  return apiFetch(`/conversations/${conversationId}/leave`, { method: "POST" });
}

export function kickParticipant(conversationId: number, targetUserId: number): Promise<{ success: boolean }> {
  return apiFetch(`/conversations/${conversationId}/participants/${targetUserId}`, { method: "DELETE" });
}

export interface MessagesPage {
  messages: MessageEntry[];
  hasMore: boolean;
}

export function getMessages(conversationId: number, beforeId?: number): Promise<MessagesPage> {
  const qs = beforeId ? `?before=${beforeId}` : "";
  return apiFetch(`/conversations/${conversationId}/messages${qs}`);
}

export function sendMessage(conversationId: number, content: string): Promise<MessageEntry> {
  return apiFetch(`/conversations/${conversationId}/messages`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

export function editMessage(conversationId: number, messageId: number, content: string): Promise<{ id: number; content: string; editedAt: string | null }> {
  return apiFetch(`/conversations/${conversationId}/messages/${messageId}`, {
    method: "PATCH",
    body: JSON.stringify({ content }),
  });
}

export function deleteMessage(conversationId: number, messageId: number): Promise<{ success: boolean }> {
  return apiFetch(`/conversations/${conversationId}/messages/${messageId}`, { method: "DELETE" });
}
