import { useState, useEffect, useRef, useCallback } from "react";
import { AppLayout } from "@/components/layout";
import { ProtectedRoute } from "@/components/protected-route";
import { useParams, useLocation } from "wouter";
import { Link } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import {
  Loader2, Users, Copy, CheckCircle2, ArrowLeft, ShieldAlert,
  Crown, Clock, Trophy, Zap, XCircle, Medal, Star, LogOut, ChevronRight,
  Settings, RotateCcw, Heart, Skull, Swords, Shield, UserX
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { PlayerProfilePanel, type PanelPlayer } from "@/components/player-profile-panel";
import { playCorrect, playWrong, playTick, playFanfare, playEliminated, playDuelHit, playDuelWin, playWhoosh, playJoin, playLeave, playCountdown } from "@/lib/sounds";
import { useStaggerIn } from "@/hooks/use-stagger-in";
import {
  SaboteurRoleReveal, SaboteurDiscussionView, SaboteurVotingView,
  SaboteurResultView, SaboteurSidebar, SaboteurGameOverView,
  type SaboteurGameState, type SaboteurPlayer, type ChatMessage,
} from "./room-saboteur";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

function authHeaders() {
  const token = localStorage.getItem("sciquest_token");
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

async function apiGet(path: string) {
  const token = localStorage.getItem("sciquest_token");
  const res = await fetch(`${BASE_URL}/api${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

async function apiPost(path: string, body?: object) {
  const res = await fetch(`${BASE_URL}/api${path}`, {
    method: "POST",
    headers: authHeaders(),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

async function apiPatch(path: string, body?: object) {
  const res = await fetch(`${BASE_URL}/api${path}`, {
    method: "PATCH",
    headers: authHeaders(),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

async function apiDelete(path: string) {
  const res = await fetch(`${BASE_URL}/api${path}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

// ─── Types ────────────────────────────────────────────────────────────────────
type GameMode = "classic" | "last_standing" | "confidence" | "duel" | "saboteur";

interface Player {
  userId: number;
  username: string;
  avatarUrl: string | null;
  score: number;
  health?: number;
  isEliminated?: boolean;
}

interface DuelRoundResult {
  winnerId: number | null;
  loserId: number | null;
  fasterByMs: number;
  damage: number;
}

interface GameState {
  status: string;
  players: Player[];
  questionIndex: number;
  totalQuestions: number;
  currentQuestion: {
    id: number;
    questionText: string;
    options: string[];
    correctIndex: number;
    explanation: string | null;
    subject: string;
    category: string;
    difficulty: string;
  } | null;
  hasAnsweredCurrent: boolean;
  answeredCount: number;
  totalPlayers: number;
  startedAt: string | null;
  questionStartedAt: string | null;
  secondsPerQuestion: number;
  gameMode: GameMode;
  startingHp: number;
  finished: boolean;
  waitingForHost: boolean;
  isHost: boolean;
  duelRoundResult: DuelRoundResult | null;
  // Saboteur mode fields
  roundPhase?: "discussion" | "voting" | "result";
  roundPhaseStartedAt?: string;
  discussionSeconds?: number;
  votingSeconds?: number;
  iAmSaboteur?: boolean;
  saboteurUserId?: number | null;
  chatMessages?: ChatMessage[];
  myVote?: number | null;
  voteCount?: number;
  totalVoters?: number;
  allVoted?: boolean;
  voteResults?: Record<number, number> | null;
  saboteurCaught?: boolean | null;
  saboteurEliminationDone?: boolean;
  eliminationPending?: boolean;
}

interface RoomBasic {
  id: number;
  code: string;
  name: string;
  subject: string;
  category: string | null;
  difficulty: string;
  status: string;
  playerCount: number;
  maxPlayers: number;
  totalQuestions: number;
  secondsPerQuestion: number;
  gameMode: GameMode;
  startingHp: number;
  hostId: number;
  hostUsername: string;
  isPrivate: boolean;
  createdAt: string;
}

const MODE_META: Record<GameMode, { emoji: string; label: string; color: string }> = {
  classic: { emoji: "🏆", label: "Classic", color: "text-primary" },
  last_standing: { emoji: "💀", label: "Last Man Standing", color: "text-red-400" },
  confidence: { emoji: "🎲", label: "Confidence Bet", color: "text-amber-400" },
  duel: { emoji: "⚔️", label: "Answer Duel", color: "text-cyan-400" },
  saboteur: { emoji: "🕵️", label: "The Saboteur", color: "text-violet-400" },
};

export default function RoomPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <RoomContent />
      </AppLayout>
    </ProtectedRoute>
  );
}

function RoomContent() {
  const params = useParams();
  const roomCode = (params.code || "").toUpperCase();
  const { user } = useAuth();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const [room, setRoom] = useState<RoomBasic | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showEditSettings, setShowEditSettings] = useState(false);
  const [answeredResult, setAnsweredResult] = useState<{
    isCorrect: boolean; correctIndex: number; explanation: string | null; scoreGain: number;
    duelDamage?: DuelRoundResult | null;
  } | null>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [finishShown, setFinishShown] = useState(false);

  const [pendingAnswerIdx, setPendingAnswerIdx] = useState<number | null>(null);
  const [confidence, setConfidence] = useState<1 | 2 | 3 | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<PanelPlayer | null>(null);
  const [showRoleReveal, setShowRoleReveal] = useState(false);
  const [isVoting, setIsVoting] = useState(false);
  const [isAdvancingPhase, setIsAdvancingPhase] = useState(false);
  const [isEliminating, setIsEliminating] = useState(false);
  const [isNextRound, setIsNextRound] = useState(false);

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasJoined = useRef(false);
  const lastQIndex = useRef(-1);
  const prevEliminated = useRef<Set<number>>(new Set());
  const roleRevealShown = useRef(false);
  const lastRoundPhase = useRef<string | null>(null);
  const prevPlayerIds = useRef<Set<number>>(new Set());
  const prevStatusRef = useRef<string | null>(null);
  const countdownPlayed = useRef(false);

  const copyCode = () => {
    if (room?.code) {
      navigator.clipboard.writeText(room.code).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      });
    }
  };

  useEffect(() => {
    if (!roomCode) return;
    apiGet(`/rooms/${roomCode}`)
      .then((r) => { setRoom(r); setIsLoading(false); })
      .catch(() => { setIsError(true); setIsLoading(false); });

    if (!hasJoined.current) {
      hasJoined.current = true;
      playWhoosh();
      apiPost(`/rooms/${roomCode}/join`).catch(() => {});
    }
  }, [roomCode]);

  const fetchState = useCallback(async () => {
    if (!roomCode) return;
    try {
      const token = localStorage.getItem("sciquest_token");
      const res = await fetch(`${BASE_URL}/api/rooms/${roomCode}/state`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      if (res.status === 404) {
        toast({ title: "Room closed", description: "The host has disconnected or closed the room.", variant: "destructive" });
        setLocation("/multiplayer");
        return;
      }

      if (!res.ok) return;

      const state: GameState = await res.json();
      setGameState(state);

      // Sound: player joined / left / eliminated
      if (state.players) {
        const nowIds = new Set(state.players.map(p => p.userId));
        const prev = prevPlayerIds.current;

        if (prev.size > 0) {
          // New players joined
          nowIds.forEach(id => { if (!prev.has(id)) playJoin(); });
          // Players left (only fire during lobby so it doesn't clash with eliminations)
          if (state.status === "waiting") {
            prev.forEach(id => { if (!nowIds.has(id)) playLeave(); });
          }
        }
        prevPlayerIds.current = nowIds;

        const nowEliminated = new Set(state.players.filter(p => p.isEliminated).map(p => p.userId));
        nowEliminated.forEach(id => {
          if (!prevEliminated.current.has(id)) playEliminated();
        });
        prevEliminated.current = nowEliminated;
      }

      // Sound: countdown beep when game transitions from waiting → playing
      if (state.status === "waiting") {
        countdownPlayed.current = false;
      }
      if (prevStatusRef.current === "waiting" && state.status === "playing" && !countdownPlayed.current) {
        countdownPlayed.current = true;
        playCountdown();
      }
      prevStatusRef.current = state.status;

      if (state.status === "waiting") {
        const r = await apiGet(`/rooms/${roomCode}`);
        setRoom(r);
      }

      if (state.questionIndex !== lastQIndex.current) {
        lastQIndex.current = state.questionIndex;
        setAnsweredResult(null);
        setPendingAnswerIdx(null);
        setConfidence(null);
      }

      if (state.finished && !finishShown) {
        setFinishShown(true);
        playFanfare();
      }

      // Saboteur mode: trigger role reveal when game starts
      if (state.gameMode === "saboteur" && state.status === "playing" && !roleRevealShown.current) {
        roleRevealShown.current = true;
        setShowRoleReveal(true);
      }

      // Reset phase tracking for saboteur
      if (state.gameMode === "saboteur" && state.roundPhase !== lastRoundPhase.current) {
        lastRoundPhase.current = state.roundPhase ?? null;
        setIsAdvancingPhase(false);
        setIsVoting(false);
        setIsEliminating(false);
        setIsNextRound(false);
      }
    } catch {}
  }, [roomCode, finishShown, setLocation, toast]);

  useEffect(() => {
    if (!roomCode) return;
    fetchState();
    pollRef.current = setInterval(fetchState, 1500);
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, [fetchState]);

  const lastRoomTickRef = useRef(-1);
  useEffect(() => {
    if (!gameState || gameState.status !== "playing") return;
    if (gameState.gameMode === "saboteur") return; // saboteur mode uses phase timers instead
    if (timerRef.current) clearInterval(timerRef.current);
    lastRoomTickRef.current = -1;

    const tick = () => {
      const startRef = gameState.questionStartedAt || gameState.startedAt;
      if (!startRef) return;
      const elapsed = Date.now() - new Date(startRef).getTime();
      const remaining = Math.max(0, Math.ceil(gameState.secondsPerQuestion - elapsed / 1000));
      setTimeLeft(remaining);
      if (remaining <= 5 && remaining > 0 && remaining !== lastRoomTickRef.current) {
        lastRoomTickRef.current = remaining;
        playTick();
      }
    };
    tick();
    timerRef.current = setInterval(tick, 500);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [gameState?.questionStartedAt, gameState?.status, gameState?.secondsPerQuestion, gameState?.startedAt, gameState?.gameMode]);

  const handleStartMatch = async () => {
    setIsStarting(true);
    try {
      await apiPost(`/rooms/${roomCode}/start`);
      fetchState();
    } catch (err: any) {
      toast({ title: "Failed to start", description: err.message, variant: "destructive" });
    } finally {
      setIsStarting(false);
    }
  };

  const handleNextQuestion = async () => {
    setIsAdvancing(true);
    try {
      await apiPost(`/rooms/${roomCode}/next`);
      fetchState();
    } catch (err: any) {
      toast({ title: "Failed to advance", description: err.message, variant: "destructive" });
    } finally {
      setIsAdvancing(false);
    }
  };

  const handleLeave = async () => {
    setIsLeaving(true);
    playWhoosh();
    try { await apiDelete(`/rooms/${roomCode}/leave`); } catch {}
    setLocation("/multiplayer");
  };

  const handlePlayAgain = async () => {
    setIsResetting(true);
    try {
      await apiPost(`/rooms/${roomCode}/reset`);
      setFinishShown(false);
      roleRevealShown.current = false;
      lastRoundPhase.current = null;
      prevEliminated.current = new Set();
      fetchState();
    } catch (err: any) {
      toast({ title: "Failed to reset", description: err.message, variant: "destructive" });
    } finally {
      setIsResetting(false);
    }
  };

  // ─── Saboteur Handlers ────────────────────────────────────────────────────
  const handleSaboteurVote = async (targetId: number) => {
    if (isVoting) return;
    setIsVoting(true);
    try {
      await apiPost(`/rooms/${roomCode}/vote`, { targetId });
      fetchState();
    } catch (err: any) {
      toast({ title: "Vote failed", description: err.message, variant: "destructive" });
    } finally {
      setIsVoting(false);
    }
  };

  const handleAdvancePhase = async () => {
    if (isAdvancingPhase) return;
    setIsAdvancingPhase(true);
    try {
      await apiPost(`/rooms/${roomCode}/advance-phase`);
      fetchState();
    } catch (err: any) {
      toast({ title: "Failed to advance", description: err.message, variant: "destructive" });
      setIsAdvancingPhase(false);
    }
  };

  const handleSaboteurEliminate = async (targetId: number) => {
    if (isEliminating) return;
    setIsEliminating(true);
    try {
      const result = await apiPost(`/rooms/${roomCode}/saboteur-eliminate`, { targetId });
      fetchState();
      if (result.gameOver) {
        toast({ title: "🕵️ Saboteur Wins!", description: "The crew is too small to continue.", variant: "default" });
      }
    } catch (err: any) {
      toast({ title: "Elimination failed", description: err.message, variant: "destructive" });
      setIsEliminating(false);
    }
  };

  const handleSaboteurNextRound = async () => {
    if (isNextRound) return;
    setIsNextRound(true);
    try {
      await apiPost(`/rooms/${roomCode}/next-round`);
      fetchState();
    } catch (err: any) {
      toast({ title: "Failed to start next round", description: err.message, variant: "destructive" });
      setIsNextRound(false);
    }
  };

  const handleKick = async (targetUserId: number) => {
    try {
      await apiPost(`/rooms/${roomCode}/kick/${targetUserId}`);
    } catch (err: any) {
      toast({ title: "Failed to kick player", description: err.message, variant: "destructive" });
    }
  };

  const handleSaveSettings = async (settings: Record<string, unknown>) => {
    try {
      await apiPatch(`/rooms/${roomCode}`, settings);
      toast({ title: "Settings updated!" });
      const r = await apiGet(`/rooms/${roomCode}`);
      setRoom(r);
      fetchState();
    } catch (err: any) {
      toast({ title: "Failed to update settings", description: err.message, variant: "destructive" });
    }
  };

  const handleAnswer = async (idx: number, conf?: 1 | 2 | 3) => {
    if (!gameState?.currentQuestion) return;
    const gameMode = gameState.gameMode;

    if (gameMode === "confidence" && conf === undefined) {
      setPendingAnswerIdx(idx);
      return;
    }

    try {
      const body: Record<string, unknown> = {
        questionIndex: gameState.questionIndex,
        questionId: gameState.currentQuestion.id,
        selectedIndex: idx,
      };
      if (gameMode === "confidence" && conf !== undefined) body.confidence = conf;

      const result = await apiPost(`/rooms/${roomCode}/answer`, body);
      setAnsweredResult({
        isCorrect: result.isCorrect,
        correctIndex: result.correctIndex,
        explanation: result.explanation,
        scoreGain: result.scoreGain ?? 0,
        duelDamage: result.duelDamage ?? null,
      });
      setPendingAnswerIdx(null);
      setConfidence(null);

      if (result.isCorrect) {
        playCorrect();
        if (gameMode === "duel" && result.duelDamage?.winnerId === user?.id) playDuelWin();
      } else {
        playWrong();
        if (gameMode === "duel" && result.duelDamage?.loserId === user?.id) playDuelHit();
      }
      fetchState();
    } catch (err: any) {
      toast({ title: "Failed to submit", description: err.message, variant: "destructive" });
    }
  };

  if (isLoading && !room) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[400px] space-y-4">
        <Loader2 className="w-12 h-12 text-secondary animate-spin" />
        <p className="text-xl text-foreground font-medium animate-pulse">Connecting to Arena...</p>
      </div>
    );
  }

  if (isError || !room) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[400px] space-y-4 text-center">
        <ShieldAlert className="w-16 h-16 text-destructive" />
        <h2 className="text-2xl font-bold text-foreground">Arena Not Found</h2>
        <p className="text-muted-foreground max-w-md">The room code is invalid or the room has been closed.</p>
        <Link href="/multiplayer"><Button className="mt-4" variant="outline">Back to Lobby</Button></Link>
      </div>
    );
  }

  const gameMode: GameMode = (gameState?.gameMode ?? (room as any).gameMode ?? "classic") as GameMode;
  const modeMeta = MODE_META[gameMode] ?? MODE_META.classic;
  const isHost = user?.id === room.hostId || user?.username === room.hostUsername;
  const isWaiting = !gameState || gameState.status === "waiting";
  const isPlaying = gameState?.status === "playing";
  const isFinished = gameState?.finished || gameState?.status === "finished";
  const waitingForHost = gameState?.waitingForHost ?? false;
  const isSaboteurMode = gameMode === "saboteur";

  const mePlayer = gameState?.players.find(p => p.username === user?.username);
  const isEliminated = mePlayer?.isEliminated ?? false;
  const myHealth = mePlayer?.health ?? (gameState?.startingHp ?? room.startingHp ?? 500);
  const startingHp = gameState?.startingHp ?? room.startingHp ?? 500;

  // Build saboteur game state object for the saboteur view components
  const saboteurState: SaboteurGameState | null = (isSaboteurMode && gameState && isPlaying && gameState.roundPhase)
    ? {
        gameMode: "saboteur",
        roundPhase: gameState.roundPhase,
        roundPhaseStartedAt: gameState.roundPhaseStartedAt ?? new Date().toISOString(),
        discussionSeconds: gameState.discussionSeconds ?? 90,
        votingSeconds: gameState.votingSeconds ?? 30,
        players: gameState.players as SaboteurPlayer[],
        currentQuestion: gameState.currentQuestion,
        questionIndex: gameState.questionIndex,
        iAmSaboteur: gameState.iAmSaboteur ?? false,
        saboteurUserId: gameState.saboteurUserId ?? null,
        chatMessages: gameState.chatMessages ?? [],
        myVote: gameState.myVote ?? null,
        voteCount: gameState.voteCount ?? 0,
        totalVoters: gameState.totalVoters ?? 0,
        allVoted: gameState.allVoted ?? false,
        voteResults: gameState.voteResults ?? null,
        saboteurCaught: gameState.saboteurCaught ?? null,
        saboteurEliminationDone: gameState.saboteurEliminationDone ?? false,
        eliminationPending: gameState.eliminationPending ?? false,
        finished: gameState.finished,
        isHost,
        startingHp,
        status: gameState.status,
        hostId: room.hostId,
      }
    : null;

  return (
    <div className={`max-w-5xl mx-auto w-full space-y-6 animate-in fade-in duration-500 mode-${gameMode}`}>
      <PlayerProfilePanel
        player={selectedPlayer}
        currentUserId={user?.id ?? null}
        onClose={() => setSelectedPlayer(null)}
      />
      {/* Saboteur role reveal overlay */}
      {showRoleReveal && isSaboteurMode && gameState && (
        <SaboteurRoleReveal
          isSaboteur={gameState.iAmSaboteur ?? false}
          onDone={() => setShowRoleReveal(false)}
        />
      )}
      <div className="flex items-center justify-between">
        <button
          onClick={handleLeave}
          disabled={isLeaving}
          className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          {isLeaving ? "Leaving..." : "Leave Room"}
        </button>
        <div className="flex items-center gap-2">
          <span className="text-lg">{modeMeta.emoji}</span>
          <span className={`text-sm font-bold ${modeMeta.color}`}>{modeMeta.label}</span>
        </div>
        {isPlaying && (
          <Button variant="outline" size="sm" onClick={handleLeave} disabled={isLeaving}
            className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:border-destructive">
            <LogOut className="w-4 h-4 mr-2" /> Leave Game
          </Button>
        )}
      </div>

      {isEliminated && isPlaying && !isSaboteurMode && (
        <div className="p-4 rounded-2xl border-2 border-red-500/40 bg-red-500/10 text-center animate-in slide-in-from-top duration-500">
          <div className="text-4xl mb-2">💀</div>
          <p className="text-red-400 font-bold text-lg">You've been eliminated!</p>
          <p className="text-muted-foreground text-sm">Watch the remaining players battle it out...</p>
        </div>
      )}

      {room && isWaiting && isHost && (
        <EditSettingsDialog
          open={showEditSettings}
          onClose={() => setShowEditSettings(false)}
          room={room}
          secondsPerQuestion={gameState?.secondsPerQuestion ?? room.secondsPerQuestion ?? 28}
          onSave={handleSaveSettings}
        />
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Left sidebar */}
        <div className="w-full lg:w-72 shrink-0 space-y-4">
          <Card className="glass-panel border-secondary/30 relative overflow-hidden">
            <div className="absolute top-0 w-full h-1 bg-gradient-to-r from-secondary to-primary" />
            <CardContent className="p-5 space-y-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  {room.category ? (
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-foreground/10 text-foreground/80 uppercase tracking-wider">{room.category}</span>
                  ) : room.subject !== "mixed" ? (
                    <span className="text-xs font-bold px-2 py-0.5 rounded bg-foreground/10 text-foreground/80 uppercase tracking-wider">{room.subject}</span>
                  ) : null}
                  {room.difficulty && room.difficulty !== "mixed" && (
                    <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase tracking-wider ${
                      room.difficulty === "easy" ? "bg-green-500/20 text-green-400" :
                      room.difficulty === "medium" ? "bg-yellow-500/20 text-amber-600 dark:text-yellow-400" :
                      "bg-red-500/20 text-red-400"
                    }`}>{room.difficulty}</span>
                  )}
                </div>
                <h2 className="text-xl font-bold text-foreground mt-2 break-words">{room.name}</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Hosted by <span className="text-foreground font-medium">{room.hostUsername}</span></p>
              </div>

              {isWaiting && (
                <div onClick={copyCode}
                  className="bg-background/50 rounded-xl p-3 border border-border text-center cursor-pointer hover:border-secondary/50 transition-colors group">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 font-bold">Room Code</p>
                  <div className="text-2xl font-mono font-bold tracking-[0.2em] text-foreground group-hover:text-secondary transition-colors flex items-center justify-center gap-2">
                    {room.code}
                    {copied ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <Copy className="w-4 h-4 text-foreground/30 group-hover:text-secondary" />}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">Click to copy</p>
                </div>
              )}

              {isPlaying && gameState && !isSaboteurMode && (
                <div className="space-y-1 text-sm">
                  {gameMode !== "duel" && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Question</span>
                      <span className="text-foreground font-bold">{gameState.questionIndex + 1} / {gameState.totalQuestions}</span>
                    </div>
                  )}
                  {gameMode === "duel" && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Round</span>
                      <span className="text-foreground font-bold">#{gameState.questionIndex + 1}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted-foreground">
                    <span>Answered</span>
                    <span className="text-foreground font-bold">{gameState.answeredCount}/{gameState.totalPlayers}</span>
                  </div>
                  {gameMode === "duel" && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Your HP</span>
                      <span className={`font-bold font-mono ${myHealth <= Math.round(startingHp * 0.3) ? "text-red-400" : "text-cyan-400"}`}>{myHealth} HP</span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted-foreground">
                    <span>Time</span>
                    <span className={`font-mono font-bold ${timeLeft <= 5 ? "text-destructive animate-pulse" : "text-foreground"}`}>{timeLeft}s</span>
                  </div>
                  <Progress value={(timeLeft / (gameState.secondsPerQuestion)) * 100}
                    className={`h-1.5 mt-1 ${timeLeft <= 5 ? "[&>div]:bg-destructive" : "[&>div]:bg-secondary"}`} />
                </div>
              )}

              {isHost && isWaiting && (
                <Button className="w-full h-11 text-sm font-bold bg-secondary hover:bg-secondary/90 text-secondary-foreground shadow-[0_0_20px_hsl(var(--secondary)/0.3)]"
                  onClick={handleStartMatch} disabled={isStarting}>
                  {isStarting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Zap className="w-4 h-4 mr-2" />}
                  Start Match
                </Button>
              )}

              {!isHost && isWaiting && (
                <div className="p-3 bg-foreground/5 rounded-xl text-center text-sm text-muted-foreground border border-border">
                  <Clock className="w-4 h-4 mx-auto mb-1 animate-pulse" />
                  Waiting for host...
                </div>
              )}

              {isHost && isPlaying && waitingForHost && (
                <Button className="w-full h-11 text-sm font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_hsl(var(--primary)/0.3)] animate-in fade-in duration-300"
                  onClick={handleNextQuestion} disabled={isAdvancing}>
                  {isAdvancing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ChevronRight className="w-4 h-4 mr-2" />}
                  {gameMode === "duel" ? "Next Round" : "Next Question"}
                </Button>
              )}

              {!isHost && isPlaying && waitingForHost && (
                <div className="p-3 bg-primary/10 rounded-xl text-center text-sm text-primary border border-primary/20 animate-in fade-in duration-300">
                  <Clock className="w-4 h-4 mx-auto mb-1 animate-pulse" />
                  Waiting for host...
                </div>
              )}
            </CardContent>
          </Card>

          {/* Saboteur Sidebar */}
          {isSaboteurMode && saboteurState && (
            <SaboteurSidebar state={saboteurState} myUserId={user?.id ?? null} hostId={room.hostId} />
          )}

          {/* Scoreboard / HP Board */}
          {(isPlaying || isFinished) && gameState && gameState.players.length > 0 && !isSaboteurMode && (
            <Card className="glass-panel border-border">
              <CardHeader className="py-3 px-4">
                <CardTitle className="text-sm text-foreground flex items-center gap-2">
                  {gameMode === "duel"
                    ? <><Swords className="w-4 h-4 text-cyan-400" /> Battle</>
                    : <><Trophy className="w-4 h-4 text-amber-400" /> Scoreboard</>}
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-4 space-y-3">
                {gameMode === "duel"
                  ? gameState.players.map((p) => {
                      const hp = p.health ?? startingHp;
                      const pct = Math.max(0, (hp / startingHp) * 100);
                      const isMe = p.username === user?.username;
                      const eliminated = p.isEliminated;
                      return (
                        <div key={p.userId} className={`space-y-1.5 p-3 rounded-xl border ${eliminated ? "border-red-500/30 bg-red-500/5 opacity-60" : isMe ? "border-cyan-400/30 bg-cyan-400/5" : "border-border bg-foreground/5"}`}>
                          <div className="flex items-center gap-2">
                            <button onClick={() => setSelectedPlayer({ userId: p.userId, username: p.username, avatarUrl: p.avatarUrl, score: p.score, isEliminated: p.isEliminated })} className="flex items-center gap-2 flex-1 min-w-0 text-left hover:opacity-80 transition-opacity">
                            <Avatar className="w-7 h-7 shrink-0">
                              <AvatarImage src={p.avatarUrl ?? undefined} alt={p.username} />
                              <AvatarFallback className="text-xs bg-background font-bold">{p.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <span className={`text-sm font-semibold flex-1 truncate ${eliminated ? "line-through text-muted-foreground" : "text-foreground"}`}>{p.username}</span>
                            </button>
                            {isMe && <span className="text-[10px] text-cyan-400 font-bold">YOU</span>}
                            {eliminated && <Skull className="w-4 h-4 text-red-400 shrink-0" />}
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="relative flex-1 h-5 rounded-full overflow-hidden bg-foreground/10 border border-foreground/10">
                              <div
                                className={`h-full rounded-full transition-all duration-700 ${
                                  pct > 60 ? "bg-gradient-to-r from-cyan-500 to-cyan-400" :
                                  pct > 30 ? "bg-gradient-to-r from-amber-500 to-amber-400" :
                                  "bg-gradient-to-r from-red-600 to-red-400 animate-pulse"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                              <span className="absolute inset-0 flex items-center justify-center text-[11px] font-bold text-white drop-shadow">
                                {eliminated ? "KO" : `${hp} / ${startingHp}`}
                              </span>
                            </div>
                            <Heart className={`w-4 h-4 shrink-0 ${eliminated ? "text-muted-foreground" : pct > 30 ? "text-red-400" : "text-red-500 animate-pulse"}`} />
                          </div>
                          <div className="text-xs text-muted-foreground text-right">{p.score} pts</div>
                        </div>
                      );
                    })
                  : gameState.players.map((p, i) => (
                      <button key={p.userId} onClick={() => setSelectedPlayer({ userId: p.userId, username: p.username, avatarUrl: p.avatarUrl, score: p.score, isEliminated: p.isEliminated })}
                        className={`w-full flex items-center gap-2 p-2 rounded-lg text-left hover:opacity-80 transition-opacity ${p.isEliminated ? "opacity-40 bg-foreground/5" : p.username === user?.username ? "bg-primary/10 border border-primary/20" : "bg-foreground/5"}`}>
                        <span className={`text-sm font-bold w-6 text-center ${p.isEliminated ? "text-muted-foreground" : i === 0 ? "text-amber-400" : i === 1 ? "text-slate-400" : i === 2 ? "text-amber-600" : "text-muted-foreground"}`}>
                          {p.isEliminated ? "💀" : i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}.`}
                        </span>
                        <Avatar className="w-7 h-7">
                          <AvatarImage src={p.avatarUrl ?? undefined} alt={p.username} />
                          <AvatarFallback className="text-xs bg-background font-bold">{p.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <span className={`text-foreground text-xs font-medium flex-1 truncate ${p.isEliminated ? "line-through" : ""}`}>{p.username}</span>
                        <span className="text-primary font-bold text-sm">{p.score}</span>
                      </button>
                    ))
                }
              </CardContent>
            </Card>
          )}
        </div>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          {isWaiting && (
            <WaitingView room={room} players={gameState?.players ?? []} user={user} isHost={isHost}
              gameMode={gameMode} secondsPerQuestion={gameState?.secondsPerQuestion ?? room.secondsPerQuestion ?? 28}
              startingHp={startingHp} onEditSettings={() => setShowEditSettings(true)} />
          )}

          {/* Saboteur mode playing views */}
          {isPlaying && isSaboteurMode && saboteurState && saboteurState.roundPhase === "discussion" && (
            <SaboteurDiscussionView
              state={saboteurState} myUserId={user?.id ?? null} roomCode={roomCode}
              onAdvance={handleAdvancePhase} isAdvancing={isAdvancingPhase}
            />
          )}

          {isPlaying && isSaboteurMode && saboteurState && saboteurState.roundPhase === "voting" && (
            <SaboteurVotingView
              state={saboteurState} myUserId={user?.id ?? null} roomCode={roomCode}
              onVote={handleSaboteurVote} onAdvance={handleAdvancePhase} isAdvancing={isAdvancingPhase}
            />
          )}

          {isPlaying && isSaboteurMode && saboteurState && saboteurState.roundPhase === "result" && (
            <SaboteurResultView
              state={saboteurState} myUserId={user?.id ?? null} roomCode={roomCode}
              onEliminate={handleSaboteurEliminate} onNextRound={handleSaboteurNextRound}
              onPlayAgain={handlePlayAgain} isHost={isHost}
            />
          )}

          {isPlaying && isSaboteurMode && !saboteurState && (
            <div className="flex items-center justify-center min-h-[400px]">
              <Loader2 className="w-10 h-10 text-violet-400 animate-spin" />
            </div>
          )}

          {/* Classic/Duel/LastStanding/Confidence playing views */}
          {isPlaying && !isSaboteurMode && gameState && gameState.currentQuestion && !isEliminated && (
            <QuizView
              question={gameState.currentQuestion}
              questionIndex={gameState.questionIndex}
              totalQuestions={gameState.totalQuestions}
              hasAnswered={gameState.hasAnsweredCurrent}
              answeredCount={gameState.answeredCount}
              totalPlayers={gameState.totalPlayers}
              answeredResult={answeredResult}
              waitingForHost={waitingForHost}
              isHost={isHost}
              gameMode={gameMode}
              pendingAnswerIdx={pendingAnswerIdx}
              setPendingAnswerIdx={setPendingAnswerIdx}
              confidence={confidence}
              setConfidence={setConfidence}
              myUserId={user?.id ?? null}
              duelRoundResult={gameState.duelRoundResult}
              onAnswer={handleAnswer}
            />
          )}

          {isPlaying && !isSaboteurMode && gameState && isEliminated && (
            <Card className="glass-panel border-red-500/20 min-h-[300px] flex items-center justify-center">
              <CardContent className="text-center py-12 space-y-4">
                <div className="text-8xl animate-bounce">💀</div>
                <h3 className="text-2xl font-bold text-red-400">Eliminated!</h3>
                <p className="text-muted-foreground">Watch the survivors fight it out!</p>
              </CardContent>
            </Card>
          )}

          {isPlaying && !isSaboteurMode && gameState && !gameState.currentQuestion && !isEliminated && (
            <div className="flex items-center justify-center min-h-[400px]">
              <Loader2 className="w-10 h-10 text-primary animate-spin" />
            </div>
          )}

          {isFinished && gameState && !isSaboteurMode && (
            <FinishedView players={gameState.players} username={user?.username ?? ""} roomCode={roomCode}
              isHost={isHost} gameMode={gameMode} startingHp={startingHp}
              onPlayAgain={handlePlayAgain} isResetting={isResetting}
              onPlayerClick={setSelectedPlayer} />
          )}

          {/* Saboteur game over */}
          {isFinished && gameState && isSaboteurMode && (
            <SaboteurGameOverView
              players={gameState.players as SaboteurPlayer[]}
              saboteurCaught={gameState.saboteurCaught ?? null}
              saboteurUserId={gameState.saboteurUserId ?? null}
              username={user?.username ?? ""}
              isHost={isHost}
              onPlayAgain={handlePlayAgain}
              isResetting={isResetting}
            />
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Waiting View ─────────────────────────────────────────────────────────────
function WaitingView({ room, players, user, isHost, gameMode, secondsPerQuestion, startingHp, onEditSettings }: {
  room: RoomBasic; players: Player[]; user: any; isHost: boolean; gameMode: GameMode;
  secondsPerQuestion: number; startingHp: number; onEditSettings: () => void;
}) {
  const modeMeta = MODE_META[gameMode] ?? MODE_META.classic;
  const playerListRef = useStaggerIn(":scope > div", [players.length], { delay: 60, duration: 320, yOffset: 12 });

  const scoringLines: Record<GameMode, string[]> = {
    classic: [
      "✅ Correct: 100 pts + speed bonus (up to +" + secondsPerQuestion + " pts)",
      "❌ Wrong: 0 pts, no penalty",
      "🏆 Highest score at the end wins",
    ],
    last_standing: [
      "💀 Wrong answer → you're eliminated instantly",
      "✅ Correct: 100 pts + speed bonus",
      "🏆 Last surviving player wins",
    ],
    confidence: [
      "🎲 Before answering, bet Low / Medium / High",
      "✅ Correct × 1/2/3 multiplier · ❌ Wrong: −50 / −100 / −200",
      "💡 Base correct score: 100 pts + speed bonus",
    ],
    duel: [
      `⚔️ 1v1 — both start with ${startingHp} HP`,
      "✅ Both correct: slower player takes 50 damage",
      "✅ One correct, one wrong: wrong player takes 50 damage",
      "❌ Both wrong: no damage",
      "🏆 Reduce your opponent to 0 HP to win",
    ],
    saboteur: [
      "🕵️ One player is secretly the Saboteur",
      "💬 Discuss the hard science question as a crew",
      "🗳️ Vote to eject who you think the saboteur is",
      "🏆 Crew wins: correctly identify & eject the saboteur",
      "🕵️ Saboteur wins: survive & eliminate the crew",
    ],
  };

  return (
    <div className="space-y-4">
      <Card className={`glass-panel border-2 ${
        gameMode === "last_standing" ? "border-red-400/30 bg-red-400/5" :
        gameMode === "confidence" ? "border-amber-400/30 bg-amber-400/5" :
        gameMode === "duel" ? "border-cyan-400/30 bg-cyan-400/5" :
        gameMode === "saboteur" ? "border-violet-400/30 bg-violet-400/5" :
        "border-secondary/20 bg-secondary/5"
      }`}>
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <span className="text-2xl shrink-0">{modeMeta.emoji}</span>
            <div className="flex-1">
              <p className={`text-sm font-bold mb-2 ${modeMeta.color}`}>{modeMeta.label} — How it Works</p>
              <div className="space-y-1 text-xs text-muted-foreground">
                {scoringLines[gameMode].map((line, i) => <p key={i}>{line}</p>)}
              </div>
              <p className="text-xs text-muted-foreground mt-2 border-t border-border pt-2">
                <span className="text-foreground font-bold">{secondsPerQuestion}s</span> per question
                {gameMode !== "duel" && <> · <span className="text-foreground font-bold">{room.totalQuestions} questions</span></>}
                {gameMode === "duel" && <> · <span className="text-foreground font-bold">Unlimited rounds</span></>}
                {room.difficulty !== "mixed" && <> · <span className="text-foreground font-bold capitalize">{room.difficulty}</span></>}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="glass-panel border-border min-h-[300px]">
        <CardHeader>
          <CardTitle className="text-xl text-foreground flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Users className="w-5 h-5 text-secondary" />
              Players ({room.playerCount}/{room.maxPlayers})
            </span>
            {isHost && (
              <Button variant="outline" size="sm" onClick={onEditSettings} className="text-xs gap-1.5 border-border hover:border-secondary/50">
                <Settings className="w-3.5 h-3.5" /> Edit Settings
              </Button>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div ref={playerListRef} className="space-y-3">
            {players.length > 0
              ? players.map((p, i) => (
                  <div key={p.userId} className="flex items-center justify-between p-3 rounded-xl bg-foreground/5 border border-border">
                    <button onClick={() => setSelectedPlayer({ userId: p.userId, username: p.username, avatarUrl: p.avatarUrl, score: p.score })} className="flex items-center gap-3 flex-1 min-w-0 text-left hover:opacity-80 transition-opacity">
                      <Avatar className={`w-10 h-10 border-2 ${p.userId === room.hostId ? "border-yellow-400/50" : "border-border"}`}>
                        <AvatarImage src={p.avatarUrl ?? undefined} alt={p.username} />
                        <AvatarFallback className="bg-background text-foreground font-bold">{p.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="font-medium text-foreground flex items-center gap-2 flex-wrap">
                        {p.username}
                        {p.userId === room.hostId && <span className="text-[10px] uppercase tracking-wider bg-yellow-400/10 text-amber-600 dark:text-yellow-400 px-2 py-0.5 rounded border border-yellow-400/20 flex items-center gap-1"><Crown className="w-3 h-3" /> Host</span>}
                        {p.username === user?.username && <span className="text-[10px] uppercase tracking-wider bg-primary/10 text-primary px-2 py-0.5 rounded border border-primary/20">You</span>}
                      </div>
                    </button>
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500" />
                      </span>
                      <span className="text-xs text-muted-foreground">Ready</span>
                      {isHost && p.userId !== room.hostId && (
                        <button
                          onClick={() => handleKick(p.userId)}
                          title="Kick player"
                          className="ml-1 p-1 rounded-lg text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-colors"
                        >
                          <UserX className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              : Array.from({ length: Math.max(room.playerCount, 1) }).map((_, i) => {
                  const name = i === 0 ? room.hostUsername : `Player ${i + 1}`;
                  return (
                    <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-foreground/5 border border-border">
                      <Avatar className="w-10 h-10 border-2 border-border">
                        <AvatarFallback className="bg-background text-foreground font-bold">{name.substring(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="font-medium text-foreground flex items-center gap-2">
                        {name}
                        {i === 0 && <span className="text-[10px] uppercase tracking-wider bg-yellow-400/10 text-amber-600 dark:text-yellow-400 px-2 py-0.5 rounded border border-yellow-400/20 flex items-center gap-1"><Crown className="w-3 h-3" /> Host</span>}
                      </div>
                    </div>
                  );
                })}
            {Array.from({ length: Math.max(0, room.maxPlayers - Math.max(room.playerCount, 1)) }).map((_, i) => (
              <div key={`empty-${i}`} className="flex items-center gap-3 p-3 rounded-xl border border-dashed border-border opacity-40">
                <div className="w-10 h-10 rounded-full border-2 border-dashed border-border flex items-center justify-center bg-foreground/5">
                  <Users className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="text-muted-foreground text-sm italic">Waiting for player...</div>
              </div>
            ))}
          </div>
          {user?.username === room.hostUsername && (
            <div className="mt-6 p-4 rounded-xl bg-secondary/10 border border-secondary/20 text-sm text-secondary">
              Share code <span className="font-mono font-bold">{room.code}</span> with friends!
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Quiz View ────────────────────────────────────────────────────────────────
function QuizView({
  question, questionIndex, totalQuestions, hasAnswered, answeredCount, totalPlayers,
  answeredResult, waitingForHost, isHost, gameMode, pendingAnswerIdx, setPendingAnswerIdx,
  confidence, setConfidence, myUserId, duelRoundResult, onAnswer,
}: {
  question: NonNullable<GameState["currentQuestion"]>;
  questionIndex: number; totalQuestions: number;
  hasAnswered: boolean; answeredCount: number; totalPlayers: number;
  answeredResult: { isCorrect: boolean; correctIndex: number; explanation: string | null; scoreGain: number; duelDamage?: DuelRoundResult | null } | null;
  waitingForHost: boolean; isHost: boolean; gameMode: GameMode;
  pendingAnswerIdx: number | null;
  setPendingAnswerIdx: (idx: number | null) => void;
  confidence: 1 | 2 | 3 | null;
  setConfidence: (c: 1 | 2 | 3 | null) => void;
  myUserId: number | null;
  duelRoundResult: DuelRoundResult | null;
  onAnswer: (idx: number, conf?: 1 | 2 | 3) => void;
}) {
  const progress = gameMode !== "duel" ? (questionIndex / totalQuestions) * 100 : null;
  const showResult = !!(answeredResult || hasAnswered);

  const questionRef = useStaggerIn("[data-stagger]", [questionIndex], { delay: 60 });

  const confidenceLevels: { value: 1 | 2 | 3; label: string; penalty: string; color: string; border: string }[] = [
    { value: 1, label: "Low ×1", penalty: "−50 if wrong", color: "text-green-400", border: "border-green-400/40 bg-green-400/10 hover:bg-green-400/20" },
    { value: 2, label: "Medium ×2", penalty: "−100 if wrong", color: "text-amber-400", border: "border-amber-400/40 bg-amber-400/10 hover:bg-amber-400/20" },
    { value: 3, label: "High ×3", penalty: "−200 if wrong", color: "text-red-400", border: "border-red-400/40 bg-red-400/10 hover:bg-red-400/20" },
  ];

  const isDuel = gameMode === "duel";
  const amWinner = answeredResult?.duelDamage?.winnerId === myUserId;
  const amLoser = answeredResult?.duelDamage?.loserId === myUserId;

  return (
    <div ref={questionRef} className="space-y-4">
      <div className="flex items-center justify-between bg-card/40 backdrop-blur-sm border border-border p-3 rounded-xl">
        <span className="text-muted-foreground text-sm font-medium">
          {isDuel ? `Round ${questionIndex + 1}` : `Question ${questionIndex + 1} of ${totalQuestions}`}
        </span>
        <div className="flex items-center gap-2">
          {question.category && <span className="text-xs px-2 py-0.5 rounded bg-foreground/10 text-foreground/70 font-medium">{question.category}</span>}
          <span className={`text-xs px-2 py-0.5 rounded font-bold uppercase ${
            question.difficulty === "easy" ? "bg-green-500/20 text-green-400" :
            question.difficulty === "medium" ? "bg-yellow-500/20 text-amber-600 dark:text-yellow-400" :
            "bg-red-500/20 text-red-400"
          }`}>{question.difficulty}</span>
        </div>
      </div>

      {progress !== null && <Progress value={progress} className="h-1.5 bg-foreground/5" />}

      {/* Duel round result banner */}
      {isDuel && answeredResult && answeredResult.duelDamage && (
        <div className={`p-4 rounded-xl border-2 text-center animate-in slide-in-from-top duration-300 ${
          amWinner ? "border-green-500/50 bg-green-500/10" :
          amLoser ? "border-red-500/50 bg-red-500/10" :
          "border-border bg-foreground/5"
        }`}>
          {answeredResult.duelDamage.winnerId === null ? (
            <div>
              <div className="text-2xl mb-1">🤝</div>
              <p className="font-bold text-foreground">Both missed — no damage this round</p>
            </div>
          ) : amWinner ? (
            <div>
              <div className="text-2xl mb-1">⚔️</div>
              <p className="font-bold text-green-400">You won this round!</p>
              {answeredResult.duelDamage.fasterByMs > 0 && (
                <p className="text-xs text-muted-foreground mt-1">You were <span className="text-green-300 font-semibold">{(answeredResult.duelDamage.fasterByMs / 1000).toFixed(2)}s faster</span> · Dealt 50 damage</p>
              )}
              {answeredResult.duelDamage.fasterByMs === 0 && <p className="text-xs text-muted-foreground mt-1">Opponent answered wrong · Dealt 50 damage</p>}
            </div>
          ) : amLoser ? (
            <div>
              <div className="text-2xl mb-1">💥</div>
              <p className="font-bold text-red-400">You lost this round — 50 damage taken!</p>
              {answeredResult.duelDamage.fasterByMs > 0 && (
                <p className="text-xs text-muted-foreground mt-1">Opponent was <span className="text-red-300 font-semibold">{(answeredResult.duelDamage.fasterByMs / 1000).toFixed(2)}s faster</span></p>
              )}
              {answeredResult.duelDamage.fasterByMs === 0 && <p className="text-xs text-muted-foreground mt-1">Opponent answered correctly, you didn't</p>}
            </div>
          ) : (
            <div>
              <div className="text-2xl mb-1">⚔️</div>
              <p className="font-bold text-foreground">Round result — 50 damage dealt</p>
            </div>
          )}
        </div>
      )}

      <Card className="glass-panel border-border min-h-[380px] flex flex-col">
        <CardHeader className="pb-4" data-stagger>
          <CardTitle className="text-xl md:text-2xl leading-tight text-foreground font-medium">
            {question.questionText}
          </CardTitle>
        </CardHeader>

        {pendingAnswerIdx !== null && gameMode === "confidence" ? (
          <CardContent className="flex-1 space-y-3">
            <p className="text-sm text-center text-muted-foreground font-medium">
              You chose <span className="text-foreground font-bold">{String.fromCharCode(65 + pendingAnswerIdx)}</span>. Now choose your confidence:
            </p>
            {confidenceLevels.map(cl => (
              <button key={cl.value}
                onClick={() => { setConfidence(cl.value); onAnswer(pendingAnswerIdx, cl.value); }}
                className={`w-full p-4 rounded-xl border-2 text-left transition-all duration-200 hover:-translate-y-0.5 ${cl.border}`}>
                <div className={`font-bold text-base ${cl.color}`}>{cl.label}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{cl.penalty}</div>
              </button>
            ))}
            <button onClick={() => { setPendingAnswerIdx(null); setConfidence(null); }}
              className="w-full text-xs text-muted-foreground hover:text-foreground underline text-center mt-2">
              Change answer
            </button>
          </CardContent>
        ) : (
          <CardContent className="flex-1 grid grid-cols-1 gap-3">
            {question.options.map((option, idx) => {
              const isCorrect = idx === (answeredResult?.correctIndex ?? question.correctIndex);
              let btnClass = "relative w-full h-auto py-3 px-5 text-left justify-start whitespace-normal text-base transition-all duration-300 border bg-foreground/5 text-foreground/90 hover:bg-foreground/10 hover:border-primary/50 hover:-translate-y-0.5";
              let icon = null;

              if (showResult) {
                if (isCorrect) {
                  btnClass = "relative w-full h-auto py-3 px-5 text-left justify-start whitespace-normal text-base border-green-500 bg-green-500/20 text-foreground shadow-[0_0_15px_rgba(34,197,94,0.2)] animate-in fade-in duration-300";
                  icon = <CheckCircle2 className="w-5 h-5 text-green-500 absolute right-4 top-1/2 -translate-y-1/2" />;
                } else {
                  btnClass = "relative w-full h-auto py-3 px-5 text-left justify-start whitespace-normal text-base border-border bg-foreground/5 text-foreground/40 opacity-50";
                }
              }

              return (
                <Button key={idx} data-stagger variant="outline" className={btnClass}
                  disabled={!!showResult || hasAnswered || waitingForHost}
                  onClick={() => onAnswer(idx)}>
                  <div className="flex items-start pr-8">
                    <span className="font-mono text-primary/70 mr-3 font-bold shrink-0">{String.fromCharCode(65 + idx)}.</span>
                    <span>{option}</span>
                  </div>
                  {icon}
                </Button>
              );
            })}
          </CardContent>
        )}

        {answeredResult && !isDuel && (
          <CardFooter className={`border-t p-5 animate-in fade-in slide-in-from-top-4 duration-300 ${answeredResult.isCorrect ? "bg-green-500/10 border-green-500/20" : "bg-destructive/10 border-destructive/20"}`}>
            <div className="flex items-start gap-3 w-full">
              {answeredResult.isCorrect
                ? <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
                : <XCircle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />}
              <div className="flex-1">
                <p className={`font-bold mb-1 ${answeredResult.isCorrect ? "text-green-400" : "text-destructive"}`}>
                  {answeredResult.isCorrect
                    ? `Correct! +${answeredResult.scoreGain} pts`
                    : answeredResult.scoreGain < 0
                    ? `Incorrect — ${answeredResult.scoreGain} pts`
                    : gameMode === "last_standing" ? "Incorrect — Eliminated! 💀" : "Incorrect — 0 pts"
                  }
                </p>
                {answeredResult.explanation && <p className="text-sm text-muted-foreground">{answeredResult.explanation}</p>}
              </div>
            </div>
          </CardFooter>
        )}

        {isDuel && answeredResult && (
          <CardFooter className={`border-t p-4 ${answeredResult.isCorrect ? "bg-green-500/10 border-green-500/20" : "bg-foreground/5 border-border"}`}>
            <div className="flex items-center gap-2 w-full">
              {answeredResult.isCorrect ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <XCircle className="w-4 h-4 text-muted-foreground" />}
              <p className={`text-sm font-medium ${answeredResult.isCorrect ? "text-green-400" : "text-muted-foreground"}`}>
                {answeredResult.isCorrect ? `Correct! +${answeredResult.scoreGain} pts` : "Incorrect"}
              </p>
              {answeredResult.explanation && <p className="text-xs text-muted-foreground ml-2 truncate">— {answeredResult.explanation}</p>}
            </div>
          </CardFooter>
        )}

        {hasAnswered && !answeredResult && !waitingForHost && (
          <CardFooter className="border-t border-border p-4">
            <p className="text-sm text-muted-foreground text-center w-full">
              <Clock className="w-4 h-4 inline mr-1" />
              {isDuel ? "Waiting for opponent..." : `Waiting for others... (${answeredCount}/${totalPlayers})`}
            </p>
          </CardFooter>
        )}

        {waitingForHost && !isHost && (
          <CardFooter className="border-t border-primary/20 bg-primary/5 p-4 animate-in fade-in duration-300">
            <p className="text-sm text-primary text-center w-full font-medium">
              <Clock className="w-4 h-4 inline mr-1 animate-pulse" />
              Waiting for host to advance...
            </p>
          </CardFooter>
        )}

        {waitingForHost && isHost && (
          <CardFooter className="border-t border-secondary/20 bg-secondary/5 p-4 animate-in fade-in duration-300">
            <p className="text-sm text-secondary text-center w-full font-medium">
              <Crown className="w-4 h-4 inline mr-1" />
              {isDuel ? "Use \"Next Round\" in the sidebar" : "Use \"Next Question\" in the sidebar"}
            </p>
          </CardFooter>
        )}
      </Card>
    </div>
  );
}

// ─── Finished View ────────────────────────────────────────────────────────────
function FinishedView({ players, username, roomCode, isHost, gameMode, startingHp, onPlayAgain, isResetting, onPlayerClick }: {
  players: Player[]; username: string; roomCode: string;
  isHost: boolean; gameMode: GameMode; startingHp: number; onPlayAgain: () => void; isResetting: boolean;
  onPlayerClick?: (p: PanelPlayer) => void;
}) {
  const modeMeta = MODE_META[gameMode] ?? MODE_META.classic;
  const myPlayer = players.find(p => p.username === username);
  const myRank = players.findIndex(p => p.username === username) + 1;

  const alivePlayers = players.filter(p => !p.isEliminated);
  const winner = alivePlayers[0] ?? players[0];

  const headlineText = gameMode === "duel"
    ? `${winner?.username ?? "Someone"} wins the duel!`
    : gameMode === "last_standing"
    ? `${winner?.username ?? "Someone"} survived!`
    : "Game Over!";

  return (
    <Card className="glass-panel border-primary/30 overflow-hidden animate-in zoom-in-95 duration-500">
      <div className="bg-gradient-to-br from-primary/20 to-secondary/20 p-8 text-center border-b border-border">
        <div className="text-5xl mb-4">{modeMeta.emoji}</div>
        <h2 className="text-3xl font-bold text-foreground mb-2">{headlineText}</h2>
        {myPlayer && (
          <div className="mt-4 inline-flex items-center gap-2 bg-foreground/10 rounded-full px-5 py-2">
            <Star className="w-4 h-4 text-amber-400" />
            <span className="text-foreground font-medium">
              You finished #{myRank} · <span className="text-primary font-bold">{myPlayer.score}</span> pts
              {gameMode === "duel" && myPlayer.health !== undefined && <> · <Heart className="w-3 h-3 inline text-red-400" /> {myPlayer.health} HP</>}
            </span>
          </div>
        )}
      </div>

      <CardContent className="p-6">
        <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4">Final Standings</h3>
        <div className="space-y-3">
          {players.map((p, i) => (
            <button key={p.userId} onClick={() => onPlayerClick?.({ userId: p.userId, username: p.username, avatarUrl: p.avatarUrl, score: p.score, isEliminated: p.isEliminated })}
              className={`w-full flex items-center gap-3 p-3 rounded-xl text-left hover:opacity-80 transition-opacity ${
              p.username === username ? "bg-primary/10 border border-primary/20" :
              i === 0 && !p.isEliminated ? "bg-yellow-400/10 border border-yellow-400/20" :
              "bg-foreground/5 border border-border"
            } ${p.isEliminated ? "opacity-50" : ""}`}>
              <div className="w-8 text-center">
                {p.isEliminated ? <Skull className="w-5 h-5 text-muted-foreground mx-auto" />
                : i === 0 ? <span className="text-xl">🥇</span>
                : i === 1 ? <span className="text-xl">🥈</span>
                : i === 2 ? <span className="text-xl">🥉</span>
                : <Medal className="w-5 h-5 text-muted-foreground mx-auto" />}
              </div>
              <Avatar className="w-9 h-9">
                <AvatarImage src={p.avatarUrl ?? undefined} alt={p.username} />
                <AvatarFallback className="bg-background font-bold text-sm">{p.username.substring(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-foreground truncate">{p.username}</span>
                  {p.username === username && <span className="text-xs text-primary font-bold shrink-0">You</span>}
                </div>
                {gameMode === "duel" && (
                  <div className="flex items-center gap-1 mt-0.5">
                    <div className="w-24 h-1.5 rounded-full bg-foreground/10 overflow-hidden">
                      <div className={`h-full rounded-full ${p.isEliminated ? "bg-red-500/50" : "bg-cyan-400"}`}
                        style={{ width: `${((p.health ?? 0) / startingHp) * 100}%` }} />
                    </div>
                    <span className="text-[10px] text-muted-foreground">{p.health ?? 0} HP</span>
                  </div>
                )}
              </div>
              <span className="font-bold text-primary shrink-0">{p.score} pts</span>
            </button>
          ))}
        </div>

        <div className="mt-6 flex gap-3 flex-wrap">
          {isHost && (
            <Button className="flex-1 min-w-[140px] bg-secondary hover:bg-secondary/90 text-secondary-foreground"
              onClick={onPlayAgain} disabled={isResetting}>
              {isResetting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <RotateCcw className="w-4 h-4 mr-2" />}
              Play Again
            </Button>
          )}
          <Link href="/multiplayer" className="flex-1 min-w-[120px]">
            <Button className="w-full" variant="outline"><ArrowLeft className="w-4 h-4 mr-2" /> Back to Lobby</Button>
          </Link>
          <Link href="/quiz" className="flex-1 min-w-[100px]">
            <Button className="w-full bg-primary hover:bg-primary/90">Play Solo</Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Edit Settings Dialog ─────────────────────────────────────────────────────
function EditSettingsDialog({ open, onClose, room, secondsPerQuestion: initSPQ, onSave }: {
  open: boolean; onClose: () => void; room: RoomBasic;
  secondsPerQuestion: number;
  onSave: (settings: Record<string, unknown>) => void;
}) {
  const [name, setName] = useState(room.name);
  const [difficulty, setDifficulty] = useState(room.difficulty);
  const [spq, setSpq] = useState(initSPQ);
  const [maxPlayers, setMaxPlayers] = useState(room.maxPlayers);
  const [totalQuestions, setTotalQuestions] = useState(room.totalQuestions ?? 10);
  const [isPrivate, setIsPrivate] = useState(room.isPrivate);
  const [startingHp, setStartingHp] = useState(room.startingHp ?? 500);
  const [saving, setSaving] = useState(false);

  const isDuel = room.gameMode === "duel";

  const handleSave = async () => {
    setSaving(true);
    const payload: Record<string, unknown> = { name, difficulty, secondsPerQuestion: spq, isPrivate };
    if (!isDuel) { payload.maxPlayers = maxPlayers; payload.totalQuestions = totalQuestions; }
    if (isDuel) payload.startingHp = startingHp;
    await onSave(payload);
    setSaving(false);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-card border-border text-foreground sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-secondary" /> Room Settings
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5 pt-2 max-h-[75vh] overflow-y-auto pr-1">
          <div className="space-y-2">
            <Label>Room Name</Label>
            <Input value={name} onChange={e => setName(e.target.value)} maxLength={40}
              className="bg-foreground/5 border-border text-foreground" />
          </div>

          <div className="space-y-2">
            <Label>Difficulty</Label>
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger className="bg-foreground/5 border-border text-foreground"><SelectValue /></SelectTrigger>
              <SelectContent className="bg-card border-border text-foreground">
                <SelectItem value="easy">Easy</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="hard">Hard</SelectItem>
                <SelectItem value="mixed">Mixed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <Label className="flex items-center gap-2"><Clock className="w-4 h-4 text-muted-foreground" /> Seconds per Question</Label>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-bold text-primary">{spq}s</span>
            </div>
            <Slider min={10} max={60} step={5} value={[spq]} onValueChange={([v]) => setSpq(v)} />
          </div>

          {!isDuel && (
            <>
              <div className="space-y-3">
                <Label className="flex items-center gap-2"><Users className="w-4 h-4 text-muted-foreground" /> Max Players</Label>
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-bold text-primary">{maxPlayers}</span>
                </div>
                <Slider min={2} max={35} step={1} value={[maxPlayers]} onValueChange={([v]) => setMaxPlayers(v)} />
              </div>
              <div className="space-y-3">
                <Label># Questions</Label>
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-bold text-primary">{totalQuestions}</span>
                </div>
                <Slider min={3} max={20} step={1} value={[totalQuestions]} onValueChange={([v]) => setTotalQuestions(v)} />
              </div>
            </>
          )}

          {isDuel && (
            <div className="space-y-3">
              <Label className="flex items-center gap-2"><Heart className="w-4 h-4 text-cyan-400" /> Starting HP</Label>
              <div className="flex items-center justify-between">
                <span className="text-2xl font-bold text-cyan-400">{startingHp}</span>
                <span className="text-xs text-muted-foreground">each question = 50 dmg</span>
              </div>
              <Slider min={50} max={500} step={50} value={[startingHp]} onValueChange={([v]) => setStartingHp(v)} />
            </div>
          )}

          <div className="flex items-center gap-3">
            <Label className="flex-1">Private Room</Label>
            <button
              onClick={() => setIsPrivate(p => !p)}
              className={`w-12 h-6 rounded-full border-2 transition-all ${isPrivate ? "bg-primary border-primary" : "bg-foreground/10 border-border"}`}
            >
              <div className={`w-4 h-4 rounded-full bg-white transition-all mx-1 ${isPrivate ? "translate-x-5" : "translate-x-0"}`} />
            </button>
          </div>

          <div className="flex gap-3 pt-1">
            <Button variant="ghost" className="flex-1 hover:bg-foreground/10" onClick={onClose}>Cancel</Button>
            <Button className="flex-1 bg-secondary hover:bg-secondary/90 text-secondary-foreground" onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} Save
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
