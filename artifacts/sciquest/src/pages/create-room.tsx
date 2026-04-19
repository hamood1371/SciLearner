import { useState, useEffect, useCallback } from "react";
import { AppLayout } from "@/components/layout";
import { ProtectedRoute } from "@/components/protected-route";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation, useSearch } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Hash, Clock, Users, Loader2, Lock, Unlock, CheckCircle2, Heart, MessageSquare } from "lucide-react";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

type GameMode = "classic" | "last_standing" | "confidence" | "duel" | "saboteur";
type Difficulty = "easy" | "medium" | "hard" | "mixed";

interface ModeConfig {
  id: GameMode;
  emoji: string;
  name: string;
  tagline: string;
  description: string;
  color: string;
  border: string;
  bg: string;
  maxPlayers: number;
  minPlayers: number;
}

const MODES: ModeConfig[] = [
  {
    id: "classic", emoji: "🏆", name: "Classic", tagline: "Most points wins",
    description: "Answer correctly and fast. Correct answers earn 100 pts + a speed bonus. Highest score at the end wins. No penalty for wrong answers.",
    color: "text-primary", border: "border-primary/40", bg: "bg-primary/10",
    maxPlayers: 35, minPlayers: 2,
  },
  {
    id: "last_standing", emoji: "💀", name: "Last Man Standing", tagline: "Wrong answer = eliminated",
    description: "One wrong answer and you're out. Answer every question correctly to stay alive. The last surviving player wins — no matter their score.",
    color: "text-red-400", border: "border-red-400/40", bg: "bg-red-400/10",
    maxPlayers: 35, minPlayers: 2,
  },
  {
    id: "confidence", emoji: "🎲", name: "Confidence Bet", tagline: "Bet on yourself",
    description: "Bet Low (−50 loss), Medium (−100 loss), or High (−200 loss) before answering. Correct gets you multiplied points, wrong hits your wallet hard.",
    color: "text-amber-400", border: "border-amber-400/40", bg: "bg-amber-400/10",
    maxPlayers: 35, minPlayers: 2,
  },
  {
    id: "duel", emoji: "⚔️", name: "Answer Duel", tagline: "1v1 — HP bars to zero",
    description: "2 players, pure skill. Each question the slower correct answerer takes 50 HP damage. If both are wrong, no damage. Drain your opponent's HP to zero to win.",
    color: "text-cyan-400", border: "border-cyan-400/40", bg: "bg-cyan-400/10",
    maxPlayers: 2, minPlayers: 2,
  },
  {
    id: "saboteur", emoji: "🕵️", name: "The Saboteur", tagline: "Social deduction — catch the liar",
    description: "One player is secretly the Saboteur. Discuss hard questions live in the in-game chat, spot the deliberate misinformation, then vote out the traitor — before they eliminate your crew.",
    color: "text-violet-400", border: "border-violet-400/40", bg: "bg-violet-400/10",
    maxPlayers: 35, minPlayers: 3,
  },
];

interface CategoryItem {
  id: number;
  name: string;
  subject: string;
}

export default function CreateRoomPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <CreateRoomContent />
      </AppLayout>
    </ProtectedRoute>
  );
}

function CreateRoomContent() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const typeParam = params.get("type") as "public" | "private" | null;
  const isPrivate = typeParam === "private";

  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const [selectedMode, setSelectedMode] = useState<GameMode | null>(null);
  const [step, setStep] = useState<"mode" | "settings">("mode");

  const [roomName, setRoomName] = useState("");
  const [category, setCategory] = useState("mixed");
  const [difficulty, setDifficulty] = useState<Difficulty>("mixed");
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [totalQuestions, setTotalQuestions] = useState(10);
  const [secondsPerQuestion, setSecondsPerQuestion] = useState(28);
  const [startingHp, setStartingHp] = useState(500);
  const [discussionSeconds, setDiscussionSeconds] = useState(90);
  const [maxAvailable, setMaxAvailable] = useState(20);
  const [loadingCount, setLoadingCount] = useState(false);
  const [creating, setCreating] = useState(false);
  const [categories, setCategories] = useState<CategoryItem[]>([]);

  const isDuel = selectedMode === "duel";
  const isSaboteur = selectedMode === "saboteur";

  useEffect(() => {
    const token = localStorage.getItem("sciquest_token");
    fetch(`${BASE_URL}/api/quiz/categories`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(r => r.json())
      .then(data => setCategories(Array.isArray(data) ? data : []))
      .catch(() => {});
  }, []);

  const fetchCount = useCallback(() => {
    if (step !== "settings" || isSaboteur || isDuel) return;
    setLoadingCount(true);
    const urlParams = new URLSearchParams();
    if (category && category !== "mixed") urlParams.set("category", category);
    if (difficulty !== "mixed") urlParams.set("difficulty", difficulty);
    const token = localStorage.getItem("sciquest_token");
    fetch(`${BASE_URL}/api/quiz/count?${urlParams}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(r => r.json())
      .then(data => {
        const available = Math.min(data.count ?? 20, 20);
        setMaxAvailable(available);
        setTotalQuestions(prev => Math.min(prev, available));
        setLoadingCount(false);
      })
      .catch(() => { setMaxAvailable(20); setLoadingCount(false); });
  }, [category, difficulty, step, isSaboteur, isDuel]);

  useEffect(() => { fetchCount(); }, [fetchCount]);

  const groupedCategories: Record<string, CategoryItem[]> = {};
  for (const cat of categories) {
    if (!groupedCategories[cat.subject]) groupedCategories[cat.subject] = [];
    groupedCategories[cat.subject].push(cat);
  }

  const handleCreate = async () => {
    if (!selectedMode) return;
    if (!roomName.trim()) {
      toast({ title: "Enter a room name", variant: "destructive" });
      return;
    }
    setCreating(true);
    try {
      const token = localStorage.getItem("sciquest_token");
      const payload: Record<string, unknown> = {
        name: roomName.trim(),
        isPrivate,
        maxPlayers: isDuel ? 2 : maxPlayers,
        difficulty,
        totalQuestions: isDuel || isSaboteur ? 999 : totalQuestions,
        secondsPerQuestion,
        gameMode: selectedMode,
        startingHp: isDuel ? startingHp : 500,
        discussionSeconds: isSaboteur ? discussionSeconds : 90,
      };
      const cat = categories.find(c => c.name === category);
      if (!isSaboteur && category && category !== "mixed") {
        payload.category = category;
        payload.subject = cat?.subject ?? "mixed";
      } else {
        payload.subject = "mixed";
      }
      const res = await fetch(`${BASE_URL}/api/rooms`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error(e.error || "Failed to create room");
      }
      const room = await res.json();
      toast({ title: isPrivate ? "Private room created!" : "Public room created!", description: `Code: ${room.code}` });
      setLocation(`/multiplayer/room/${room.code}`);
    } catch (err: any) {
      toast({ title: "Failed to create room", description: err.message, variant: "destructive" });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-4">
        <button
          onClick={() => step === "settings" ? setStep("mode") : setLocation("/multiplayer")}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          {step === "settings" ? "Back to modes" : "Back to Lobby"}
        </button>
        <div className="flex items-center gap-2">
          {isPrivate ? <Lock className="w-5 h-5 text-violet-400" /> : <Unlock className="w-5 h-5 text-primary" />}
          <h1 className="text-2xl font-bold text-foreground">
            Create {isPrivate ? "Private" : "Public"} Room
          </h1>
        </div>
      </div>

      {step === "mode" && (
        <>
          <p className="text-muted-foreground">Choose a game mode to set up your room.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {MODES.map(mode => (
              <button
                key={mode.id}
                onClick={() => {
                  setSelectedMode(mode.id);
                  setMaxPlayers(mode.id === "duel" ? 2 : mode.id === "saboteur" ? 5 : 4);
                  setStep("settings");
                }}
                className={`text-left p-5 rounded-2xl border-2 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg group ${mode.border} ${mode.bg}`}
              >
                <div className="text-4xl mb-3">{mode.emoji}</div>
                <div className={`font-bold text-lg mb-1 ${mode.color}`}>{mode.name}</div>
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">{mode.tagline}</div>
                <p className="text-sm text-muted-foreground leading-relaxed">{mode.description}</p>
                {mode.id === "saboteur" && (
                  <div className="mt-3 inline-flex items-center gap-1 text-xs text-violet-400 bg-violet-400/10 border border-violet-400/20 rounded-full px-3 py-1">
                    <span>🔥</span> Social Deduction
                  </div>
                )}
              </button>
            ))}
          </div>
        </>
      )}

      {step === "settings" && selectedMode && (() => {
        const mode = MODES.find(m => m.id === selectedMode)!;
        return (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-1">
              <div className={`p-5 rounded-2xl border-2 ${mode.border} ${mode.bg} sticky top-4`}>
                <div className="text-5xl mb-3">{mode.emoji}</div>
                <div className={`font-bold text-xl mb-1 ${mode.color}`}>{mode.name}</div>
                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-3">{mode.tagline}</div>
                <p className="text-sm text-muted-foreground leading-relaxed">{mode.description}</p>
                {isSaboteur && (
                  <div className="mt-3 p-3 rounded-lg bg-violet-400/10 border border-violet-400/20 text-xs text-violet-300 space-y-1">
                    <p>• Questions are exclusive to this mode</p>
                    <p>• Min 3 players required</p>
                    <p>• Chat is actively censored</p>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-2 space-y-6">
              <div className="space-y-2">
                <Label htmlFor="room-name">Room Name</Label>
                <Input
                  id="room-name"
                  placeholder={isSaboteur ? "e.g. Who's the liar?" : "e.g. Physics Showdown"}
                  value={roomName}
                  onChange={e => setRoomName(e.target.value)}
                  className="bg-foreground/5 border-border text-foreground"
                  maxLength={40}
                />
              </div>

              {!isSaboteur && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Lesson / Category</Label>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger className="bg-foreground/5 border-border text-foreground">
                        <SelectValue placeholder="Pick a category..." />
                      </SelectTrigger>
                      <SelectContent className="bg-card border-border text-foreground">
                        <SelectItem value="mixed">All Categories</SelectItem>
                        {Object.entries(groupedCategories).map(([subj, cats]) => (
                          <div key={subj}>
                            <div className="px-2 py-1.5 text-xs font-bold text-muted-foreground uppercase tracking-wider border-t border-border mt-1 capitalize">{subj}</div>
                            {cats.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                          </div>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Difficulty</Label>
                    <Select value={difficulty} onValueChange={v => setDifficulty(v as Difficulty)}>
                      <SelectTrigger className="bg-foreground/5 border-border text-foreground"><SelectValue /></SelectTrigger>
                      <SelectContent className="bg-card border-border text-foreground">
                        <SelectItem value="easy">Easy</SelectItem>
                        <SelectItem value="medium">Medium</SelectItem>
                        <SelectItem value="hard">Hard</SelectItem>
                        <SelectItem value="mixed">Mixed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              {isSaboteur && (
                <div className="p-3 rounded-xl border border-violet-400/20 bg-violet-400/5 text-xs text-violet-300/80 flex items-start gap-2">
                  <span className="text-base mt-0.5">🕵️</span>
                  <div>Saboteur mode uses its own set of hard, specially crafted discussion questions covering physics, biology, and chemistry. Category and difficulty filters don't apply.</div>
                </div>
              )}

              {!isDuel && !isSaboteur && (
                <div className="space-y-3">
                  <Label className="flex items-center gap-2"><Hash className="w-4 h-4 text-muted-foreground" /> Questions</Label>
                  {loadingCount ? (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Loader2 className="w-3 h-3 animate-spin" /> Checking availability...
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-2xl font-bold text-primary">{totalQuestions}</span>
                        <span className="text-xs text-muted-foreground">{maxAvailable} available</span>
                      </div>
                      <Slider min={3} max={Math.max(3, maxAvailable)} step={1}
                        value={[totalQuestions]} onValueChange={([v]) => setTotalQuestions(v)}
                        disabled={maxAvailable < 3} />
                      <div className="flex justify-between text-xs text-muted-foreground"><span>3 min</span><span>{Math.max(3, maxAvailable)} max</span></div>
                      {maxAvailable < 3 && <p className="text-xs text-destructive">Not enough questions for this selection.</p>}
                    </div>
                  )}
                </div>
              )}

              {isDuel && (
                <div className="space-y-3 p-4 rounded-xl border border-cyan-400/30 bg-cyan-400/5">
                  <Label className="flex items-center gap-2 text-cyan-300"><Heart className="w-4 h-4" /> Starting HP per Player</Label>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-3xl font-bold text-cyan-300">{startingHp}</span>
                      <span className="text-xs text-muted-foreground">each question = 50 damage</span>
                    </div>
                    <Slider min={50} max={500} step={50} value={[startingHp]} onValueChange={([v]) => setStartingHp(v)} />
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>50 HP (1 question)</span><span>500 HP (10 questions)</span>
                    </div>
                  </div>
                </div>
              )}

              {isSaboteur && (
                <div className="space-y-3 p-4 rounded-xl border border-violet-400/30 bg-violet-400/5">
                  <Label className="flex items-center gap-2 text-violet-300"><MessageSquare className="w-4 h-4" /> Discussion Time per Round</Label>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-3xl font-bold text-violet-300">{discussionSeconds}s</span>
                      <span className="text-xs text-muted-foreground">for group discussion</span>
                    </div>
                    <Slider min={60} max={180} step={15} value={[discussionSeconds]} onValueChange={([v]) => setDiscussionSeconds(v)} />
                    <div className="flex justify-between text-xs text-muted-foreground"><span>60s (fast)</span><span>180s (relaxed)</span></div>
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <Label className="flex items-center gap-2"><Clock className="w-4 h-4 text-muted-foreground" /> {isSaboteur ? "Voting Time per Round" : "Seconds per Question"}</Label>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-2xl font-bold text-primary">{secondsPerQuestion}s</span>
                    <span className="text-xs text-muted-foreground">{isSaboteur ? "to cast your vote" : "per question"}</span>
                  </div>
                  <Slider min={10} max={60} step={5} value={[secondsPerQuestion]} onValueChange={([v]) => setSecondsPerQuestion(v)} />
                  <div className="flex justify-between text-xs text-muted-foreground"><span>10s (fast)</span><span>60s (relaxed)</span></div>
                </div>
              </div>

              {!isDuel && (
                <div className="space-y-2">
                  <Label className="flex items-center gap-2"><Users className="w-4 h-4 text-muted-foreground" /> Max Players</Label>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-2xl font-bold text-primary">{maxPlayers}</span>
                      <span className="text-xs text-muted-foreground">players</span>
                    </div>
                    <Slider min={isSaboteur ? 3 : 2} max={35} step={1} value={[maxPlayers]} onValueChange={([v]) => setMaxPlayers(v)} />
                    <div className="flex justify-between text-xs text-muted-foreground">
                      <span>{isSaboteur ? "3 (1 saboteur + 2 crew)" : "2"}</span><span>35</span>
                    </div>
                  </div>
                </div>
              )}

              {isDuel && (
                <div className="p-3 rounded-xl border border-cyan-400/20 bg-cyan-400/5 text-xs text-cyan-300/80 flex items-center gap-2">
                  <Users className="w-4 h-4 shrink-0" /> Answer Duel is strictly 1v1 — exactly 2 players.
                </div>
              )}

              <Button
                className="w-full py-6 text-base font-bold bg-primary hover:bg-primary/90"
                disabled={creating || (!isDuel && !isSaboteur && maxAvailable < 3)}
                onClick={handleCreate}
              >
                {creating
                  ? <><Loader2 className="w-5 h-5 mr-2 animate-spin" /> Creating Room...</>
                  : <><CheckCircle2 className="w-5 h-5 mr-2" /> Create Room</>}
              </Button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
