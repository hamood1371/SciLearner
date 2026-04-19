import { useState } from "react";
import { useSocial } from "@/hooks/use-social";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Users, UserPlus, MessageCircle, Check, X, Copy, CheckCircle2,
  ChevronRight, Bell, Loader2, UsersRound, Clock, Tag, UserX,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useSocialConversations } from "./chat-panel";
import { censor, hasProfanity } from "@/lib/profanity";

function displayId(id: number): string {
  return String(id).padStart(8, "0");
}

export function FriendsBarToggle() {
  const { friendsOpen, setFriendsOpen, pendingIncoming, unreadConvIds } = useSocial();
  const totalBadge = pendingIncoming.length + unreadConvIds.size;
  return (
    <button
      onClick={() => setFriendsOpen(!friendsOpen)}
      className="relative flex items-center gap-2 px-3 py-2 rounded-xl bg-foreground/5 border border-border hover:bg-foreground/10 transition-all text-sm font-medium text-foreground"
    >
      <Users className="w-4 h-4 text-secondary" />
      <span className="hidden sm:inline">Friends</span>
      {totalBadge > 0 && (
        <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow animate-pulse">
          {totalBadge > 9 ? "9+" : totalBadge}
        </span>
      )}
    </button>
  );
}

export function FriendsBar() {
  const { user } = useAuth();
  const { toast } = useToast();
  const {
    friendsOpen, setFriendsOpen,
    acceptedFriends, pendingIncoming, friends,
    loadingFriends, openDMWithFriend, sendFriendReq,
    acceptReq, removeReq, conversations, unreadConvIds, openChat, setFriendNickname,
  } = useSocial();

  const [addId, setAddId] = useState("");
  const [addLoading, setAddLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [editingNickFor, setEditingNickFor] = useState<number | null>(null);
  const [nickInput, setNickInput] = useState("");
  const [nickSaving, setNickSaving] = useState(false);

  const myDisplayId = user ? displayId(user.id) : "--------";

  const copyId = () => {
    navigator.clipboard.writeText(myDisplayId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addId.trim()) return;
    setAddLoading(true);
    try {
      await sendFriendReq(addId.trim());
      setAddId("");
      toast({ title: "Friend request sent!" });
    } catch (err: any) {
      toast({ title: "Could not add friend", description: err.message, variant: "destructive" });
    }
    setAddLoading(false);
  };

  const handleMessageFriend = async (friendUserId: number) => {
    try { await openDMWithFriend(friendUserId); }
    catch (err: any) { toast({ title: "Could not open chat", description: err.message, variant: "destructive" }); }
  };

  const handleRemoveFriend = async (friendshipId: number, username: string) => {
    if (!confirm(`Remove ${username} from your friends?`)) return;
    try {
      await removeReq(friendshipId);
      toast({ title: "Friend removed" });
    } catch (err: any) {
      toast({ title: "Could not remove friend", description: err.message, variant: "destructive" });
    }
  };

  const startNickEdit = (friendshipId: number, currentNick: string | null) => {
    setEditingNickFor(friendshipId);
    setNickInput(currentNick ?? "");
  };

  const saveNick = async (friendshipId: number) => {
    const trimmed = nickInput.trim();
    if (trimmed && hasProfanity(trimmed)) {
      toast({ title: "Nickname contains inappropriate words", variant: "destructive" });
      return;
    }
    setNickSaving(true);
    try {
      await setFriendNickname(friendshipId, trimmed || null);
      setEditingNickFor(null);
      toast({ title: trimmed ? `Nickname set to "${trimmed}"` : "Nickname cleared" });
    } catch (err: any) {
      toast({ title: "Could not set nickname", description: err.message, variant: "destructive" });
    }
    setNickSaving(false);
  };

  const cancelNick = () => { setEditingNickFor(null); setNickInput(""); };

  // Resolve a conversation's display name (apply nickname for DMs)
  const convDisplayName = (conv: typeof conversations[0]) => {
    if (conv.type === "group") return conv.name;
    const friend = acceptedFriends.find(f => f.user?.id === conv.otherUserId);
    if (friend?.nickname) return censor(friend.nickname);
    return conv.name;
  };

  if (!friendsOpen) return null;

  const pendingSent = friends.filter(f => f.status === "pending" && f.isRequester);

  return (
    <>
      <aside className="fixed right-0 top-0 h-full w-80 z-40 flex flex-col border-l border-border bg-card/95 backdrop-blur-xl shadow-2xl animate-in slide-in-from-right duration-300">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-secondary" />
            <span className="font-bold text-foreground">Friends</span>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-foreground/5" onClick={() => setGroupDialogOpen(true)} title="Create group chat">
              <UsersRound className="w-4 h-4 text-muted-foreground" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-foreground/5" onClick={() => setFriendsOpen(false)}>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </Button>
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-4 space-y-5">
            {/* Your Display ID */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Your ID</p>
              <button
                onClick={copyId}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-foreground/5 border border-border hover:border-primary/40 hover:bg-primary/5 transition-all group"
              >
                <span className="font-mono font-bold text-lg text-foreground tracking-[0.15em]">{myDisplayId}</span>
                {copied
                  ? <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                  : <Copy className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0" />}
              </button>
              <p className="text-[10px] text-muted-foreground mt-1 text-center">Share this ID with friends</p>
            </div>

            {/* Add Friend */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Add Friend</p>
              <form onSubmit={handleAddFriend} className="flex gap-2">
                <Input
                  placeholder="Enter 8-digit ID"
                  value={addId}
                  onChange={e => setAddId(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  className="font-mono text-sm bg-foreground/5 border-border h-9"
                  maxLength={8}
                />
                <Button type="submit" size="sm" disabled={addLoading || addId.length < 6} className="bg-secondary hover:bg-secondary/90 text-secondary-foreground h-9 px-3 shrink-0">
                  {addLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                </Button>
              </form>
            </div>

            {/* Pending Incoming */}
            {pendingIncoming.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1">
                  <Bell className="w-3 h-3" /> Requests ({pendingIncoming.length})
                </p>
                <div className="space-y-2">
                  {pendingIncoming.map(f => (
                    <div key={f.friendshipId} className="flex items-center gap-2 p-2 rounded-xl bg-foreground/5 border border-border">
                      <Avatar className="w-8 h-8 shrink-0">
                        <AvatarImage src={f.user?.avatarUrl || undefined} />
                        <AvatarFallback className="bg-primary/20 text-primary text-xs">{f.user?.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-foreground truncate">{f.user?.username}</div>
                        <div className="text-[10px] text-muted-foreground font-mono">{f.user?.displayId}</div>
                      </div>
                      <button onClick={() => acceptReq(f.friendshipId)} className="w-7 h-7 rounded-lg bg-green-500/20 hover:bg-green-500/40 flex items-center justify-center transition-colors" title="Accept">
                        <Check className="w-3.5 h-3.5 text-green-500" />
                      </button>
                      <button onClick={() => removeReq(f.friendshipId)} className="w-7 h-7 rounded-lg bg-red-500/20 hover:bg-red-500/40 flex items-center justify-center transition-colors" title="Reject">
                        <X className="w-3.5 h-3.5 text-red-500" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Friends List */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                Friends {acceptedFriends.length > 0 && `(${acceptedFriends.length})`}
              </p>
              {loadingFriends && acceptedFriends.length === 0 ? (
                <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 text-muted-foreground animate-spin" /></div>
              ) : acceptedFriends.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">No friends yet. Add someone using their ID!</p>
              ) : (
                <div className="space-y-1">
                  {acceptedFriends.map(f => {
                    if (!f.user) return null;
                    const isEditingNick = editingNickFor === f.friendshipId;
                    const displayName = f.nickname ? censor(f.nickname) : f.user.username;
                    // Unread badge: check if this friend's DM conversation has unread messages
                    const friendDmConv = conversations.find(c => c.type === "direct" && c.otherUserId === f.user!.id);
                    const hasFriendUnread = friendDmConv ? unreadConvIds.has(friendDmConv.id) : false;

                    return (
                      <div key={f.friendshipId} className={`rounded-xl transition-colors group ${hasFriendUnread ? "bg-red-500/8 hover:bg-red-500/12" : "hover:bg-foreground/5"}`}>
                        <div className="flex items-center gap-2 px-2 py-2">
                          <div className="relative shrink-0">
                            <Avatar className="w-8 h-8">
                              <AvatarImage src={f.user.avatarUrl || undefined} />
                              <AvatarFallback className="bg-secondary/20 text-secondary text-xs">{f.user.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-card" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className={`text-sm truncate ${hasFriendUnread ? "font-bold text-foreground" : "font-medium text-foreground"}`}>{displayName}</div>
                            {f.nickname && <div className="text-[10px] text-muted-foreground truncate">{f.user.username}</div>}
                          </div>
                          {hasFriendUnread && (
                            <span
                              className="w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shrink-0 animate-pulse"
                              title="New message"
                            >!</span>
                          )}
                          <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              onClick={() => startNickEdit(f.friendshipId, f.nickname)}
                              className="w-7 h-7 rounded-lg bg-foreground/10 hover:bg-foreground/20 flex items-center justify-center transition-colors"
                              title="Set nickname"
                            >
                              <Tag className="w-3.5 h-3.5 text-muted-foreground" />
                            </button>
                            <button
                              onClick={() => handleMessageFriend(f.user!.id)}
                              className="w-7 h-7 rounded-lg bg-secondary/20 hover:bg-secondary/40 flex items-center justify-center transition-colors"
                              title="Message"
                            >
                              <MessageCircle className="w-3.5 h-3.5 text-secondary" />
                            </button>
                            <button
                              onClick={() => handleRemoveFriend(f.friendshipId, f.user!.username)}
                              className="w-7 h-7 rounded-lg bg-red-500/10 hover:bg-red-500/30 flex items-center justify-center transition-colors"
                              title="Remove friend"
                            >
                              <UserX className="w-3.5 h-3.5 text-red-400" />
                            </button>
                          </div>
                        </div>

                        {/* Nickname inline editor */}
                        {isEditingNick && (
                          <div className="px-2 pb-2 flex items-center gap-1.5">
                            <Tag className="w-3 h-3 text-muted-foreground shrink-0" />
                            <input
                              className="flex-1 text-xs px-2 py-1 rounded-lg bg-foreground/10 border border-primary/30 text-foreground outline-none min-w-0"
                              placeholder="Nickname (blank to clear)"
                              value={nickInput}
                              onChange={e => setNickInput(e.target.value.slice(0, 24))}
                              onKeyDown={e => { if (e.key === "Enter") saveNick(f.friendshipId); if (e.key === "Escape") cancelNick(); }}
                              autoFocus
                              maxLength={24}
                            />
                            <button onClick={() => saveNick(f.friendshipId)} disabled={nickSaving} className="w-6 h-6 rounded-md bg-green-500/20 hover:bg-green-500/40 flex items-center justify-center transition-colors shrink-0">
                              {nickSaving ? <Loader2 className="w-3 h-3 text-green-500 animate-spin" /> : <Check className="w-3 h-3 text-green-500" />}
                            </button>
                            <button onClick={cancelNick} className="w-6 h-6 rounded-md bg-red-500/20 hover:bg-red-500/40 flex items-center justify-center transition-colors shrink-0">
                              <X className="w-3 h-3 text-red-500" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sent Requests */}
            {pendingSent.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Sent Requests
                </p>
                <div className="space-y-1">
                  {pendingSent.map(f => (
                    <div key={f.friendshipId} className="flex items-center gap-2 px-2 py-2 rounded-xl text-muted-foreground">
                      <Avatar className="w-7 h-7 shrink-0 opacity-60">
                        <AvatarFallback className="text-[10px] bg-foreground/10">{f.user?.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <span className="text-xs truncate flex-1">{f.user?.username}</span>
                      <span className="text-[10px] text-yellow-500 font-semibold">Pending</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Conversations */}
            {conversations.length > 0 && (
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-2">Recent Chats</p>
                <div className="space-y-1">
                  {conversations.slice(0, 5).map(conv => {
                    const isUnread = unreadConvIds.has(conv.id);
                    return (
                      <button
                        key={conv.id}
                        onClick={() => openChat(conv.id)}
                        className={`w-full flex items-center gap-2 px-2 py-2 rounded-xl transition-colors text-left group ${
                          isUnread ? "bg-red-500/8 hover:bg-red-500/12 border border-red-500/20" : "hover:bg-foreground/5 border border-transparent"
                        }`}
                      >
                        <div className="relative shrink-0">
                          <div className="w-8 h-8 rounded-full overflow-hidden bg-primary/20 flex items-center justify-center">
                            {conv.avatarUrl
                              ? <img src={conv.avatarUrl} className="w-full h-full object-cover" />
                              : conv.type === "group"
                                ? <UsersRound className="w-4 h-4 text-primary" />
                                : <MessageCircle className="w-4 h-4 text-secondary" />}
                          </div>
                          {isUnread && (
                            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-red-500 border-2 border-card" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className={`text-sm truncate ${isUnread ? "font-bold text-foreground" : "font-medium text-foreground"}`}>
                            {convDisplayName(conv)}
                          </div>
                          {conv.lastMessage && (
                            <div className={`text-[10px] truncate ${isUnread ? "text-red-400 dark:text-red-400" : "text-muted-foreground"}`}>
                              {isUnread && conv.lastMessage.senderUsername
                                ? <><span className="font-semibold">{conv.lastMessage.senderUsername}:</span> {censor(conv.lastMessage.content)}</>
                                : censor(conv.lastMessage.content)
                              }
                            </div>
                          )}
                        </div>
                        {isUnread && (
                          <span className="w-2 h-2 rounded-full bg-red-500 shrink-0 animate-pulse" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </ScrollArea>
      </aside>

      <GroupChatDialog open={groupDialogOpen} onClose={() => setGroupDialogOpen(false)} />
    </>
  );
}

function GroupChatDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { acceptedFriends, createGroup } = useSocial();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);

  const toggle = (id: number) => setSelected(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const handleCreate = async () => {
    if (!name.trim() || selected.length === 0) return;
    setLoading(true);
    try {
      await createGroup(name.trim(), selected);
      onClose(); setName(""); setSelected([]);
      toast({ title: "Group created!" });
    } catch (err: any) {
      toast({ title: "Failed to create group", description: err.message, variant: "destructive" });
    }
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="bg-card border-border text-foreground sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UsersRound className="w-5 h-5 text-primary" /> New Group Chat
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-1">
          <Input placeholder="Group name" value={name} onChange={e => setName(e.target.value)} className="bg-foreground/5 border-border" maxLength={40} />
          <div>
            <p className="text-xs text-muted-foreground mb-2">Select friends</p>
            <div className="space-y-1 max-h-48 overflow-y-auto">
              {acceptedFriends.length === 0 && <p className="text-xs text-muted-foreground text-center py-3">No friends to add yet.</p>}
              {acceptedFriends.map(f => {
                if (!f.user) return null;
                const sel = selected.includes(f.user.id);
                const displayName = f.nickname ? censor(f.nickname) : f.user.username;
                return (
                  <button key={f.friendshipId} onClick={() => toggle(f.user!.id)}
                    className={`w-full flex items-center gap-2 px-2 py-2 rounded-lg transition-colors ${sel ? "bg-primary/20 border border-primary/30" : "hover:bg-foreground/5 border border-transparent"}`}
                  >
                    <Avatar className="w-7 h-7">
                      <AvatarFallback className="text-[10px] bg-secondary/20 text-secondary">{f.user.username.slice(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <span className="text-sm font-medium text-foreground flex-1 text-left">{displayName}</span>
                    {sel && <Check className="w-4 h-4 text-primary shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1 hover:bg-foreground/5" onClick={onClose}>Cancel</Button>
            <Button className="flex-1 bg-primary hover:bg-primary/90" disabled={!name.trim() || selected.length === 0 || loading} onClick={handleCreate}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
