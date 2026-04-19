import { useState, useEffect, useRef, useCallback } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Crown, Send, Clock, Users, CheckCircle2, Skull, MessageSquare, Vote, AlertTriangle, ChevronRight, Loader2, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { playReveal, playTick, playFanfare, playEliminated, playWhoosh, playWrong } from "@/lib/sounds";

// ─── Types ────────────────────────────────────────────────────────────────────
export interface SaboteurPlayer {
  userId: number;
  username: string;
  avatarUrl: string | null;
  score: number;
  isEliminated: boolean;
  isSaboteur: boolean;
}

export interface ChatMessage {
  id: number;
  userId: number;
  username: string;
  message: string;
  isSpectator: boolean;
  createdAt: string;
}

export interface SaboteurGameState {
  gameMode: "saboteur";
  roundPhase: "discussion" | "voting" | "result";
  roundPhaseStartedAt: string;
  discussionSeconds: number;
  votingSeconds: number;
  players: SaboteurPlayer[];
  currentQuestion: {
    id: number; questionText: string; options: string[];
    correctIndex: number; explanation: string | null;
    subject: string; category: string; difficulty: string;
  } | null;
  questionIndex: number;
  iAmSaboteur: boolean;
  saboteurUserId: number | null;
  chatMessages: ChatMessage[];
  myVote: number | null;
  voteCount: number;
  totalVoters: number;
  allVoted: boolean;
  voteResults: Record<number, number> | null;
  saboteurCaught: boolean | null;
  saboteurEliminationDone: boolean;
  eliminationPending: boolean;
  finished: boolean;
  isHost: boolean;
  startingHp: number;
  status: string;
  hostId?: number;
}

// ─── Role Reveal Overlay ──────────────────────────────────────────────────────
export function SaboteurRoleReveal({ isSaboteur, onDone }: { isSaboteur: boolean; onDone: () => void }) {
  const [step, setStep] = useState(0);
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; });

  useEffect(() => {
    const timers = [
      setTimeout(() => setStep(1), 400),
      setTimeout(() => { setStep(2); playReveal(); }, 1200),
      setTimeout(() => setStep(3), 2000),
      setTimeout(() => { setStep(4); setTimeout(() => onDoneRef.current(), 800); }, 3200),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const isSaboteurAnim = step >= 2;
  const textVisible = step >= 2;
  const descVisible = step >= 3;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-sm"
      style={{ animation: step >= 4 ? "fadeOut 0.8s forwards" : undefined }}>
      <style>{`
        @keyframes fadeOut { to { opacity: 0; } }
        @keyframes glowPulse { 0%,100% { text-shadow: 0 0 20px currentColor; } 50% { text-shadow: 0 0 60px currentColor, 0 0 120px currentColor; } }
        @keyframes cardFlip { 0% { transform: rotateY(-90deg) scale(0.7); opacity:0; } 100% { transform: rotateY(0) scale(1); opacity:1; } }
        @keyframes scanLine { 0% { top: -5%; } 100% { top: 105%; } }
        @keyframes staticNoise { 0%,100%{opacity:0.03} 50%{opacity:0.06} }
      `}</style>

      {/* Noise/static overlay */}
      <div className="absolute inset-0 pointer-events-none"
        style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")", animation: "staticNoise 0.1s infinite", opacity: 0.04 }} />

      <div className="relative text-center space-y-8 px-8 max-w-lg">
        {/* Step 1: scanning effect */}
        {step >= 1 && (
          <div className="text-sm font-mono tracking-[0.3em] uppercase text-foreground/40 animate-in fade-in duration-500">
            Assigning roles...
          </div>
        )}

        {/* Step 2: role card */}
        {step >= 2 && (
          <div className="animate-in zoom-in-75 duration-500"
            style={{ animation: "cardFlip 0.6s cubic-bezier(0.34,1.56,0.64,1) forwards" }}>
            <div className={`w-48 h-48 mx-auto rounded-3xl border-4 flex flex-col items-center justify-center mb-6 shadow-2xl ${
              isSaboteur
                ? "bg-gradient-to-br from-red-950 to-red-900 border-red-500 shadow-red-500/30"
                : "bg-gradient-to-br from-blue-950 to-blue-900 border-blue-400 shadow-blue-400/20"
            }`}>
              <div className="text-7xl mb-2">{isSaboteur ? "🕵️" : "🔵"}</div>
            </div>
            <div className={`text-4xl font-black tracking-widest uppercase mb-2 ${isSaboteur ? "text-red-400" : "text-blue-400"}`}
              style={{ animation: textVisible ? "glowPulse 2s infinite" : undefined }}>
              {isSaboteur ? "SABOTEUR" : "CREW MEMBER"}
            </div>
          </div>
        )}

        {/* Step 3: instructions */}
        {descVisible && (
          <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <p className={`text-base leading-relaxed ${isSaboteur ? "text-red-200/80" : "text-blue-200/80"}`}>
              {isSaboteur
                ? "You are the saboteur. Mislead your teammates through the chat without getting caught. Survive the vote to win."
                : "You are a crew member. Discuss the question, identify the liar, and vote them out."}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Discussion Phase ─────────────────────────────────────────────────────────
export function SaboteurDiscussionView({
  state, myUserId, roomCode, onAdvance, isAdvancing,
}: {
  state: SaboteurGameState; myUserId: number | null; roomCode: string;
  onAdvance: () => void; isAdvancing: boolean;
}) {
  const { toast } = useToast();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [timeLeft, setTimeLeft] = useState(state.discussionSeconds);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const autoAdvanceRef = useRef(false);

  const prevMsgCount = useRef(0);
  useEffect(() => {
    if (state.chatMessages.length > prevMsgCount.current) {
      prevMsgCount.current = state.chatMessages.length;
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [state.chatMessages.length]);

  const lastTickRef = useRef(-1);
  useEffect(() => {
    const tick = () => {
      const elapsed = Date.now() - new Date(state.roundPhaseStartedAt).getTime();
      const remaining = Math.max(0, Math.ceil(state.discussionSeconds - elapsed / 1000));
      setTimeLeft(remaining);
      if (remaining <= 10 && remaining > 0 && remaining !== lastTickRef.current) {
        lastTickRef.current = remaining;
        playTick();
      }
      if (remaining === 0 && !autoAdvanceRef.current) {
        autoAdvanceRef.current = true;
        onAdvance();
      }
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [state.roundPhaseStartedAt, state.discussionSeconds, onAdvance]);

  const sendMessage = async () => {
    if (!message.trim() || sending) return;
    setSending(true);
    try {
      const token = localStorage.getItem("sciquest_token");
      const base = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";
      const res = await fetch(`${base}/api/rooms/${roomCode}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ message: message.trim() }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        toast({ title: e.error || "Failed to send", variant: "destructive" });
      } else {
        setMessage("");
      }
    } finally {
      setSending(false);
    }
  };

  const myPlayer = state.players.find(p => p.userId === myUserId);
  const isSpectator = myPlayer?.isEliminated ?? false;

  const pct = (timeLeft / state.discussionSeconds) * 100;
  const urgent = timeLeft <= 15;

  return (
    <div className="space-y-4">
      {/* Timer bar */}
      <div className="flex items-center gap-3 p-3 rounded-xl bg-card/40 border border-border">
        <MessageSquare className="w-4 h-4 text-violet-400 shrink-0" />
        <div className="flex-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-bold text-violet-300 uppercase tracking-wider">Discussion Phase</span>
            <span className={`font-mono font-bold text-sm ${urgent ? "text-red-400 animate-pulse" : "text-foreground"}`}>{timeLeft}s</span>
          </div>
          <Progress value={pct} className={`h-1.5 ${urgent ? "[&>div]:bg-red-500" : "[&>div]:bg-violet-500"}`} />
        </div>
        {state.isHost && (
          <Button variant="outline" size="sm" onClick={onAdvance} disabled={isAdvancing}
            className="text-xs shrink-0 border-violet-400/30 text-violet-300 hover:bg-violet-400/10">
            {isAdvancing ? <Loader2 className="w-3 h-3 animate-spin" /> : "Start Vote"}
          </Button>
        )}
      </div>

      {/* Current question (discussion target) */}
      {state.currentQuestion && (
        <Card className="glass-panel border-violet-400/30 bg-violet-400/5">
          <CardHeader className="pb-2 pt-4">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold text-violet-300 uppercase tracking-wider">Round {state.questionIndex + 1} — Discuss This</span>
              {state.iAmSaboteur && (
                <span className="text-[10px] bg-red-500/20 text-red-300 border border-red-500/30 rounded-full px-2 py-0.5 font-bold">
                  🕵️ YOU KNOW THE ANSWER
                </span>
              )}
            </div>
            <CardTitle className="text-lg font-medium text-foreground leading-snug">
              {state.currentQuestion.questionText}
            </CardTitle>
          </CardHeader>
          {state.iAmSaboteur && (
            <CardContent className="pt-0 pb-4">
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-xs text-red-300 space-y-1">
                <p className="font-bold text-red-400">Correct answer (only you can see this):</p>
                <p>"{state.currentQuestion.options[state.currentQuestion.correctIndex]}"</p>
                {state.currentQuestion.explanation && <p className="text-red-300/70 italic">{state.currentQuestion.explanation}</p>}
              </div>
              <p className="text-[11px] text-red-300/60 mt-2">Subtly push teammates toward a wrong answer without being too obvious!</p>
            </CardContent>
          )}
          {!state.iAmSaboteur && state.currentQuestion.options && (
            <CardContent className="pt-0 pb-4">
              <div className="grid grid-cols-2 gap-2 mt-1">
                {state.currentQuestion.options.map((opt, i) => (
                  <div key={i} className="text-xs px-3 py-2 rounded-lg bg-foreground/5 border border-border text-foreground/70">
                    <span className="font-mono text-primary/60 font-bold mr-2">{String.fromCharCode(65 + i)}.</span>{opt}
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-2">Discuss all options — one player is trying to mislead you!</p>
            </CardContent>
          )}
        </Card>
      )}

      {/* Chat */}
      <Card className="glass-panel border-border">
        <CardHeader className="pb-2 pt-4 flex-row items-center justify-between">
          <CardTitle className="text-sm text-foreground flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-violet-400" /> Live Discussion
            <span className="text-xs text-muted-foreground font-normal">({state.chatMessages.length} messages)</span>
          </CardTitle>
          <span className="text-xs text-muted-foreground">Max 200 chars · 1 msg/2s</span>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="h-56 px-4">
            {state.chatMessages.length === 0 ? (
              <div className="flex items-center justify-center h-full text-muted-foreground text-sm py-8">
                <MessageSquare className="w-4 h-4 mr-2 opacity-40" /> No messages yet. Start the discussion!
              </div>
            ) : (
              <div className="space-y-2 py-3">
                {state.chatMessages.map((msg, i) => {
                  const isMe = msg.userId === myUserId;
                  return (
                    <div key={msg.id} className={`flex items-start gap-2 animate-in fade-in slide-in-from-bottom-2 duration-300 ${isMe ? "flex-row-reverse" : ""}`}
                      style={{ animationDelay: `${Math.min(i * 30, 300)}ms` }}>
                      <Avatar className="w-7 h-7 shrink-0">
                        <AvatarFallback className={`text-[10px] font-bold ${msg.isSpectator ? "bg-foreground/10" : isMe ? "bg-primary/20" : "bg-foreground/15"}`}>
                          {msg.username.substring(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className={`max-w-[75%] ${isMe ? "items-end" : "items-start"} flex flex-col`}>
                        <span className={`text-[10px] font-medium mb-0.5 ${isMe ? "text-right text-primary/70" : "text-muted-foreground"}`}>
                          {msg.isSpectator && <Eye className="w-2.5 h-2.5 inline mr-1 opacity-60" />}
                          {isMe ? "You" : msg.username}
                          {msg.isSpectator && " (spectator)"}
                        </span>
                        <div className={`px-3 py-2 rounded-2xl text-sm break-words ${
                          msg.isSpectator ? "bg-foreground/5 border border-border text-foreground/50 italic" :
                          isMe ? "bg-violet-500/20 border border-violet-500/30 text-foreground" :
                          "bg-foreground/8 border border-border text-foreground"
                        }`}>
                          {msg.message}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>
            )}
          </ScrollArea>
          <div className="p-3 border-t border-border">
            {isSpectator ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground bg-foreground/5 rounded-lg px-3 py-2">
                <Eye className="w-3 h-3" /> You're eliminated — spectating only
              </div>
            ) : (
              <div className="flex gap-2">
                <Input
                  value={message}
                  onChange={e => setMessage(e.target.value.slice(0, 200))}
                  onKeyDown={e => e.key === "Enter" && sendMessage()}
                  placeholder={state.iAmSaboteur ? "Mislead your teammates... subtly." : "Share your thoughts..."}
                  className={`flex-1 text-sm bg-foreground/5 border-border ${state.iAmSaboteur ? "border-red-500/30 focus:border-red-500/60" : "focus:border-violet-400/50"}`}
                  maxLength={200}
                />
                <Button onClick={sendMessage} disabled={sending || !message.trim()} size="sm"
                  className={`shrink-0 ${state.iAmSaboteur ? "bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 text-red-300" : "bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-violet-300"}`}
                  variant="outline">
                  {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                </Button>
              </div>
            )}
            <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
              <span>{message.length}/200</span>
              <span className="text-amber-500/70">⚠️ Chat is monitored and censored</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Voting Phase ─────────────────────────────────────────────────────────────
export function SaboteurVotingView({
  state, myUserId, roomCode, onVote, onAdvance, isAdvancing,
}: {
  state: SaboteurGameState; myUserId: number | null; roomCode: string;
  onVote: (targetId: number) => void; onAdvance: () => void; isAdvancing: boolean;
}) {
  const [timeLeft, setTimeLeft] = useState(state.votingSeconds);
  const autoAdvanceRef = useRef(false);
  const lastVoteTickRef = useRef(-1);

  useEffect(() => {
    const tick = () => {
      const elapsed = Date.now() - new Date(state.roundPhaseStartedAt).getTime();
      const remaining = Math.max(0, Math.ceil(state.votingSeconds - elapsed / 1000));
      setTimeLeft(remaining);
      if (remaining <= 10 && remaining > 0 && remaining !== lastVoteTickRef.current) {
        lastVoteTickRef.current = remaining;
        playTick();
      }
      if (remaining === 0 && !autoAdvanceRef.current) {
        autoAdvanceRef.current = true;
        onAdvance();
      }
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [state.roundPhaseStartedAt, state.votingSeconds, onAdvance]);

  const myPlayer = state.players.find(p => p.userId === myUserId);
  const canVote = !myPlayer?.isEliminated && myUserId !== state.players.find(p => p.isSaboteur && p.userId === myUserId)?.userId;
  const hasVoted = state.myVote !== null;
  const isEliminated = myPlayer?.isEliminated ?? false;
  const pct = (timeLeft / state.votingSeconds) * 100;
  const urgent = timeLeft <= 10;

  return (
    <div className="space-y-4">
      {/* Timer */}
      <div className="flex items-center gap-3 p-3 rounded-xl border border-border bg-card/40">
        <Vote className="w-4 h-4 text-amber-400 shrink-0" />
        <div className="flex-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-bold text-amber-300 uppercase tracking-wider">Voting Phase — Who is the Saboteur?</span>
            <span className={`font-mono font-bold text-sm ${urgent ? "text-red-400 animate-pulse" : "text-foreground"}`}>{timeLeft}s</span>
          </div>
          <Progress value={pct} className={`h-1.5 ${urgent ? "[&>div]:bg-red-500" : "[&>div]:bg-amber-500"}`} />
        </div>
        {state.isHost && (
          <Button variant="outline" size="sm" onClick={onAdvance} disabled={isAdvancing}
            className="text-xs shrink-0 border-amber-400/30 text-amber-300 hover:bg-amber-400/10">
            {isAdvancing ? <Loader2 className="w-3 h-3 animate-spin" /> : "Show Results"}
          </Button>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground px-1">
        <span>Votes cast: <span className="font-bold text-foreground">{state.voteCount}/{state.totalVoters}</span></span>
        {hasVoted && <span className="text-green-400 font-medium">✓ You voted</span>}
        {!hasVoted && !isEliminated && <span className="text-amber-400 animate-pulse">Vote now!</span>}
      </div>

      {isEliminated ? (
        <div className="p-4 rounded-xl border border-muted bg-foreground/5 text-center text-muted-foreground">
          <Eye className="w-5 h-5 mx-auto mb-2 opacity-40" /> You're eliminated — watching the vote unfold
        </div>
      ) : hasVoted ? (
        <div className="p-4 rounded-xl border border-green-500/30 bg-green-500/10 text-center">
          <CheckCircle2 className="w-6 h-6 text-green-400 mx-auto mb-2" />
          <p className="text-sm font-bold text-green-400">Vote submitted!</p>
          <p className="text-xs text-muted-foreground mt-1">Waiting for others... ({state.voteCount}/{state.totalVoters} voted)</p>
        </div>
      ) : (
        <div className="p-3 rounded-xl border border-amber-400/20 bg-amber-400/5 text-center text-xs text-amber-300 animate-pulse">
          Click a player to cast your vote — you cannot vote for yourself
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[...state.players.filter(p => !p.isEliminated)].sort((a, b) => a.userId - b.userId).map((p, i) => {
          const isMe = p.userId === myUserId;
          const isVotedFor = state.myVote === p.userId;
          const canClickThis = !hasVoted && !isMe && !isEliminated;
          return (
            <button
              key={p.userId}
              onClick={() => canClickThis && onVote(p.userId)}
              disabled={!canClickThis}
              className={`relative p-4 rounded-2xl border-2 text-center transition-all duration-300 ${
                isVotedFor ? "border-amber-400 bg-amber-400/20 shadow-[0_0_20px_rgba(251,191,36,0.2)] scale-105" :
                canClickThis ? "border-border bg-foreground/5 hover:border-violet-400/60 hover:bg-violet-400/10 hover:-translate-y-1 hover:shadow-lg cursor-pointer" :
                isMe ? "border-border bg-foreground/5 opacity-50 cursor-not-allowed" :
                "border-border bg-foreground/5 opacity-60 cursor-not-allowed"
              }`}
              style={{ animationDelay: `${i * 80}ms` }}
            >
              <div className="animate-in zoom-in-95 duration-300">
                <Avatar className={`w-12 h-12 mx-auto mb-2 border-2 ${isVotedFor ? "border-amber-400" : "border-border"}`}>
                  <AvatarImage src={p.avatarUrl ?? undefined} alt={p.username} />
                  <AvatarFallback className={`font-bold text-sm ${isVotedFor ? "bg-amber-400/20" : "bg-background"}`}>
                    {p.username.substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <p className={`font-semibold text-sm truncate ${isVotedFor ? "text-amber-300" : "text-foreground"}`}>{p.username}</p>
                {isMe && <span className="text-[10px] text-muted-foreground">(you)</span>}
                {isVotedFor && (
                  <div className="mt-1">
                    <span className="text-[10px] bg-amber-400/20 text-amber-300 rounded-full px-2 py-0.5 font-bold">YOUR VOTE</span>
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Result Phase ─────────────────────────────────────────────────────────────
export function SaboteurResultView({
  state, myUserId, roomCode, onEliminate, onNextRound, onPlayAgain, isHost,
}: {
  state: SaboteurGameState; myUserId: number | null; roomCode: string;
  onEliminate: (targetId: number) => void;
  onNextRound: () => void; onPlayAgain: () => void; isHost: boolean;
}) {
  const [revealStep, setRevealStep] = useState(0);
  const [eliminateTarget, setEliminateTarget] = useState<number | null>(null);
  const { toast } = useToast();

  const { saboteurCaught: caught } = state;
  useEffect(() => {
    const timers = [
      setTimeout(() => { setRevealStep(1); playReveal(); }, 300),
      setTimeout(() => setRevealStep(2), 1200),
      setTimeout(() => { setRevealStep(3); playWhoosh(); }, 2200),
      setTimeout(() => {
        setRevealStep(4);
        if (caught) { playEliminated(); setTimeout(() => playFanfare(), 300); }
        else playWrong();
      }, 3500),
    ];
    return () => timers.forEach(clearTimeout);
  }, [caught]);

  const { voteResults, saboteurCaught, saboteurUserId, players, eliminationPending, saboteurEliminationDone, finished } = state;

  const saboteurPlayer = players.find(p => p.userId === saboteurUserId);
  const myPlayer = players.find(p => p.userId === myUserId);
  const iAmSaboteur = state.iAmSaboteur;
  const maxVotes = Math.max(1, ...Object.values(voteResults ?? {}));

  const sortedByVotes = [...players.filter(p => !p.isEliminated)].sort((a, b) => {
    const va = voteResults?.[a.userId] ?? 0;
    const vb = voteResults?.[b.userId] ?? 0;
    return vb - va;
  });

  const handleEliminate = async () => {
    if (!eliminateTarget) { toast({ title: "Select a player to eliminate", variant: "destructive" }); return; }
    onEliminate(eliminateTarget);
  };

  return (
    <div className="space-y-5">
      <style>{`
        @keyframes revealBar { from { width: 0; } to { width: var(--bar-width); } }
        @keyframes sabReveal { 0%{transform:scale(0.5) rotateY(90deg);opacity:0} 100%{transform:scale(1) rotateY(0);opacity:1} }
        @keyframes crewWin { 0%{transform:scale(0) rotate(-10deg)} 60%{transform:scale(1.15) rotate(3deg)} 100%{transform:scale(1) rotate(0)} }
        @keyframes sabWin { 0%{opacity:0;transform:translateY(-20px)} 100%{opacity:1;transform:translateY(0)} }
        @keyframes shimmer { 0%{background-position:-200% center} 100%{background-position:200% center} }
      `}</style>

      {/* Phase header */}
      <div className="flex items-center justify-between p-3 rounded-xl bg-card/40 border border-border">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Round {state.questionIndex + 1} — Results</span>
        {state.currentQuestion && (
          <div className="text-xs text-muted-foreground text-right max-w-[60%] truncate">
            Q: {state.currentQuestion.questionText}
          </div>
        )}
      </div>

      {/* Correct answer reveal */}
      {revealStep >= 1 && state.currentQuestion && (
        <div className="p-4 rounded-xl border border-green-500/30 bg-green-500/10 animate-in fade-in slide-in-from-top-4 duration-500">
          <p className="text-xs text-green-400/70 font-bold uppercase tracking-wider mb-1">Correct Answer</p>
          <p className="text-sm font-semibold text-green-300">{state.currentQuestion.options[state.currentQuestion.correctIndex]}</p>
          {state.currentQuestion.explanation && <p className="text-xs text-muted-foreground mt-1 italic">{state.currentQuestion.explanation}</p>}
        </div>
      )}

      {/* Vote tally */}
      {revealStep >= 1 && (
        <div className="space-y-3 animate-in fade-in duration-500">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Vote Tally</p>
          {sortedByVotes.map((p, i) => {
            const votes = voteResults?.[p.userId] ?? 0;
            const pct = maxVotes > 0 ? (votes / maxVotes) * 100 : 0;
            const isSaboteurP = p.userId === saboteurUserId;
            return (
              <div key={p.userId}
                className={`p-3 rounded-xl border transition-all duration-500 ${
                  isSaboteurP && revealStep >= 3 ? "border-red-500/50 bg-red-500/10" :
                  "border-border bg-foreground/5"
                }`}
                style={{ animationDelay: `${i * 100}ms` }}>
                <div className="flex items-center gap-3 mb-2">
                  <Avatar className="w-8 h-8">
                    <AvatarImage src={p.avatarUrl ?? undefined} alt={p.username} />
                    <AvatarFallback className="text-xs bg-background font-bold">{p.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <span className={`font-semibold text-sm flex-1 ${isSaboteurP && revealStep >= 3 ? "text-red-300" : "text-foreground"}`}>{p.username}</span>
                  {isSaboteurP && revealStep >= 3 && <span className="text-[10px] bg-red-500/20 text-red-300 border border-red-500/30 rounded-full px-2 py-0.5 font-bold">🕵️ SABOTEUR</span>}
                  <span className={`font-bold text-sm ml-auto ${votes > 0 ? "text-amber-400" : "text-muted-foreground"}`}>{votes} vote{votes !== 1 ? "s" : ""}</span>
                </div>
                <div className="h-3 rounded-full bg-foreground/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${isSaboteurP && revealStep >= 3 ? "bg-red-500" : "bg-amber-400"}`}
                    style={{ width: revealStep >= 2 ? `${pct}%` : "0%", transition: "width 1s ease-out" }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Saboteur reveal */}
      {revealStep >= 3 && saboteurPlayer && (
        <div className="animate-in zoom-in-90 duration-500 text-center"
          style={{ animation: "sabReveal 0.6s cubic-bezier(0.34,1.56,0.64,1) both" }}>
          <div className={`p-6 rounded-2xl border-2 ${saboteurCaught ? "border-green-500 bg-green-500/10" : "border-red-500 bg-red-500/10"}`}>
            <p className="text-xs font-bold uppercase tracking-wider mb-2 text-muted-foreground">The Saboteur Was...</p>
            <div className="text-5xl mb-3">🕵️</div>
            <p className={`text-2xl font-black ${saboteurCaught ? "text-green-300" : "text-red-300"}`}>{saboteurPlayer.username}</p>
            {iAmSaboteur && <p className="text-xs text-muted-foreground mt-1">(You)</p>}
          </div>
        </div>
      )}

      {/* Win/Lose result */}
      {revealStep >= 4 && (
        <div className={`p-5 rounded-2xl border-2 text-center animate-in zoom-in-95 duration-500 ${
          saboteurCaught ? "border-green-500/60 bg-gradient-to-br from-green-950/40 to-green-900/20" :
          "border-red-500/60 bg-gradient-to-br from-red-950/40 to-red-900/20"
        }`}>
          <div className="text-4xl mb-3">{saboteurCaught ? "🎉" : "😈"}</div>
          {saboteurCaught ? (
            <>
              <p className="text-xl font-black text-green-300" style={{ animation: "crewWin 0.6s cubic-bezier(0.34,1.56,0.64,1) both" }}>CREW WINS!</p>
              <p className="text-sm text-green-400/70 mt-1">You successfully identified and voted out the saboteur!</p>
            </>
          ) : (
            <>
              <p className="text-xl font-black text-red-300" style={{ animation: "sabWin 0.5s ease-out both" }}>SABOTEUR SURVIVES!</p>
              <p className="text-sm text-red-400/70 mt-1">The saboteur tricked the crew and lives to fight another round.</p>
            </>
          )}
        </div>
      )}

      {/* Saboteur elimination picker (only shown to saboteur, after they survive) */}
      {revealStep >= 4 && eliminationPending && iAmSaboteur && !saboteurEliminationDone && (
        <div className="p-4 rounded-2xl border-2 border-red-500/40 bg-red-500/10 animate-in slide-in-from-bottom-4 duration-500">
          <p className="text-sm font-bold text-red-300 mb-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Choose a crew member to eliminate:
          </p>
          <div className="grid grid-cols-2 gap-2 mb-3">
            {players.filter(p => !p.isEliminated && p.userId !== myUserId).map(p => (
              <button key={p.userId}
                onClick={() => setEliminateTarget(eliminateTarget === p.userId ? null : p.userId)}
                className={`p-3 rounded-xl border-2 text-center transition-all ${
                  eliminateTarget === p.userId ? "border-red-400 bg-red-400/20" : "border-border bg-foreground/5 hover:border-red-400/50"
                }`}>
                <Avatar className="w-8 h-8 mx-auto mb-1">
                  <AvatarFallback className="text-xs bg-background font-bold">{p.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <p className="text-xs font-semibold text-foreground">{p.username}</p>
              </button>
            ))}
          </div>
          <Button className="w-full bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-300"
            variant="outline" onClick={handleEliminate} disabled={!eliminateTarget}>
            <Skull className="w-4 h-4 mr-2" /> Eliminate Selected Player
          </Button>
        </div>
      )}

      {/* Host: next round button */}
      {revealStep >= 4 && !saboteurCaught && !finished && isHost && saboteurEliminationDone && (
        <Button className="w-full bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/30 text-violet-300"
          variant="outline" onClick={onNextRound}>
          <ChevronRight className="w-4 h-4 mr-2" /> Next Round
        </Button>
      )}

      {/* Waiting for saboteur */}
      {revealStep >= 4 && !saboteurCaught && !finished && !iAmSaboteur && eliminationPending && !saboteurEliminationDone && (
        <div className="p-4 rounded-xl border border-red-500/20 bg-red-500/5 text-center text-sm text-red-300/70 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Waiting for the saboteur to eliminate a player...
        </div>
      )}

      {/* Non-host waiting for next round */}
      {revealStep >= 4 && !saboteurCaught && !finished && !isHost && saboteurEliminationDone && (
        <div className="p-4 rounded-xl border border-border bg-foreground/5 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Waiting for the host to start the next round...
        </div>
      )}
    </div>
  );
}

// ─── Game Over View ───────────────────────────────────────────────────────────
export function SaboteurGameOverView({
  players, saboteurCaught, saboteurUserId, username, isHost, onPlayAgain, isResetting,
}: {
  players: SaboteurPlayer[]; saboteurCaught: boolean | null; saboteurUserId: number | null;
  username: string; isHost: boolean; onPlayAgain: () => void; isResetting: boolean;
}) {
  const saboteurPlayer = players.find(p => p.userId === saboteurUserId);
  const crewWins = saboteurCaught === true;
  const aliveCrew = players.filter(p => !p.isEliminated && p.userId !== saboteurUserId);
  const saboteurWins = !crewWins && aliveCrew.length <= 1;

  useEffect(() => {
    const t = setTimeout(() => {
      if (crewWins) playFanfare();
      else playWrong();
    }, 500);
    return () => clearTimeout(t);
  }, [crewWins]);

  return (
    <div className="space-y-6 animate-in fade-in zoom-in-90 duration-700">
      <style>{`
        @keyframes victoryPulse { 0%,100%{box-shadow:0 0 0 0 currentColor} 50%{box-shadow:0 0 40px 10px currentColor} }
        @keyframes floatUp { 0%{transform:translateY(20px);opacity:0} 100%{transform:translateY(0);opacity:1} }
      `}</style>

      <div className={`p-8 rounded-3xl border-2 text-center relative overflow-hidden ${
        crewWins ? "border-green-500/60 bg-gradient-to-br from-green-950/60 to-green-900/30" :
        "border-red-500/60 bg-gradient-to-br from-red-950/60 to-red-900/30"
      }`}>
        <div className="text-7xl mb-4 animate-bounce">{crewWins ? "🎉" : "🕵️"}</div>
        <h2 className={`text-3xl font-black mb-2 ${crewWins ? "text-green-300" : "text-red-300"}`}>
          {crewWins ? "Crew Wins!" : "Saboteur Wins!"}
        </h2>
        <p className={`text-base ${crewWins ? "text-green-400/70" : "text-red-400/70"}`}>
          {crewWins
            ? "You successfully identified and voted out the saboteur!"
            : saboteurWins
              ? "The crew has been reduced — the saboteur reigns supreme!"
              : "The saboteur escaped detection!"}
        </p>

        {saboteurPlayer && (
          <div className="mt-5 p-4 rounded-2xl border border-foreground/10 bg-foreground/5">
            <p className="text-xs text-muted-foreground mb-2">The Saboteur Was</p>
            <div className="flex items-center justify-center gap-3">
              <Avatar className="w-10 h-10">
                <AvatarImage src={saboteurPlayer.avatarUrl ?? undefined} />
                <AvatarFallback className="bg-background font-bold">{saboteurPlayer.username.substring(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className="text-xl font-bold text-foreground">{saboteurPlayer.username}</span>
              {saboteurPlayer.username === username && <span className="text-xs text-muted-foreground">(you)</span>}
            </div>
          </div>
        )}
      </div>

      {/* Players summary */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Players</p>
        {players.map((p) => (
          <div key={p.userId} className={`flex items-center gap-3 p-3 rounded-xl border ${
            p.userId === saboteurUserId ? "border-violet-400/40 bg-violet-400/5" :
            p.isEliminated ? "border-muted bg-foreground/3 opacity-50" :
            "border-border bg-foreground/5"
          }`}>
            <Avatar className="w-8 h-8">
              <AvatarImage src={p.avatarUrl ?? undefined} />
              <AvatarFallback className="text-xs bg-background font-bold">{p.username.substring(0, 2).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className={`flex-1 font-medium text-sm ${p.isEliminated ? "line-through text-muted-foreground" : "text-foreground"}`}>{p.username}</span>
            {p.userId === saboteurUserId && <span className="text-xs bg-violet-400/20 text-violet-300 rounded-full px-2 py-0.5">🕵️ Saboteur</span>}
            {p.isEliminated && p.userId !== saboteurUserId && <Skull className="w-4 h-4 text-red-400" />}
          </div>
        ))}
      </div>

      {isHost && (
        <Button className="w-full py-5 text-base font-bold bg-primary hover:bg-primary/90"
          onClick={onPlayAgain} disabled={isResetting}>
          {isResetting ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Resetting...</> : "Play Again"}
        </Button>
      )}
      {!isHost && (
        <div className="p-4 rounded-xl border border-border bg-foreground/5 text-center text-sm text-muted-foreground">
          Waiting for the host to start a new game...
        </div>
      )}
    </div>
  );
}

// ─── Saboteur Sidebar ─────────────────────────────────────────────────────────
export function SaboteurSidebar({ state, myUserId, hostId }: { state: SaboteurGameState; myUserId: number | null; hostId: number }) {
  const phaseLabels: Record<string, { label: string; color: string; emoji: string }> = {
    discussion: { label: "Discussion", color: "text-violet-400", emoji: "💬" },
    voting: { label: "Voting", color: "text-amber-400", emoji: "🗳️" },
    result: { label: "Results", color: "text-green-400", emoji: "📊" },
  };
  const phaseInfo = phaseLabels[state.roundPhase] ?? phaseLabels.discussion;

  const aliveCrew = state.players.filter(p => !p.isEliminated && p.userId !== state.saboteurUserId);
  const eliminatedCount = state.players.filter(p => p.isEliminated).length;

  return (
    <div className="space-y-4">
      {/* Role indicator */}
      <div className={`p-3 rounded-xl border text-center ${state.iAmSaboteur ? "border-red-500/40 bg-red-500/10" : "border-blue-400/30 bg-blue-400/5"}`}>
        <div className="text-2xl mb-1">{state.iAmSaboteur ? "🕵️" : "🔵"}</div>
        <p className={`text-xs font-bold uppercase tracking-wider ${state.iAmSaboteur ? "text-red-400" : "text-blue-400"}`}>
          {state.iAmSaboteur ? "You are the Saboteur" : "You are Crew"}
        </p>
      </div>

      {/* Current phase */}
      <div className="p-3 rounded-xl bg-foreground/5 border border-border space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Phase</span>
          <span className={`font-bold ${phaseInfo.color}`}>{phaseInfo.emoji} {phaseInfo.label}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Round</span>
          <span className="font-bold text-foreground">#{state.questionIndex + 1}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Crew alive</span>
          <span className={`font-bold ${aliveCrew.length <= 2 ? "text-red-400" : "text-foreground"}`}>{aliveCrew.length}</span>
        </div>
        {eliminatedCount > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Eliminated</span>
            <span className="font-bold text-red-400">💀 {eliminatedCount}</span>
          </div>
        )}
      </div>

      {/* Player list */}
      <div className="space-y-2">
        <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Players</p>
        {state.players.map((p) => {
          const isMe = p.userId === myUserId;
          const isHostP = p.userId === hostId;
          return (
            <div key={p.userId} className={`flex items-center gap-2 p-2 rounded-lg transition-all ${
              p.isEliminated ? "opacity-40 bg-foreground/5" :
              isMe ? "bg-primary/10 border border-primary/20" : "bg-foreground/5"
            }`}>
              <Avatar className="w-7 h-7 shrink-0">
                <AvatarImage src={p.avatarUrl ?? undefined} alt={p.username} />
                <AvatarFallback className="text-[10px] bg-background font-bold">{p.username.substring(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className={`text-xs font-medium flex-1 truncate ${p.isEliminated ? "line-through text-muted-foreground" : "text-foreground"}`}>{p.username}</span>
              <div className="flex items-center gap-1 shrink-0">
                {isHostP && <Crown className="w-3 h-3 text-amber-400" />}
                {isMe && <span className="text-[9px] text-primary font-bold">YOU</span>}
                {p.isEliminated && <Skull className="w-3 h-3 text-red-400" />}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
