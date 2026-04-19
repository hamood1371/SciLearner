import { useState } from "react";
import { AppLayout } from "@/components/layout";
import { ProtectedRoute } from "@/components/protected-route";
import { useGetRooms } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Gamepad2, Lock, Unlock, Plus, ArrowRight, Users, Globe, KeyRound } from "lucide-react";
import { useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { useStaggerIn } from "@/hooks/use-stagger-in";
import { playWhoosh } from "@/lib/sounds";

const GAME_MODE_META: Record<string, { emoji: string; label: string }> = {
  classic: { emoji: "🏆", label: "Classic" },
  last_standing: { emoji: "💀", label: "Last Man Standing" },
  confidence: { emoji: "🎲", label: "Confidence Bet" },
  bomb: { emoji: "💣", label: "Bomb" },
  fake_trap: { emoji: "🎭", label: "Fake Trap" },
  duel: { emoji: "⚔️", label: "Duel" },
};

export default function MultiplayerPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <MultiplayerHub />
      </AppLayout>
    </ProtectedRoute>
  );
}

function MultiplayerHub() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [joinModal, setJoinModal] = useState(false);
  const [joinMode, setJoinMode] = useState<"public" | "private" | null>(null);
  const [privateCode, setPrivateCode] = useState("");

  const { data: publicRooms, isLoading: roomsLoading } = useGetRooms({
    query: { refetchInterval: 5000 }
  });

  const openRooms = publicRooms?.filter(r => r.status === "waiting" && r.playerCount < r.maxPlayers) ?? [];
  const actionCardsRef = useStaggerIn("[data-stagger]", [], { delay: 70, duration: 380 });
  const roomListRef = useStaggerIn("[data-stagger]", [openRooms.length], { delay: 50, duration: 320 });

  const handleJoinPublic = () => {
    if (openRooms.length === 0) {
      toast({ title: "No public rooms available", description: "Try creating one!", variant: "destructive" });
      return;
    }
    const randomRoom = openRooms[Math.floor(Math.random() * openRooms.length)];
    setJoinModal(false);
    playWhoosh();
    setLocation(`/multiplayer/room/${randomRoom.code}`);
  };

  const handleJoinPrivate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!privateCode.trim()) return;
    setJoinModal(false);
    setPrivateCode("");
    playWhoosh();
    setLocation(`/multiplayer/room/${privateCode.trim().toUpperCase()}`);
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <header className="text-center">
        <div className="w-16 h-16 rounded-2xl bg-secondary/20 flex items-center justify-center mx-auto mb-5 shadow-[0_0_30px_hsl(var(--secondary)/0.3)]">
          <Gamepad2 className="w-9 h-9 text-secondary" />
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-foreground mb-3">Multiplayer Arena</h1>
        <p className="text-muted-foreground text-lg">Challenge other players in real-time battles. Choose a mode, set your rules, fight!</p>
      </header>

      <div ref={actionCardsRef} className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div data-stagger><ActionCard
          icon={<Lock className="w-8 h-8 text-violet-400" />}
          iconBg="bg-violet-400/10 border-violet-400/30"
          title="Private Room"
          description="Create a secret room and share the code with friends only."
          buttonLabel="Create Private Room"
          buttonClass="bg-violet-600 hover:bg-violet-500 text-foreground"
          onClick={() => { playWhoosh(); setLocation("/multiplayer/create?type=private"); }}
        /></div>
        <div data-stagger><ActionCard
          icon={<Globe className="w-8 h-8 text-secondary" />}
          iconBg="bg-secondary/10 border-secondary/30"
          title="Join a Room"
          description="Jump into an existing room — pick from public ones or enter a private code."
          buttonLabel="Join a Room"
          buttonClass="bg-secondary hover:bg-secondary/90 text-secondary-foreground"
          onClick={() => { setJoinModal(true); setJoinMode(null); setPrivateCode(""); }}
        /></div>
        <div data-stagger><ActionCard
          icon={<Unlock className="w-8 h-8 text-primary" />}
          iconBg="bg-primary/10 border-primary/30"
          title="Public Room"
          description="Host an open room where anyone can join and you start when ready."
          buttonLabel="Create Public Room"
          buttonClass="bg-primary hover:bg-primary/90 text-primary-foreground"
          onClick={() => { playWhoosh(); setLocation("/multiplayer/create?type=public"); }}
        /></div>
      </div>

      {openRooms.length > 0 && (
        <div>
          <h2 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
            <Users className="w-5 h-5 text-secondary" />
            Open Public Rooms
            <span className="ml-1 text-sm font-normal text-muted-foreground">({openRooms.length} available)</span>
          </h2>
          <div ref={roomListRef} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {openRooms.slice(0, 6).map(room => {
              const modeMeta = GAME_MODE_META[(room as any).gameMode ?? "classic"] ?? GAME_MODE_META.classic;
              return (
                <button
                  key={room.id}
                  data-stagger
                  onClick={() => { playWhoosh(); setLocation(`/multiplayer/room/${room.code}`); }}
                  className="w-full text-left glass-panel border border-border hover:border-secondary/40 rounded-xl p-4 transition-all duration-200 hover:-translate-y-0.5 group"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-lg">{modeMeta.emoji}</span>
                      <span className="text-xs uppercase tracking-wider text-muted-foreground font-bold border border-border bg-foreground/5 px-2 py-0.5 rounded">{modeMeta.label}</span>
                    </div>
                    <span className="text-xs text-muted-foreground">{room.playerCount}/{room.maxPlayers} players</span>
                  </div>
                  <div className="font-semibold text-foreground group-hover:text-secondary transition-colors mb-1">{room.name}</div>
                  <div className="text-xs text-muted-foreground">Hosted by {room.hostUsername} · {room.difficulty}</div>
                  <div className="mt-3 flex items-center gap-1 text-secondary text-sm font-medium">
                    Join <ArrowRight className="w-4 h-4" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <Dialog open={joinModal} onOpenChange={(o) => !o && setJoinModal(false)}>
        <DialogContent className="bg-card border-border text-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-secondary" /> Join a Room
            </DialogTitle>
          </DialogHeader>

          {joinMode === null && (
            <div className="space-y-4 pt-2">
              <p className="text-muted-foreground text-sm">How would you like to join?</p>
              <button
                onClick={handleJoinPublic}
                disabled={roomsLoading || openRooms.length === 0}
                className="w-full flex items-center gap-4 p-4 rounded-xl border border-border bg-foreground/5 hover:border-secondary/50 hover:bg-secondary/10 transition-all text-left disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <div className="w-10 h-10 rounded-xl bg-secondary/20 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5 text-secondary" />
                </div>
                <div>
                  <div className="font-semibold text-foreground">Join Public Room</div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {roomsLoading ? "Checking..." : openRooms.length > 0 ? `${openRooms.length} room${openRooms.length !== 1 ? "s" : ""} available` : "No open rooms right now"}
                  </div>
                </div>
                <ArrowRight className="w-5 h-5 text-muted-foreground ml-auto" />
              </button>

              <button
                onClick={() => setJoinMode("private")}
                className="w-full flex items-center gap-4 p-4 rounded-xl border border-border bg-foreground/5 hover:border-violet-400/50 hover:bg-violet-400/10 transition-all text-left"
              >
                <div className="w-10 h-10 rounded-xl bg-violet-400/20 flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5 text-violet-400" />
                </div>
                <div>
                  <div className="font-semibold text-foreground">Join Private Room</div>
                  <div className="text-xs text-muted-foreground mt-0.5">Enter your room code</div>
                </div>
                <ArrowRight className="w-5 h-5 text-muted-foreground ml-auto" />
              </button>
            </div>
          )}

          {joinMode === "private" && (
            <form onSubmit={handleJoinPrivate} className="space-y-5 pt-2">
              <div className="space-y-2">
                <Label htmlFor="private-code">Room Code</Label>
                <Input
                  id="private-code"
                  placeholder="e.g. A1B2C3"
                  value={privateCode}
                  onChange={e => setPrivateCode(e.target.value.toUpperCase())}
                  className="bg-foreground/5 border-border text-foreground font-mono text-lg tracking-widest text-center uppercase"
                  maxLength={6}
                  autoFocus
                />
              </div>
              <div className="flex gap-3">
                <Button type="button" variant="ghost" className="flex-1 hover:bg-foreground/10" onClick={() => setJoinMode(null)}>Back</Button>
                <Button type="submit" className="flex-1 bg-violet-600 hover:bg-violet-500 text-foreground" disabled={privateCode.trim().length < 4}>
                  Join Room
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ActionCard({
  icon, iconBg, title, description, buttonLabel, buttonClass, onClick
}: {
  icon: React.ReactNode;
  iconBg: string;
  title: string;
  description: string;
  buttonLabel: string;
  buttonClass: string;
  onClick: () => void;
}) {
  return (
    <Card className="glass-panel border-border hover:border-border flex flex-col transition-all duration-200 hover:-translate-y-1 group">
      <CardHeader className="pb-4">
        <div className={`w-14 h-14 rounded-2xl border flex items-center justify-center mb-4 ${iconBg}`}>
          {icon}
        </div>
        <CardTitle className="text-xl text-foreground">{title}</CardTitle>
        <CardDescription className="text-muted-foreground">{description}</CardDescription>
      </CardHeader>
      <CardContent className="mt-auto pt-0">
        <Button className={`w-full font-semibold ${buttonClass}`} onClick={onClick}>
          <Plus className="w-4 h-4 mr-2" />
          {buttonLabel}
        </Button>
      </CardContent>
    </Card>
  );
}
