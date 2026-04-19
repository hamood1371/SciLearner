import { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import { useSocial } from "@/hooks/use-social";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  X, Send, Loader2, MessageCircle, ChevronLeft, UsersRound,
  Pencil, Trash2, Check, Settings, LogOut, Camera, ShieldAlert, ChevronUp,
} from "lucide-react";
import { censor } from "@/lib/profanity";

export { useSocial as useSocialConversations };

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function resizeImage(file: File, size: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = size; canvas.height = size;
      const ctx = canvas.getContext("2d")!;
      const min = Math.min(img.width, img.height);
      const sx = (img.width - min) / 2;
      const sy = (img.height - min) / 2;
      ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.85));
    };
    img.src = url;
  });
}

export function ChatPanel() {
  const { user } = useAuth();
  const {
    isChatOpen, closeChat,
    activeConvId, activeMessages, conversations,
    hasMoreMessages, loadingMoreMessages, loadMoreMessages,
    sendMsg, editMsg, deleteMsg, updateGroup, leaveGroup, kickMember,
    openChat, friendsOpen,
  } = useSocial();

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [showList, setShowList] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editContent, setEditContent] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  // Track if user is near the bottom so we know whether to auto-scroll
  const isAtBottomRef = useRef(true);
  // When we send a message ourselves, force scroll to bottom
  const forcScrollRef = useRef(false);
  // When loading more (older) messages, remember scroll height before prepend
  const prevScrollHeightRef = useRef<number | null>(null);

  const activeConv = conversations.find(c => c.id === activeConvId);
  const isAdmin = activeConv?.createdBy === user?.id;

  // Track whether user is near the bottom
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    isAtBottomRef.current = el.scrollTop + el.clientHeight >= el.scrollHeight - 60;
  }, []);

  // After messages update: scroll to bottom if needed, or restore scroll pos after load-more
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (prevScrollHeightRef.current !== null) {
      // Restore scroll position after loading older messages
      const added = el.scrollHeight - prevScrollHeightRef.current;
      el.scrollTop = added;
      prevScrollHeightRef.current = null;
      return;
    }

    if (forcScrollRef.current || isAtBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      forcScrollRef.current = false;
    }
  }, [activeMessages]);

  // Scroll to bottom on conversation switch
  useEffect(() => {
    isAtBottomRef.current = true;
    forcScrollRef.current = true;
  }, [activeConvId]);

  useEffect(() => { setShowSettings(false); setShowList(false); }, [activeConvId]);

  if (!isChatOpen) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || sending) return;
    setSending(true);
    forcScrollRef.current = true;
    try { await sendMsg(input.trim()); setInput(""); } catch {}
    setSending(false);
  };

  const handleLoadMore = async () => {
    const el = scrollRef.current;
    if (el) prevScrollHeightRef.current = el.scrollHeight;
    await loadMoreMessages();
  };

  const startEdit = (msgId: number, content: string) => { setEditingId(msgId); setEditContent(content); };
  const cancelEdit = () => { setEditingId(null); setEditContent(""); };
  const saveEdit = async (msgId: number) => {
    if (!editContent.trim()) return;
    setSavingEdit(true);
    try { await editMsg(msgId, editContent.trim()); cancelEdit(); } catch {}
    setSavingEdit(false);
  };
  const handleDelete = async (msgId: number) => { try { await deleteMsg(msgId); } catch {} };

  const handleLeave = async () => {
    if (!activeConvId) return;
    if (!confirm("Leave this group chat?")) return;
    await leaveGroup(activeConvId);
  };

  const handleKick = async (targetUserId: number, username: string) => {
    if (!activeConvId) return;
    if (!confirm(`Kick ${username} from the group?`)) return;
    await kickMember(activeConvId, targetUserId);
  };

  const handleSaveName = async () => {
    if (!activeConvId || !newName.trim()) return;
    setSavingName(true);
    try { await updateGroup(activeConvId, { name: newName.trim() }); setEditingName(false); } catch {}
    setSavingName(false);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeConvId) return;
    setUploadingAvatar(true);
    try {
      const dataUrl = await resizeImage(file, 256);
      await updateGroup(activeConvId, { avatarUrl: dataUrl });
    } catch {}
    setUploadingAvatar(false);
    e.target.value = "";
  };

  const rightOffset = friendsOpen ? "right-4 md:right-80" : "right-4";

  return (
    <div
      className={`fixed bottom-0 sm:bottom-4 ${rightOffset} z-50 w-full sm:w-80 max-w-full shadow-2xl sm:rounded-2xl rounded-t-2xl border border-border bg-card flex flex-col overflow-hidden transition-all duration-300 animate-in slide-in-from-bottom-4`}
      style={{ maxHeight: "min(480px, 85dvh)" }}
    >
      {/* Header */}
      <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border bg-card shrink-0">
        <button
          onClick={() => { setShowList(!showList); setShowSettings(false); }}
          className="hover:bg-foreground/5 p-1 rounded-lg transition-colors"
        >
          {showList || showSettings
            ? <MessageCircle className="w-4 h-4 text-muted-foreground" />
            : <ChevronLeft className="w-4 h-4 text-muted-foreground" />}
        </button>

        {showList ? (
          <span className="font-semibold text-foreground text-sm flex-1">All Chats</span>
        ) : showSettings ? (
          <span className="font-semibold text-foreground text-sm flex-1">Group Settings</span>
        ) : (
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <div className="relative w-7 h-7 shrink-0">
              {activeConv?.avatarUrl ? (
                <img src={activeConv.avatarUrl} className="w-7 h-7 rounded-full object-cover" />
              ) : (
                <div className="w-7 h-7 rounded-full bg-secondary/20 flex items-center justify-center">
                  {activeConv?.type === "group"
                    ? <UsersRound className="w-3.5 h-3.5 text-secondary" />
                    : <MessageCircle className="w-3.5 h-3.5 text-secondary" />}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-foreground truncate">{activeConv?.name ?? "Chat"}</div>
              {activeConv?.type === "group" && (
                <div className="text-[10px] text-muted-foreground">{activeConv.participants.length} members</div>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center gap-0.5 ml-auto">
          {!showList && activeConv?.type === "group" && (
            <button
              onClick={() => { setShowSettings(!showSettings); setShowList(false); }}
              className="hover:bg-foreground/5 p-1 rounded-lg transition-colors"
              title="Group settings"
            >
              <Settings className="w-4 h-4 text-muted-foreground" />
            </button>
          )}
          <button onClick={closeChat} className="hover:bg-foreground/5 p-1 rounded-lg transition-colors">
            <X className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
      </div>

      {/* Conversation list overlay */}
      {showList ? (
        <ScrollArea className="flex-1">
          <div className="p-2 space-y-1">
            {conversations.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-6">No conversations yet.</p>
            )}
            {conversations.map(conv => (
              <button
                key={conv.id}
                onClick={() => { openChat(conv.id); setShowList(false); }}
                className={`w-full flex items-center gap-2 px-2 py-2 rounded-xl text-left hover:bg-foreground/5 transition-colors ${conv.id === activeConvId ? "bg-primary/10 border border-primary/20" : ""}`}
              >
                <div className="w-8 h-8 rounded-full overflow-hidden bg-foreground/10 flex items-center justify-center shrink-0">
                  {conv.avatarUrl
                    ? <img src={conv.avatarUrl} className="w-full h-full object-cover" />
                    : conv.type === "group"
                      ? <UsersRound className="w-4 h-4 text-primary" />
                      : <MessageCircle className="w-4 h-4 text-secondary" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-foreground truncate">{conv.name}</div>
                  {conv.lastMessage && (
                    <div className="text-[10px] text-muted-foreground truncate">{censor(conv.lastMessage.content)}</div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </ScrollArea>

      /* Group settings panel */
      ) : showSettings && activeConv?.type === "group" ? (
        <ScrollArea className="flex-1">
          <div className="p-3 space-y-4">
            {isAdmin && (
              <div className="flex flex-col items-center gap-2">
                <div className="relative">
                  <div className="w-16 h-16 rounded-full overflow-hidden bg-secondary/20 flex items-center justify-center border-2 border-border">
                    {activeConv.avatarUrl
                      ? <img src={activeConv.avatarUrl} className="w-full h-full object-cover" />
                      : <UsersRound className="w-7 h-7 text-secondary" />}
                  </div>
                  <button
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-primary flex items-center justify-center border-2 border-card hover:bg-primary/90 transition-colors"
                  >
                    {uploadingAvatar ? <Loader2 className="w-3 h-3 text-foreground animate-spin" /> : <Camera className="w-3 h-3 text-foreground" />}
                  </button>
                  <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                </div>
                <span className="text-[10px] text-muted-foreground">Tap camera to change photo</span>
              </div>
            )}

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Group Name</p>
              {isAdmin ? (
                editingName ? (
                  <div className="flex items-center gap-1">
                    <input
                      className="flex-1 text-sm px-2 py-1.5 rounded-lg bg-foreground/10 border border-primary/40 text-foreground outline-none"
                      value={newName}
                      onChange={e => setNewName(e.target.value.slice(0, 40))}
                      onKeyDown={e => { if (e.key === "Enter") handleSaveName(); if (e.key === "Escape") setEditingName(false); }}
                      autoFocus
                      maxLength={40}
                    />
                    <button onClick={handleSaveName} disabled={savingName} className="w-7 h-7 rounded-lg bg-green-500/20 hover:bg-green-500/40 flex items-center justify-center transition-colors">
                      {savingName ? <Loader2 className="w-3.5 h-3.5 text-green-500 animate-spin" /> : <Check className="w-3.5 h-3.5 text-green-500" />}
                    </button>
                    <button onClick={() => setEditingName(false)} className="w-7 h-7 rounded-lg bg-red-500/20 hover:bg-red-500/40 flex items-center justify-center transition-colors">
                      <X className="w-3.5 h-3.5 text-red-500" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => { setEditingName(true); setNewName(activeConv.name); }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-foreground/5 border border-border hover:border-primary/30 transition-colors text-left group"
                  >
                    <span className="text-sm text-foreground font-medium">{activeConv.name}</span>
                    <Pencil className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary" />
                  </button>
                )
              ) : (
                <div className="px-3 py-2 rounded-xl bg-foreground/5 text-sm text-foreground font-medium">{activeConv.name}</div>
              )}
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Members ({activeConv.participants.length})</p>
              <div className="space-y-1">
                {activeConv.participants.map(p => (
                  <div key={p.id} className="flex items-center gap-2 px-2 py-1.5 rounded-xl hover:bg-foreground/5 group">
                    <Avatar className="w-7 h-7 shrink-0">
                      <AvatarImage src={p.avatarUrl || undefined} />
                      <AvatarFallback className="text-[10px] bg-secondary/20 text-secondary">{p.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-foreground truncate">{p.username}</div>
                      {p.id === activeConv.createdBy && (
                        <div className="text-[10px] text-primary flex items-center gap-0.5">
                          <ShieldAlert className="w-2.5 h-2.5" /> Admin
                        </div>
                      )}
                    </div>
                    {isAdmin && p.id !== user?.id && (
                      <button
                        onClick={() => handleKick(p.id, p.username)}
                        className="opacity-0 group-hover:opacity-100 w-6 h-6 rounded-md bg-red-500/10 hover:bg-red-500/30 flex items-center justify-center transition-all"
                        title={`Kick ${p.username}`}
                      >
                        <X className="w-3 h-3 text-red-400" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <button
              onClick={handleLeave}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-red-400 text-sm font-medium transition-colors"
            >
              <LogOut className="w-4 h-4" /> Leave Group
            </button>
          </div>
        </ScrollArea>

      ) : (
        <>
          {/* Messages — native scroll div for full control */}
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="flex-1 px-3 py-2 overflow-y-auto"
            style={{ scrollbarWidth: "thin" }}
          >
            {/* Load more older messages */}
            {hasMoreMessages && (
              <div className="flex justify-center mb-3">
                <button
                  onClick={handleLoadMore}
                  disabled={loadingMoreMessages}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-foreground/8 hover:bg-foreground/12 border border-border text-xs text-muted-foreground transition-colors disabled:opacity-50"
                >
                  {loadingMoreMessages
                    ? <Loader2 className="w-3 h-3 animate-spin" />
                    : <ChevronUp className="w-3 h-3" />}
                  {loadingMoreMessages ? "Loading…" : "Load older messages"}
                </button>
              </div>
            )}

            {activeMessages.length === 0 && !hasMoreMessages && (
              <div className="h-full flex flex-col items-center justify-center py-8 text-center">
                <MessageCircle className="w-8 h-8 text-muted-foreground/30 mb-2" />
                <p className="text-xs text-muted-foreground">No messages yet. Say hello!</p>
              </div>
            )}

            <div className="space-y-2">
              {activeMessages.map((msg, i) => {
                const isMe = msg.senderId === user?.id;
                const canDelete = isMe || isAdmin;
                const showAvatar = !isMe && (i === 0 || activeMessages[i - 1].senderId !== msg.senderId);
                const isEditing = editingId === msg.id;

                return (
                  <div key={msg.id} className={`flex items-end gap-1.5 group ${isMe ? "flex-row-reverse" : "flex-row"}`}>
                    {!isMe && (
                      <div className="w-6 shrink-0">
                        {showAvatar && (
                          <Avatar className="w-6 h-6">
                            <AvatarImage src={msg.senderAvatar || undefined} />
                            <AvatarFallback className="text-[8px] bg-secondary/20 text-secondary">{msg.senderUsername.slice(0, 2).toUpperCase()}</AvatarFallback>
                          </Avatar>
                        )}
                      </div>
                    )}
                    <div className={`max-w-[70%] ${isMe ? "items-end" : "items-start"} flex flex-col gap-0.5`}>
                      {showAvatar && !isMe && (
                        <span className="text-[10px] text-muted-foreground ml-1">{msg.senderUsername}</span>
                      )}
                      {isEditing ? (
                        <div className="flex items-center gap-1 w-full">
                          <input
                            className="flex-1 text-sm px-2 py-1 rounded-xl bg-foreground/10 border border-primary/40 text-foreground outline-none min-w-0"
                            value={editContent}
                            onChange={e => setEditContent(e.target.value)}
                            onKeyDown={e => { if (e.key === "Enter") saveEdit(msg.id); if (e.key === "Escape") cancelEdit(); }}
                            autoFocus
                          />
                          <button onClick={() => saveEdit(msg.id)} disabled={savingEdit} className="w-6 h-6 rounded-lg bg-green-500/20 hover:bg-green-500/40 flex items-center justify-center transition-colors shrink-0">
                            {savingEdit ? <Loader2 className="w-3 h-3 text-green-500 animate-spin" /> : <Check className="w-3 h-3 text-green-500" />}
                          </button>
                          <button onClick={cancelEdit} className="w-6 h-6 rounded-lg bg-red-500/20 hover:bg-red-500/40 flex items-center justify-center transition-colors shrink-0">
                            <X className="w-3 h-3 text-red-500" />
                          </button>
                        </div>
                      ) : (
                        <div className="relative flex items-end gap-1">
                          {(isMe || isAdmin) && (
                            <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity mb-0.5 order-first">
                              {isMe && (
                                <button onClick={() => startEdit(msg.id, msg.content)} className="w-5 h-5 rounded-md bg-foreground/10 hover:bg-foreground/20 flex items-center justify-center transition-colors" title="Edit">
                                  <Pencil className="w-2.5 h-2.5 text-muted-foreground" />
                                </button>
                              )}
                              {canDelete && (
                                <button onClick={() => handleDelete(msg.id)} className="w-5 h-5 rounded-md bg-red-500/10 hover:bg-red-500/30 flex items-center justify-center transition-colors" title="Delete">
                                  <Trash2 className="w-2.5 h-2.5 text-red-400" />
                                </button>
                              )}
                            </div>
                          )}
                          <div className={`px-3 py-1.5 rounded-2xl text-sm leading-relaxed ${
                            isMe ? "bg-primary text-primary-foreground rounded-br-sm" : "bg-foreground/10 text-foreground rounded-bl-sm"
                          }`}>
                            {censor(msg.content)}
                          </div>
                        </div>
                      )}
                      <div className="flex items-center gap-1 px-1">
                        <span className="text-[9px] text-muted-foreground">{formatTime(msg.createdAt)}</span>
                        {msg.editedAt && <span className="text-[9px] text-muted-foreground">(edited)</span>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Input */}
          <form onSubmit={handleSend} className="flex items-center gap-2 p-2.5 border-t border-border bg-card shrink-0">
            <Input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Type a message…"
              className="flex-1 h-8 text-sm bg-foreground/5 border-border focus-visible:ring-secondary/50"
              autoComplete="off"
            />
            <Button type="submit" size="icon" disabled={!input.trim() || sending} className="h-8 w-8 bg-secondary hover:bg-secondary/90 text-secondary-foreground shrink-0">
              {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
