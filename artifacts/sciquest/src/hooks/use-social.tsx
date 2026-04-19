import { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode, useMemo } from "react";
import {
  getFriends, sendFriendRequest, acceptFriendRequest, removeFriend, setNickname,
  getConversations, createDirectConversation, createGroupConversation,
  updateConversation, leaveConversation, kickParticipant,
  getMessages, sendMessage, editMessage, deleteMessage,
  type FriendEntry, type ConversationEntry, type MessageEntry,
} from "@/lib/social-api";
import { useAuth } from "@/hooks/use-auth";

const SEEN_KEY = "sciquest_seen_conv";

function getSeenMap(): Record<number, string> {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "{}"); } catch { return {}; }
}
function markSeen(convId: number) {
  const map = getSeenMap();
  map[convId] = new Date().toISOString();
  localStorage.setItem(SEEN_KEY, JSON.stringify(map));
}

interface SocialContextValue {
  friends: FriendEntry[];
  pendingIncoming: FriendEntry[];
  acceptedFriends: FriendEntry[];
  conversations: ConversationEntry[];
  unreadConvIds: Set<number>;
  activeConvId: number | null;
  activeMessages: MessageEntry[];
  hasMoreMessages: boolean;
  loadingMoreMessages: boolean;
  isChatOpen: boolean;
  friendsOpen: boolean;
  loadingFriends: boolean;

  setFriendsOpen: (open: boolean) => void;
  openChat: (convId: number) => void;
  closeChat: () => void;
  openDMWithFriend: (friendUserId: number) => Promise<void>;
  sendFriendReq: (displayId: string) => Promise<void>;
  acceptReq: (friendshipId: number) => Promise<void>;
  removeReq: (friendshipId: number) => Promise<void>;
  sendMsg: (content: string) => Promise<void>;
  editMsg: (messageId: number, content: string) => Promise<void>;
  deleteMsg: (messageId: number) => Promise<void>;
  loadMoreMessages: () => Promise<void>;
  setFriendNickname: (friendshipId: number, nickname: string | null) => Promise<void>;
  createGroup: (name: string, participantIds: number[]) => Promise<void>;
  updateGroup: (convId: number, updates: { name?: string; avatarUrl?: string | null }) => Promise<void>;
  leaveGroup: (convId: number) => Promise<void>;
  kickMember: (convId: number, targetUserId: number) => Promise<void>;
  refreshFriends: () => void;
  refreshConversations: () => void;
}

const SocialContext = createContext<SocialContextValue | null>(null);

export function SocialProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const [conversations, setConversations] = useState<ConversationEntry[]>([]);
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [activeMessages, setActiveMessages] = useState<MessageEntry[]>([]);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingMoreMessages, setLoadingMoreMessages] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [friendsOpen, setFriendsOpen] = useState(false);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeConvIdRef = useRef<number | null>(null);

  useEffect(() => { activeConvIdRef.current = activeConvId; }, [activeConvId]);

  const refreshFriends = useCallback(async () => {
    if (!user) return;
    setLoadingFriends(true);
    try { const data = await getFriends(); setFriends(data); } catch {}
    setLoadingFriends(false);
  }, [user]);

  const refreshConversations = useCallback(async () => {
    if (!user) return;
    try { const data = await getConversations(); setConversations(data); } catch {}
  }, [user]);

  // Poll for the latest messages (replaces only messages newer than what we have)
  const refreshMessages = useCallback(async () => {
    const convId = activeConvIdRef.current;
    if (!convId) return;
    try {
      const page = await getMessages(convId);
      setActiveMessages(prev => {
        if (prev.length === 0) {
          setHasMoreMessages(page.hasMore);
          return page.messages;
        }
        // Merge: keep anything older than what the server returned, append newer ones
        const latestKnownId = prev[prev.length - 1].id;
        const newOnes = page.messages.filter(m => m.id > latestKnownId);
        if (newOnes.length === 0) return prev;
        return [...prev, ...newOnes];
      });
    } catch {}
  }, []);

  useEffect(() => {
    if (user) { refreshFriends(); refreshConversations(); }
  }, [user]);

  // Background polling for conversations (badge freshness)
  useEffect(() => {
    if (!user) return;
    const t = setInterval(refreshConversations, 30000);
    return () => clearInterval(t);
  }, [user, refreshConversations]);

  // Message polling when chat is open
  useEffect(() => {
    if (isChatOpen && activeConvId) {
      // Full load on open
      (async () => {
        try {
          const page = await getMessages(activeConvId);
          setActiveMessages(page.messages);
          setHasMoreMessages(page.hasMore);
        } catch {}
      })();
      pollRef.current = setInterval(refreshMessages, 2000);
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [isChatOpen, activeConvId]);

  // Conversations polling when friends bar is open
  useEffect(() => {
    if (friendsOpen) {
      refreshConversations();
      const t = setInterval(refreshConversations, 5000);
      return () => clearInterval(t);
    }
  }, [friendsOpen]);

  // Compute unread conversations
  const unreadConvIds = useMemo<Set<number>>(() => {
    if (!user) return new Set();
    const seen = getSeenMap();
    const ids = new Set<number>();
    for (const conv of conversations) {
      const lm = conv.lastMessage;
      if (!lm) continue;
      if (lm.senderId === user.id) continue;
      const lastSeen = seen[conv.id];
      if (!lastSeen || lm.createdAt > lastSeen) {
        ids.add(conv.id);
      }
    }
    return ids;
  }, [conversations, user]);

  const openChat = useCallback((convId: number) => {
    markSeen(convId);
    setActiveMessages([]);
    setHasMoreMessages(false);
    setActiveConvId(convId);
    setIsChatOpen(true);
  }, []);

  const closeChat = useCallback(() => {
    if (activeConvIdRef.current) markSeen(activeConvIdRef.current);
    setIsChatOpen(false);
    setActiveConvId(null);
    setActiveMessages([]);
    setHasMoreMessages(false);
  }, []);

  const loadMoreMessages = useCallback(async () => {
    const convId = activeConvIdRef.current;
    if (!convId || loadingMoreMessages) return;
    setLoadingMoreMessages(true);
    try {
      const oldestId = activeMessages[0]?.id;
      const page = await getMessages(convId, oldestId);
      setActiveMessages(prev => [...page.messages, ...prev]);
      setHasMoreMessages(page.hasMore);
    } catch {}
    setLoadingMoreMessages(false);
  }, [activeMessages, loadingMoreMessages]);

  const openDMWithFriend = useCallback(async (friendUserId: number) => {
    const conv = await createDirectConversation(friendUserId);
    await refreshConversations();
    openChat(conv.id);
  }, [openChat, refreshConversations]);

  const sendFriendReq = useCallback(async (displayId: string) => {
    await sendFriendRequest(displayId); await refreshFriends();
  }, [refreshFriends]);

  const acceptReq = useCallback(async (friendshipId: number) => {
    await acceptFriendRequest(friendshipId); await refreshFriends();
  }, [refreshFriends]);

  const removeReq = useCallback(async (friendshipId: number) => {
    await removeFriend(friendshipId); await refreshFriends();
  }, [refreshFriends]);

  const sendMsg = useCallback(async (content: string) => {
    const convId = activeConvIdRef.current;
    if (!convId) return;
    const msg = await sendMessage(convId, content);
    setActiveMessages(prev => [...prev, msg]);
    markSeen(convId);
    refreshConversations();
  }, [refreshConversations]);

  const editMsg = useCallback(async (messageId: number, content: string) => {
    const convId = activeConvIdRef.current;
    if (!convId) return;
    const updated = await editMessage(convId, messageId, content);
    setActiveMessages(prev => prev.map(m =>
      m.id === messageId ? { ...m, content: updated.content, editedAt: updated.editedAt } : m
    ));
  }, []);

  const deleteMsg = useCallback(async (messageId: number) => {
    const convId = activeConvIdRef.current;
    if (!convId) return;
    await deleteMessage(convId, messageId);
    setActiveMessages(prev => prev.filter(m => m.id !== messageId));
  }, []);

  const setFriendNickname = useCallback(async (friendshipId: number, nickname: string | null) => {
    const result = await setNickname(friendshipId, nickname);
    setFriends(prev => prev.map(f =>
      f.friendshipId === friendshipId ? { ...f, nickname: result.nickname } : f
    ));
  }, []);

  const createGroup = useCallback(async (name: string, participantIds: number[]) => {
    const conv = await createGroupConversation(name, participantIds);
    await refreshConversations();
    openChat(conv.id);
  }, [openChat, refreshConversations]);

  const updateGroup = useCallback(async (convId: number, updates: { name?: string; avatarUrl?: string | null }) => {
    const updated = await updateConversation(convId, updates);
    setConversations(prev => prev.map(c =>
      c.id === convId ? { ...c, name: updated.name ?? c.name, avatarUrl: updated.avatarUrl } : c
    ));
  }, []);

  const leaveGroup = useCallback(async (convId: number) => {
    await leaveConversation(convId);
    setConversations(prev => prev.filter(c => c.id !== convId));
    if (activeConvIdRef.current === convId) { setIsChatOpen(false); setActiveConvId(null); setActiveMessages([]); }
  }, []);

  const kickMember = useCallback(async (convId: number, targetUserId: number) => {
    await kickParticipant(convId, targetUserId);
    setConversations(prev => prev.map(c =>
      c.id === convId ? { ...c, participants: c.participants.filter(p => p.id !== targetUserId) } : c
    ));
  }, []);

  const pendingIncoming = friends.filter(f => f.status === "pending" && !f.isRequester);
  const acceptedFriends = friends.filter(f => f.status === "accepted");

  return (
    <SocialContext.Provider value={{
      friends, pendingIncoming, acceptedFriends, conversations, unreadConvIds,
      activeConvId, activeMessages, hasMoreMessages, loadingMoreMessages,
      isChatOpen, friendsOpen, loadingFriends,
      setFriendsOpen, openChat, closeChat, openDMWithFriend,
      sendFriendReq, acceptReq, removeReq, sendMsg, editMsg, deleteMsg, loadMoreMessages,
      setFriendNickname, createGroup, updateGroup, leaveGroup, kickMember,
      refreshFriends, refreshConversations,
    }}>
      {children}
    </SocialContext.Provider>
  );
}

export function useSocial() {
  const ctx = useContext(SocialContext);
  if (!ctx) throw new Error("useSocial must be used within SocialProvider");
  return ctx;
}
