import { useState, useEffect } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { X, UserPlus, Check, Trophy, Gamepad2, Target } from "lucide-react";
import { sendFriendRequest } from "@/lib/social-api";

export interface PanelPlayer {
  userId: number;
  username: string;
  avatarUrl?: string | null;
  score?: number;
  isEliminated?: boolean;
}

interface PlayerProfilePanelProps {
  player: PanelPlayer | null;
  currentUserId: number | null;
  onClose: () => void;
}

function computeDisplayId(userId: number): string {
  return String(userId).padStart(8, "0");
}

export function PlayerProfilePanel({ player, currentUserId, onClose }: PlayerProfilePanelProps) {
  const [visible, setVisible] = useState(false);
  const [addState, setAddState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (player) {
      setVisible(true);
      setAddState("idle");
      setErrorMsg("");
    }
  }, [player]);

  const handleClose = () => {
    setVisible(false);
    setTimeout(onClose, 220);
  };

  const handleAddFriend = async () => {
    if (!player || addState !== "idle") return;
    setAddState("loading");
    try {
      await sendFriendRequest(computeDisplayId(player.userId));
      setAddState("done");
    } catch (err: any) {
      setAddState("error");
      setErrorMsg(err.message || "Failed to send request");
    }
  };

  if (!player) return null;

  const isSelf = player.userId === currentUserId;

  return (
    <>
      {/* Dim overlay — only on the right side so game stays somewhat visible */}
      <div
        className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
        onClick={handleClose}
      />

      {/* Panel */}
      <div
        className={`fixed right-0 top-0 h-full w-72 z-50 flex flex-col bg-card border-l border-border shadow-2xl ${
          visible ? "player-panel-enter" : "player-panel-exit"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Player Profile</span>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-foreground/10 transition-colors text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Avatar + name */}
          <div className="flex flex-col items-center gap-3 pt-2">
            <div className="relative">
              <Avatar className="w-20 h-20 border-4 border-primary/30 shadow-lg">
                <AvatarImage src={player.avatarUrl ?? undefined} alt={player.username} />
                <AvatarFallback className="text-xl font-bold bg-primary/10 text-primary">
                  {player.username.substring(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              {player.isEliminated && (
                <div className="absolute -bottom-1 -right-1 bg-red-500 rounded-full p-1">
                  <X className="w-3 h-3 text-white" />
                </div>
              )}
            </div>
            <div className="text-center">
              <p className="font-bold text-lg text-foreground">{player.username}</p>
              <p className="text-xs text-muted-foreground font-mono">#{computeDisplayId(player.userId)}</p>
            </div>
          </div>

          {/* Stats */}
          {player.score !== undefined && (
            <div className="rounded-xl bg-foreground/5 border border-border p-4 space-y-3">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">This Game</p>
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <Trophy className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Score</p>
                  <p className="text-lg font-bold text-foreground">{player.score.toLocaleString()}</p>
                </div>
              </div>
              {player.isEliminated && (
                <div className="text-xs text-red-400 font-medium bg-red-500/10 rounded-lg px-3 py-1.5 border border-red-500/20">
                  Eliminated
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl bg-foreground/5 border border-border p-4 space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Quick Info</p>
            <div className="flex items-center gap-2 text-sm text-foreground/70">
              <Gamepad2 className="w-3.5 h-3.5 text-muted-foreground" />
              Playing this room
            </div>
            <div className="flex items-center gap-2 text-sm text-foreground/70">
              <Target className="w-3.5 h-3.5 text-muted-foreground" />
              ID: {computeDisplayId(player.userId)}
            </div>
          </div>
        </div>

        {/* Footer action */}
        {!isSelf && (
          <div className="p-4 border-t border-border">
            {addState === "done" ? (
              <div className="flex items-center justify-center gap-2 text-sm text-green-500 font-medium py-2">
                <Check className="w-4 h-4" /> Friend request sent!
              </div>
            ) : addState === "error" ? (
              <div className="text-xs text-red-400 text-center">{errorMsg}</div>
            ) : (
              <Button
                className="w-full"
                onClick={handleAddFriend}
                disabled={addState === "loading"}
              >
                <UserPlus className="w-4 h-4 mr-2" />
                {addState === "loading" ? "Sending..." : "Add Friend"}
              </Button>
            )}
          </div>
        )}
        {isSelf && (
          <div className="p-4 border-t border-border">
            <p className="text-xs text-muted-foreground text-center">This is you</p>
          </div>
        )}
      </div>
    </>
  );
}
