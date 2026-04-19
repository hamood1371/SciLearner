import { Router } from "express";
import { db, roomsTable, roomPlayersTable, roomAnswersTable, usersTable, questionsTable, roomChatMessagesTable, roomVotesTable } from "@workspace/db";
import { eq, desc, count, and, sql, lt, ne, isNull, or } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { GetRoomParams } from "@workspace/api-zod";
import { z } from "zod";
import crypto from "crypto";

const router = Router();

function generateCode(): string {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

// ─── Profanity Filter ─────────────────────────────────────────────────────────
const BANNED = new Set(["fuck", "shit", "bitch", "cunt", "dick", "nigger", "nigga", "fag", "faggot", "porn", "rape", "ass", "piss", "bastard", "whore", "slut", "pussy", "cock", "crap", "damn"]);
function hasProfanity(text: string): boolean {
  return text.toLowerCase().split(/[\s\W]+/).some(w => BANNED.has(w));
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
async function formatRoom(room: typeof roomsTable.$inferSelect) {
  const [host] = await db.select({ username: usersTable.username }).from(usersTable).where(eq(usersTable.id, room.hostId)).limit(1);
  const [playerCountRow] = await db.select({ count: count() }).from(roomPlayersTable).where(eq(roomPlayersTable.roomId, room.id));
  return {
    ...room,
    playerCount: playerCountRow?.count ?? 0,
    hostUsername: host?.username ?? "Unknown",
    createdAt: room.createdAt.toISOString(),
    startedAt: room.startedAt ? room.startedAt.toISOString() : null,
    questionStartedAt: room.questionStartedAt ? room.questionStartedAt.toISOString() : null,
    roundPhaseStartedAt: room.roundPhaseStartedAt ? room.roundPhaseStartedAt.toISOString() : null,
  };
}

async function deleteRoom(roomId: number) {
  await db.delete(roomVotesTable).where(eq(roomVotesTable.roomId, roomId));
  await db.delete(roomChatMessagesTable).where(eq(roomChatMessagesTable.roomId, roomId));
  await db.delete(roomAnswersTable).where(eq(roomAnswersTable.roomId, roomId));
  await db.delete(roomPlayersTable).where(eq(roomPlayersTable.roomId, roomId));
  await db.delete(roomsTable).where(eq(roomsTable.id, roomId));
}

// ─── List Public Rooms ────────────────────────────────────────────────────────
router.get("/", async (_req, res) => {
  const rooms = await db.select().from(roomsTable).where(eq(roomsTable.isPrivate, false)).orderBy(desc(roomsTable.createdAt)).limit(20);
  const result = await Promise.all(rooms.map(formatRoom));
  res.json(result.filter(r => r.playerCount > 0));
});

// ─── Create Room ──────────────────────────────────────────────────────────────
const CreateRoomBody = z.object({
  name: z.string().min(1).max(50),
  subject: z.string().optional().default("mixed"),
  category: z.string().optional(),
  difficulty: z.enum(["easy", "medium", "hard", "mixed"]).default("mixed"),
  isPrivate: z.boolean().optional().default(false),
  maxPlayers: z.number().int().min(2).max(35).optional().default(4),
  totalQuestions: z.number().int().min(1).max(999).optional().default(10),
  secondsPerQuestion: z.number().int().min(10).max(60).optional().default(28),
  gameMode: z.enum(["classic", "last_standing", "confidence", "duel", "saboteur"]).optional().default("classic"),
  startingHp: z.number().int().min(50).max(500).optional().default(500),
  discussionSeconds: z.number().int().min(60).max(180).optional().default(90),
});

router.post("/", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const parsed = CreateRoomBody.safeParse(req.body);
  if (!parsed.success) {
    console.error("CreateRoom Zod error:", JSON.stringify(parsed.error.issues ?? parsed.error, null, 2));
    res.status(400).json({ error: "Invalid request body", details: parsed.error.issues ?? [] });
    return;
  }

  const { name, subject, category, difficulty, isPrivate, gameMode = "classic", startingHp = 500, discussionSeconds = 90 } = parsed.data;
  let { maxPlayers = 4, totalQuestions = 10, secondsPerQuestion = 28 } = parsed.data;

  if (gameMode === "duel") maxPlayers = 2;
  if (gameMode === "saboteur") maxPlayers = Math.max(3, maxPlayers);

  const code = generateCode();
  const [room] = await db.insert(roomsTable).values({
    code, name, subject: subject ?? "mixed", category: category ?? null, difficulty, isPrivate,
    maxPlayers, totalQuestions, secondsPerQuestion, gameMode, hostId: authedReq.userId,
    startingHp, discussionSeconds,
  }).returning();

  await db.insert(roomPlayersTable).values({ roomId: room.id, userId: authedReq.userId });
  res.status(201).json(await formatRoom(room));
});

// ─── Get Room ─────────────────────────────────────────────────────────────────
router.get("/:roomCode", async (req, res) => {
  const parsed = GetRoomParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ error: "Invalid params" }); return; }
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, parsed.data.roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  res.json(await formatRoom(room));
});

// ─── Join Room ────────────────────────────────────────────────────────────────
router.post("/:roomCode/join", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.status !== "waiting") { res.status(400).json({ error: "Room is not accepting players" }); return; }

  const [existing] = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, authedReq.userId))).limit(1);
  if (!existing) {
    const [playerCountRow] = await db.select({ count: count() }).from(roomPlayersTable).where(eq(roomPlayersTable.roomId, room.id));
    if ((playerCountRow?.count ?? 0) >= room.maxPlayers) { res.status(400).json({ error: "Room is full" }); return; }
    await db.insert(roomPlayersTable).values({ roomId: room.id, userId: authedReq.userId, health: room.startingHp ?? 500 });
  }
  res.json(await formatRoom(room));
});

// ─── Update Room Settings ─────────────────────────────────────────────────────
const UpdateRoomBody = z.object({
  name: z.string().min(1).max(50).optional(),
  category: z.string().optional(),
  subject: z.string().optional(),
  difficulty: z.enum(["easy", "medium", "hard", "mixed"]).optional(),
  maxPlayers: z.number().int().min(2).max(35).optional(),
  totalQuestions: z.number().int().min(3).max(20).optional(),
  secondsPerQuestion: z.number().int().min(10).max(60).optional(),
  isPrivate: z.boolean().optional(),
  startingHp: z.number().int().min(50).max(500).optional(),
  discussionSeconds: z.number().int().min(60).max(180).optional(),
});

router.patch("/:roomCode", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.hostId !== authedReq.userId) { res.status(403).json({ error: "Only the host can update settings" }); return; }
  if (room.status !== "waiting") { res.status(400).json({ error: "Can only update settings before the game starts" }); return; }

  const parsed = UpdateRoomBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid request body" }); return; }

  const updates: Partial<typeof roomsTable.$inferInsert> = {};
  const d = parsed.data;
  if (d.name !== undefined) updates.name = d.name;
  if (d.difficulty !== undefined) updates.difficulty = d.difficulty;
  if (d.maxPlayers !== undefined) updates.maxPlayers = room.gameMode === "duel" ? 2 : Math.max(room.gameMode === "saboteur" ? 3 : 2, d.maxPlayers);
  if (d.totalQuestions !== undefined) updates.totalQuestions = d.totalQuestions;
  if (d.secondsPerQuestion !== undefined) updates.secondsPerQuestion = d.secondsPerQuestion;
  if (d.isPrivate !== undefined) updates.isPrivate = d.isPrivate;
  if (d.category !== undefined) updates.category = d.category || null;
  if (d.subject !== undefined) updates.subject = d.subject;
  if (d.startingHp !== undefined) updates.startingHp = d.startingHp;
  if (d.discussionSeconds !== undefined) updates.discussionSeconds = d.discussionSeconds;

  const [updated] = await db.update(roomsTable).set(updates).where(eq(roomsTable.id, room.id)).returning();
  res.json(await formatRoom(updated));
});

// ─── Start Game ────────────────────────────────────────────────────────────────
router.post("/:roomCode/start", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.hostId !== authedReq.userId) { res.status(403).json({ error: "Only the host can start" }); return; }
  if (room.status !== "waiting") { res.status(400).json({ error: "Room is already started" }); return; }

  const gameMode = room.gameMode ?? "classic";
  const now = new Date();

  if (gameMode === "saboteur") {
    // Check player count
    const players = await db.select().from(roomPlayersTable).where(eq(roomPlayersTable.roomId, room.id));
    if (players.length < 3) { res.status(400).json({ error: "Saboteur mode requires at least 3 players." }); return; }

    // Fetch saboteur-exclusive questions
    let saboteurQs = await db.select({ id: questionsTable.id }).from(questionsTable)
      .where(eq(questionsTable.gameModeRestriction, "saboteur")).orderBy(sql`RANDOM()`).limit(20);

    if (saboteurQs.length < 3) {
      // Fallback: hard questions from general pool
      const notSaboteur = or(isNull(questionsTable.gameModeRestriction), ne(questionsTable.gameModeRestriction, "saboteur"));
      saboteurQs = await db.select({ id: questionsTable.id }).from(questionsTable)
        .where(and(eq(questionsTable.difficulty, "hard"), notSaboteur as any)).orderBy(sql`RANDOM()`).limit(20);
    }
    if (saboteurQs.length < 1) { res.status(400).json({ error: "Not enough questions available. Ask an admin to seed saboteur questions." }); return; }

    const questionIds = saboteurQs.map(q => q.id);
    // Pick random saboteur
    const saboteurPlayer = players[Math.floor(Math.random() * players.length)];

    await db.update(roomsTable).set({
      status: "playing", questionIds, startedAt: now, currentQuestionIndex: 0,
      roundPhase: "discussion", roundPhaseStartedAt: now,
      saboteurUserId: saboteurPlayer.userId,
      saboteurEliminationDone: false,
    }).where(eq(roomsTable.id, room.id));

    await db.update(roomPlayersTable).set({ isSaboteur: false }).where(eq(roomPlayersTable.roomId, room.id));
    await db.update(roomPlayersTable).set({ isSaboteur: true }).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, saboteurPlayer.userId)));

    const [freshRoom] = await db.select().from(roomsTable).where(eq(roomsTable.id, room.id)).limit(1);
    res.json(await formatRoom(freshRoom));
    return;
  }

  // Non-saboteur modes
  const conditions: ReturnType<typeof eq>[] = [];
  if (room.category) conditions.push(eq(questionsTable.category, room.category));
  else if (room.subject && room.subject !== "mixed") conditions.push(eq(questionsTable.subject, room.subject));
  if (room.difficulty !== "mixed") conditions.push(eq(questionsTable.difficulty, room.difficulty));

  // Exclude saboteur-only questions
  const notSaboteur = or(isNull(questionsTable.gameModeRestriction), ne(questionsTable.gameModeRestriction, "saboteur"));
  conditions.push(notSaboteur as any);

  const fetchCount = gameMode === "duel" ? 100 : (room.totalQuestions ?? 10);
  const selectedQuestions = conditions.length > 0
    ? await db.select({ id: questionsTable.id }).from(questionsTable).where(and(...conditions as [any, ...any[]])).orderBy(sql`RANDOM()`).limit(fetchCount)
    : await db.select({ id: questionsTable.id }).from(questionsTable).where(notSaboteur as any).orderBy(sql`RANDOM()`).limit(fetchCount);

  if (selectedQuestions.length < (gameMode === "duel" ? 1 : 3)) {
    res.status(400).json({ error: "Not enough questions available. Try different settings." }); return;
  }

  const questionIds = selectedQuestions.map(q => q.id);
  const initHealth = room.startingHp ?? 500;
  await db.update(roomsTable).set({ status: "playing", questionIds, startedAt: now, currentQuestionIndex: 0, questionStartedAt: now }).where(eq(roomsTable.id, room.id));
  await db.update(roomPlayersTable).set({ health: initHealth }).where(eq(roomPlayersTable.roomId, room.id));

  const [freshRoom] = await db.select().from(roomsTable).where(eq(roomsTable.id, room.id)).limit(1);
  res.json(await formatRoom(freshRoom));
});

// ─── Next Question (non-saboteur) ─────────────────────────────────────────────
router.post("/:roomCode/next", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.hostId !== authedReq.userId) { res.status(403).json({ error: "Only the host can advance" }); return; }
  if (room.status !== "playing") { res.status(400).json({ error: "Game is not in progress" }); return; }

  const nextIndex = room.currentQuestionIndex + 1;
  const totalQuestions = room.questionIds?.length ?? 0;

  if (room.gameMode === "last_standing") {
    const alivePlayers = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.isEliminated, false)));
    if (alivePlayers.length <= 1) {
      await db.update(roomsTable).set({ status: "finished" }).where(eq(roomsTable.id, room.id));
      res.json({ finished: true }); return;
    }
  }

  if (room.gameMode === "duel") {
    const alivePlayers = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.isEliminated, false)));
    if (alivePlayers.length <= 1) {
      await db.update(roomsTable).set({ status: "finished" }).where(eq(roomsTable.id, room.id));
      res.json({ finished: true }); return;
    }
    if (nextIndex >= totalQuestions) {
      const conds: any[] = [];
      if (room.category) conds.push(eq(questionsTable.category, room.category));
      else if (room.subject && room.subject !== "mixed") conds.push(eq(questionsTable.subject, room.subject));
      if (room.difficulty !== "mixed") conds.push(eq(questionsTable.difficulty, room.difficulty));
      const notSab = or(isNull(questionsTable.gameModeRestriction), ne(questionsTable.gameModeRestriction, "saboteur"));
      conds.push(notSab);
      const newQ = conds.length > 0
        ? await db.select({ id: questionsTable.id }).from(questionsTable).where(and(...conds)).orderBy(sql`RANDOM()`).limit(100)
        : await db.select({ id: questionsTable.id }).from(questionsTable).where(notSab as any).orderBy(sql`RANDOM()`).limit(100);
      await db.update(roomsTable).set({ questionIds: newQ.map(q => q.id), currentQuestionIndex: 0, questionStartedAt: new Date() }).where(eq(roomsTable.id, room.id));
      res.json({ finished: false, nextIndex: 0 }); return;
    }
    await db.update(roomsTable).set({ currentQuestionIndex: nextIndex, questionStartedAt: new Date() }).where(eq(roomsTable.id, room.id));
    res.json({ finished: false, nextIndex }); return;
  }

  if (nextIndex >= totalQuestions) {
    await db.update(roomsTable).set({ status: "finished", currentQuestionIndex: nextIndex }).where(eq(roomsTable.id, room.id));
    res.json({ finished: true });
  } else {
    await db.update(roomsTable).set({ currentQuestionIndex: nextIndex, questionStartedAt: new Date() }).where(eq(roomsTable.id, room.id));
    res.json({ finished: false, nextIndex });
  }
});

// ─── Reset Room ───────────────────────────────────────────────────────────────
router.post("/:roomCode/reset", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.hostId !== authedReq.userId) { res.status(403).json({ error: "Only the host can reset" }); return; }

  await db.update(roomsTable).set({
    status: "waiting", questionIds: null, currentQuestionIndex: 0, questionStartedAt: null, startedAt: null,
    saboteurUserId: null, roundPhase: null, roundPhaseStartedAt: null, saboteurEliminationDone: false,
  }).where(eq(roomsTable.id, room.id));

  const initHealth = room.startingHp ?? 500;
  await db.update(roomPlayersTable).set({ score: 0, health: initHealth, isEliminated: false, isSaboteur: false }).where(eq(roomPlayersTable.roomId, room.id));
  await db.delete(roomAnswersTable).where(eq(roomAnswersTable.roomId, room.id));
  await db.delete(roomVotesTable).where(eq(roomVotesTable.roomId, room.id));
  await db.delete(roomChatMessagesTable).where(eq(roomChatMessagesTable.roomId, room.id));

  const [updatedRoom] = await db.select().from(roomsTable).where(eq(roomsTable.id, room.id)).limit(1);
  res.json(await formatRoom(updatedRoom));
});

// ─── Game State ────────────────────────────────────────────────────────────────
router.get("/:roomCode/state", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }

  await db.update(roomPlayersTable).set({ lastSeenAt: new Date() }).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, authedReq.userId)));

  // Host disconnect detection
  if (room.status === "playing") {
    const staleMs = room.gameMode === "saboteur" ? 20000 : 15000;
    const hostStaleThreshold = new Date(Date.now() - staleMs);
    const [hostRecord] = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, room.hostId))).limit(1);
    if (hostRecord && hostRecord.lastSeenAt < hostStaleThreshold) {
      await deleteRoom(room.id);
      res.status(404).json({ error: "Room not found" }); return;
    }
    const staleThreshold = new Date(Date.now() - 45000);
    await db.delete(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), lt(roomPlayersTable.lastSeenAt, staleThreshold), ne(roomPlayersTable.userId, room.hostId)));
  } else if (room.status === "waiting") {
    const hostStaleThreshold = new Date(Date.now() - 30000);
    const [hostRecord] = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, room.hostId))).limit(1);
    if (hostRecord && hostRecord.lastSeenAt < hostStaleThreshold) {
      await deleteRoom(room.id);
      res.status(404).json({ error: "Room not found" }); return;
    }
  }

  let [freshRoom] = await db.select().from(roomsTable).where(eq(roomsTable.id, room.id)).limit(1);
  if (!freshRoom) { res.status(404).json({ error: "Room not found" }); return; }

  const players = await db.select({
    userId: roomPlayersTable.userId,
    score: roomPlayersTable.score,
    health: roomPlayersTable.health,
    isEliminated: roomPlayersTable.isEliminated,
    isSaboteur: roomPlayersTable.isSaboteur,
    username: usersTable.username,
    avatarUrl: usersTable.avatarUrl,
  }).from(roomPlayersTable).innerJoin(usersTable, eq(roomPlayersTable.userId, usersTable.id)).where(eq(roomPlayersTable.roomId, freshRoom.id)).orderBy(desc(roomPlayersTable.score));

  const gameMode = freshRoom.gameMode ?? "classic";
  const secondsPerQuestion = freshRoom.secondsPerQuestion ?? 28;
  const isHost = authedReq.userId === freshRoom.hostId;

  if (freshRoom.status === "waiting" || !freshRoom.startedAt || !freshRoom.questionIds || freshRoom.questionIds.length === 0) {
    res.json({
      status: freshRoom.status, players, questionIndex: 0, finished: false, secondsPerQuestion,
      gameMode, startingHp: freshRoom.startingHp ?? 500, discussionSeconds: freshRoom.discussionSeconds ?? 90,
      isHost,
    });
    return;
  }

  // ─── Saboteur Mode State ──────────────────────────────────────────────────
  if (gameMode === "saboteur") {
    const questionIndex = freshRoom.currentQuestionIndex;
    const totalQs = freshRoom.questionIds.length;
    const safeIndex = Math.min(questionIndex, totalQs - 1);
    const currentQuestionId = freshRoom.questionIds[safeIndex];
    const [currentQuestion] = await db.select().from(questionsTable).where(eq(questionsTable.id, currentQuestionId)).limit(1);

    const iAmSaboteur = authedReq.userId === freshRoom.saboteurUserId;
    const roundPhase = freshRoom.roundPhase ?? "discussion";
    const discussionSeconds = freshRoom.discussionSeconds ?? 90;

    // Chat messages
    const chatMessages = await db.select({
      id: roomChatMessagesTable.id,
      userId: roomChatMessagesTable.userId,
      username: usersTable.username,
      message: roomChatMessagesTable.message,
      isSpectator: roomChatMessagesTable.isSpectator,
      createdAt: roomChatMessagesTable.createdAt,
    }).from(roomChatMessagesTable)
      .innerJoin(usersTable, eq(roomChatMessagesTable.userId, usersTable.id))
      .where(eq(roomChatMessagesTable.roomId, freshRoom.id))
      .orderBy(roomChatMessagesTable.createdAt)
      .limit(100);

    // Votes for this round
    const roundVotes = await db.select().from(roomVotesTable).where(and(eq(roomVotesTable.roomId, freshRoom.id), eq(roomVotesTable.roundIndex, questionIndex)));
    const myVote = roundVotes.find(v => v.voterId === authedReq.userId)?.targetId ?? null;

    // All non-eliminated players vote (including saboteur)
    const allNonEliminated = players.filter(p => !p.isEliminated);
    const totalVoters = allNonEliminated.length;
    const voteCount = roundVotes.length;
    const allVoted = voteCount >= totalVoters && totalVoters > 0;

    // Result phase data
    let voteResults: Record<number, number> | null = null;
    let saboteurCaught: boolean | null = null;
    let revealedSaboteurId: number | null = null;

    if (roundPhase === "result" || freshRoom.status === "finished") {
      voteResults = {};
      for (const vote of roundVotes) {
        voteResults[vote.targetId] = (voteResults[vote.targetId] ?? 0) + 1;
      }
      const votesForSaboteur = voteResults[freshRoom.saboteurUserId ?? -1] ?? 0;
      saboteurCaught = voteCount > 0 && votesForSaboteur > voteCount / 2;
      // Only reveal saboteur identity when caught OR game is fully finished
      revealedSaboteurId = (saboteurCaught || freshRoom.status === "finished") ? freshRoom.saboteurUserId : null;
    }

    const finished = freshRoom.status === "finished";
    const eliminationPending = roundPhase === "result" && saboteurCaught === false && !freshRoom.saboteurEliminationDone && !finished;

    res.json({
      status: finished ? "finished" : freshRoom.status,
      gameMode: "saboteur",
      roundPhase,
      roundPhaseStartedAt: freshRoom.roundPhaseStartedAt?.toISOString() ?? null,
      discussionSeconds,
      votingSeconds: secondsPerQuestion,
      players,
      currentQuestion: currentQuestion ?? null,
      questionIndex,
      iAmSaboteur,
      saboteurUserId: revealedSaboteurId,
      chatMessages: chatMessages.map(m => ({ ...m, createdAt: m.createdAt.toISOString() })),
      myVote,
      voteCount,
      totalVoters,
      allVoted,
      voteResults,
      saboteurCaught,
      saboteurEliminationDone: freshRoom.saboteurEliminationDone,
      eliminationPending,
      finished,
      isHost,
      startingHp: freshRoom.startingHp ?? 500,
    });
    return;
  }

  // ─── Classic/Duel/LastStanding/Confidence State ───────────────────────────
  const questionIndex = freshRoom.currentQuestionIndex;
  const totalQuestions = freshRoom.questionIds.length;
  const finished = freshRoom.status === "finished" || (gameMode !== "duel" && questionIndex >= totalQuestions);

  if (finished && freshRoom.status !== "finished") {
    await db.update(roomsTable).set({ status: "finished" }).where(eq(roomsTable.id, freshRoom.id));
  }

  const safeIndex = Math.min(questionIndex, totalQuestions - 1);
  const currentQuestionId = freshRoom.questionIds[safeIndex];
  const [currentQuestion] = await db.select().from(questionsTable).where(eq(questionsTable.id, currentQuestionId)).limit(1);

  const userAnswers = await db.select().from(roomAnswersTable).where(and(eq(roomAnswersTable.roomId, freshRoom.id), eq(roomAnswersTable.userId, authedReq.userId)));
  const hasAnsweredCurrent = userAnswers.some(a => a.questionIndex === questionIndex);

  const [answeredCountRow] = await db.select({ count: count() }).from(roomAnswersTable).where(and(eq(roomAnswersTable.roomId, freshRoom.id), eq(roomAnswersTable.questionIndex, questionIndex)));
  const answeredCount = answeredCountRow?.count ?? 0;
  const totalPlayers = players.length;

  const timerExpired = freshRoom.questionStartedAt ? Date.now() - freshRoom.questionStartedAt.getTime() > secondsPerQuestion * 1000 : false;
  const waitingForHost = !finished && freshRoom.status === "playing" && (answeredCount >= totalPlayers || timerExpired) && totalPlayers > 0;

  let duelRoundResult: { winnerId: number | null; loserId: number | null; fasterByMs: number; damage: number } | null = null;
  if (gameMode === "duel" && answeredCount >= 2) {
    const roundAnswers = await db.select().from(roomAnswersTable).where(and(eq(roomAnswersTable.roomId, freshRoom.id), eq(roomAnswersTable.questionIndex, questionIndex)));
    if (roundAnswers.length >= 2) {
      const [a, b] = roundAnswers.sort((x, y) => x.answeredAt.getTime() - y.answeredAt.getTime());
      const fasterByMs = Math.abs(b.answeredAt.getTime() - a.answeredAt.getTime());
      if (a.isCorrect && b.isCorrect) duelRoundResult = { winnerId: a.userId, loserId: b.userId, fasterByMs, damage: 50 };
      else if (a.isCorrect && !b.isCorrect) duelRoundResult = { winnerId: a.userId, loserId: b.userId, fasterByMs: 0, damage: 50 };
      else if (!a.isCorrect && b.isCorrect) duelRoundResult = { winnerId: b.userId, loserId: a.userId, fasterByMs: 0, damage: 50 };
      else duelRoundResult = { winnerId: null, loserId: null, fasterByMs: 0, damage: 0 };
    }
  }

  res.json({
    status: finished ? "finished" : freshRoom.status,
    players, questionIndex, totalQuestions,
    currentQuestion: finished ? null : currentQuestion,
    hasAnsweredCurrent, answeredCount, totalPlayers,
    startedAt: freshRoom.startedAt?.toISOString(),
    questionStartedAt: freshRoom.questionStartedAt?.toISOString() ?? null,
    secondsPerQuestion, gameMode, startingHp: freshRoom.startingHp ?? 500,
    finished, waitingForHost, isHost, duelRoundResult,
  });
});

// ─── Submit Answer (non-saboteur) ──────────────────────────────────────────────
const SubmitAnswerBody = z.object({
  questionIndex: z.number().int().min(0),
  questionId: z.number().int(),
  selectedIndex: z.number().int().min(0).max(10),
  confidence: z.number().int().min(1).max(3).optional(),
});

router.post("/:roomCode/answer", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const parsed = SubmitAnswerBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid body" }); return; }

  const { questionIndex, questionId, selectedIndex, confidence } = parsed.data;
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room || room.status !== "playing") { res.status(400).json({ error: "Game is not in progress" }); return; }

  const [existing] = await db.select().from(roomAnswersTable).where(and(eq(roomAnswersTable.roomId, room.id), eq(roomAnswersTable.userId, authedReq.userId), eq(roomAnswersTable.questionIndex, questionIndex))).limit(1);
  if (existing) { res.json({ alreadyAnswered: true, isCorrect: existing.isCorrect, scoreGain: 0 }); return; }

  const [question] = await db.select().from(questionsTable).where(eq(questionsTable.id, questionId)).limit(1);
  if (!question) { res.status(404).json({ error: "Question not found" }); return; }

  const gameMode = room.gameMode ?? "classic";
  const secondsPerQuestion = room.secondsPerQuestion ?? 28;
  const isCorrect = question.correctIndex === selectedIndex;
  let scoreGain = 0;

  if (gameMode === "classic" || gameMode === "last_standing") {
    if (isCorrect && room.questionStartedAt) {
      const elapsed = Date.now() - room.questionStartedAt.getTime();
      const timeBonus = Math.max(0, Math.floor((secondsPerQuestion * 1000 - elapsed) / 1000));
      scoreGain = 100 + timeBonus;
    }
  } else if (gameMode === "confidence") {
    const conf = confidence ?? 1;
    if (isCorrect && room.questionStartedAt) {
      const elapsed = Date.now() - room.questionStartedAt.getTime();
      const timeBonus = Math.max(0, Math.floor((secondsPerQuestion * 1000 - elapsed) / 1000));
      scoreGain = (100 + timeBonus) * conf;
    } else if (!isCorrect) {
      scoreGain = conf === 1 ? -50 : conf === 2 ? -100 : -200;
    }
  } else if (gameMode === "duel") {
    if (isCorrect && room.questionStartedAt) {
      const elapsed = Date.now() - room.questionStartedAt.getTime();
      const timeBonus = Math.max(0, Math.floor((secondsPerQuestion * 1000 - elapsed) / 1000));
      scoreGain = 100 + timeBonus;
    }
  }

  if (scoreGain !== 0) {
    await db.update(roomPlayersTable).set({ score: sql`${roomPlayersTable.score} + ${scoreGain}` }).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, authedReq.userId)));
  }
  if (gameMode === "last_standing" && !isCorrect) {
    await db.update(roomPlayersTable).set({ isEliminated: true }).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, authedReq.userId)));
  }

  await db.insert(roomAnswersTable).values({ roomId: room.id, userId: authedReq.userId, questionId, questionIndex, selectedIndex, isCorrect, confidence: confidence ?? null });

  let duelDamage: { damage: number; loserId: number | null; winnerId: number | null; fasterByMs: number } | null = null;
  if (gameMode === "duel") {
    const roundAnswers = await db.select().from(roomAnswersTable).where(and(eq(roomAnswersTable.roomId, room.id), eq(roomAnswersTable.questionIndex, questionIndex)));
    const duelPlayers = await db.select({ userId: roomPlayersTable.userId, health: roomPlayersTable.health }).from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.isEliminated, false)));
    if (roundAnswers.length >= 2 && duelPlayers.length === 2) {
      const [ansA, ansB] = roundAnswers.sort((x, y) => x.answeredAt.getTime() - y.answeredAt.getTime());
      let loserId: number | null = null;
      let winnerId: number | null = null;
      let fasterByMs = 0;
      if (ansA.isCorrect && ansB.isCorrect) { loserId = ansB.userId; winnerId = ansA.userId; fasterByMs = ansB.answeredAt.getTime() - ansA.answeredAt.getTime(); }
      else if (ansA.isCorrect && !ansB.isCorrect) { loserId = ansB.userId; winnerId = ansA.userId; }
      else if (!ansA.isCorrect && ansB.isCorrect) { loserId = ansA.userId; winnerId = ansB.userId; }
      if (loserId !== null) {
        const loser = duelPlayers.find(p => p.userId === loserId);
        const newHealth = Math.max(0, (loser?.health ?? 500) - 50);
        await db.update(roomPlayersTable).set({ health: newHealth, isEliminated: newHealth <= 0 }).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, loserId)));
        if (newHealth <= 0) await db.update(roomsTable).set({ status: "finished" }).where(eq(roomsTable.id, room.id));
      }
      duelDamage = { damage: loserId ? 50 : 0, loserId, winnerId, fasterByMs };
    }
  }

  res.json({ isCorrect, correctIndex: question.correctIndex, explanation: question.explanation, scoreGain, duelDamage });
});

// ─── Saboteur: Send Chat Message ──────────────────────────────────────────────
router.post("/:roomCode/chat", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const { message } = req.body;

  if (!message || typeof message !== "string") { res.status(400).json({ error: "Message is required" }); return; }
  const trimmed = message.trim();
  if (!trimmed) { res.status(400).json({ error: "Message cannot be empty" }); return; }
  if (trimmed.length > 200) { res.status(400).json({ error: "Message too long (max 200 characters)" }); return; }
  if (hasProfanity(trimmed)) { res.status(400).json({ error: "Message contains inappropriate language" }); return; }

  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.gameMode !== "saboteur") { res.status(400).json({ error: "Chat is only available in Saboteur mode" }); return; }
  if (room.status !== "playing") { res.status(400).json({ error: "Game is not in progress" }); return; }
  if (room.roundPhase !== "discussion") { res.status(400).json({ error: "Chat is only open during the discussion phase" }); return; }

  const [player] = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, authedReq.userId))).limit(1);
  if (!player) { res.status(403).json({ error: "You are not in this room" }); return; }

  // Rate limit: 1 message per 2 seconds
  const recentMsg = await db.select().from(roomChatMessagesTable)
    .where(and(eq(roomChatMessagesTable.roomId, room.id), eq(roomChatMessagesTable.userId, authedReq.userId)))
    .orderBy(desc(roomChatMessagesTable.createdAt)).limit(1);
  if (recentMsg.length > 0 && Date.now() - recentMsg[0].createdAt.getTime() < 2000) {
    res.status(429).json({ error: "Slow down — 1 message per 2 seconds" }); return;
  }

  const [inserted] = await db.insert(roomChatMessagesTable).values({
    roomId: room.id, userId: authedReq.userId,
    message: trimmed, isSpectator: player.isEliminated,
  }).returning();

  const [userRecord] = await db.select({ username: usersTable.username }).from(usersTable).where(eq(usersTable.id, authedReq.userId)).limit(1);
  res.json({ ok: true, message: { ...inserted, username: userRecord?.username ?? "Unknown", createdAt: inserted.createdAt.toISOString() } });
});

// ─── Saboteur: Cast Vote ──────────────────────────────────────────────────────
router.post("/:roomCode/vote", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const { targetId } = req.body;

  if (!targetId || typeof targetId !== "number") { res.status(400).json({ error: "targetId is required" }); return; }

  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.gameMode !== "saboteur") { res.status(400).json({ error: "Voting is only available in Saboteur mode" }); return; }
  if (room.roundPhase !== "voting") { res.status(400).json({ error: "Voting phase has not started" }); return; }

  const [voterPlayer] = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, authedReq.userId))).limit(1);
  if (!voterPlayer) { res.status(403).json({ error: "You are not in this room" }); return; }
  if (voterPlayer.isEliminated) { res.status(400).json({ error: "Eliminated players cannot vote" }); return; }

  if (targetId === authedReq.userId) { res.status(400).json({ error: "You cannot vote for yourself" }); return; }

  const [targetPlayer] = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, targetId))).limit(1);
  if (!targetPlayer || targetPlayer.isEliminated) { res.status(400).json({ error: "Invalid target player" }); return; }

  const questionIndex = room.currentQuestionIndex;
  const [alreadyVoted] = await db.select().from(roomVotesTable).where(and(eq(roomVotesTable.roomId, room.id), eq(roomVotesTable.roundIndex, questionIndex), eq(roomVotesTable.voterId, authedReq.userId))).limit(1);
  if (alreadyVoted) { res.status(400).json({ error: "You have already voted this round" }); return; }

  await db.insert(roomVotesTable).values({ roomId: room.id, roundIndex: questionIndex, voterId: authedReq.userId, targetId });

  // Check if all non-eliminated players voted (including saboteur) → auto-advance to result
  const players = await db.select().from(roomPlayersTable).where(eq(roomPlayersTable.roomId, room.id));
  const allNonEliminated = players.filter(p => !p.isEliminated);
  const roundVotes = await db.select().from(roomVotesTable).where(and(eq(roomVotesTable.roomId, room.id), eq(roomVotesTable.roundIndex, questionIndex)));

  const allVoted = roundVotes.length >= allNonEliminated.length && allNonEliminated.length > 0;
  if (allVoted) {
    // Compute result and advance phase
    const voteCounts: Record<number, number> = {};
    for (const v of roundVotes) { voteCounts[v.targetId] = (voteCounts[v.targetId] ?? 0) + 1; }
    const votesForSaboteur = voteCounts[room.saboteurUserId ?? -1] ?? 0;
    const saboteurCaught = roundVotes.length > 0 && votesForSaboteur > roundVotes.length / 2;

    await db.update(roomsTable).set({ roundPhase: "result", roundPhaseStartedAt: new Date() }).where(eq(roomsTable.id, room.id));
    if (saboteurCaught) {
      await db.update(roomsTable).set({ status: "finished" }).where(eq(roomsTable.id, room.id));
    }
  }

  res.json({ ok: true, allVoted });
});

// ─── Saboteur: Advance Phase ──────────────────────────────────────────────────
router.post("/:roomCode/advance-phase", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();

  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.gameMode !== "saboteur") { res.status(400).json({ error: "Not a saboteur room" }); return; }
  if (room.status !== "playing") { res.status(400).json({ error: "Game not in progress" }); return; }

  const [player] = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, authedReq.userId))).limit(1);
  if (!player) { res.status(403).json({ error: "Not in this room" }); return; }

  const currentPhase = room.roundPhase;

  if (currentPhase === "discussion") {
    await db.update(roomsTable).set({ roundPhase: "voting", roundPhaseStartedAt: new Date() }).where(eq(roomsTable.id, room.id));
    res.json({ ok: true, newPhase: "voting" }); return;
  }

  if (currentPhase === "voting") {
    const questionIndex = room.currentQuestionIndex;
    const roundVotes = await db.select().from(roomVotesTable).where(and(eq(roomVotesTable.roomId, room.id), eq(roomVotesTable.roundIndex, questionIndex)));
    const voteCounts: Record<number, number> = {};
    for (const v of roundVotes) { voteCounts[v.targetId] = (voteCounts[v.targetId] ?? 0) + 1; }
    const votesForSaboteur = voteCounts[room.saboteurUserId ?? -1] ?? 0;
    const saboteurCaught = roundVotes.length > 0 && votesForSaboteur > roundVotes.length / 2;

    await db.update(roomsTable).set({ roundPhase: "result", roundPhaseStartedAt: new Date() }).where(eq(roomsTable.id, room.id));
    if (saboteurCaught) {
      await db.update(roomsTable).set({ status: "finished" }).where(eq(roomsTable.id, room.id));
    }
    res.json({ ok: true, newPhase: "result", saboteurCaught }); return;
  }

  res.status(400).json({ error: `Cannot advance from phase: ${currentPhase}` });
});

// ─── Saboteur: Eliminate Player ───────────────────────────────────────────────
router.post("/:roomCode/saboteur-eliminate", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const { targetId } = req.body;

  if (!targetId || typeof targetId !== "number") { res.status(400).json({ error: "targetId is required" }); return; }

  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.gameMode !== "saboteur") { res.status(400).json({ error: "Not a saboteur room" }); return; }
  if (room.roundPhase !== "result") { res.status(400).json({ error: "Can only eliminate during result phase" }); return; }
  if (room.saboteurUserId !== authedReq.userId) { res.status(403).json({ error: "Only the saboteur can eliminate players" }); return; }
  if (room.saboteurEliminationDone) { res.status(400).json({ error: "You have already eliminated a player this round" }); return; }

  const [targetPlayer] = await db.select().from(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, targetId))).limit(1);
  if (!targetPlayer || targetPlayer.isEliminated || targetPlayer.isSaboteur) { res.status(400).json({ error: "Invalid target" }); return; }

  await db.update(roomPlayersTable).set({ isEliminated: true }).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, targetId)));
  await db.update(roomsTable).set({ saboteurEliminationDone: true }).where(eq(roomsTable.id, room.id));

  // Check win condition
  const allPlayers = await db.select().from(roomPlayersTable).where(eq(roomPlayersTable.roomId, room.id));
  const aliveCrew = allPlayers.filter(p => !p.isEliminated && p.userId !== room.saboteurUserId);
  const gameOver = aliveCrew.length <= 1;

  if (gameOver) {
    await db.update(roomsTable).set({ status: "finished" }).where(eq(roomsTable.id, room.id));
  }

  res.json({ ok: true, gameOver });
});

// ─── Saboteur: Next Round ─────────────────────────────────────────────────────
router.post("/:roomCode/next-round", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();

  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.hostId !== authedReq.userId) { res.status(403).json({ error: "Only the host can advance to the next round" }); return; }
  if (room.gameMode !== "saboteur") { res.status(400).json({ error: "Not a saboteur room" }); return; }
  if (room.roundPhase !== "result") { res.status(400).json({ error: "Must be in result phase to start next round" }); return; }
  if (!room.saboteurEliminationDone) { res.status(400).json({ error: "Saboteur must eliminate a player first" }); return; }

  const nextIndex = room.currentQuestionIndex + 1;
  const totalQs = room.questionIds?.length ?? 0;
  let nextQIndex = nextIndex;
  let newQuestionIds = room.questionIds;

  if (nextIndex >= totalQs) {
    // Reshuffle saboteur questions
    const newQs = await db.select({ id: questionsTable.id }).from(questionsTable)
      .where(eq(questionsTable.gameModeRestriction, "saboteur")).orderBy(sql`RANDOM()`).limit(20);
    if (newQs.length === 0) {
      const notSab = or(isNull(questionsTable.gameModeRestriction), ne(questionsTable.gameModeRestriction, "saboteur"));
      const fallback = await db.select({ id: questionsTable.id }).from(questionsTable)
        .where(and(eq(questionsTable.difficulty, "hard"), notSab as any)).orderBy(sql`RANDOM()`).limit(20);
      newQuestionIds = fallback.map(q => q.id);
    } else {
      newQuestionIds = newQs.map(q => q.id);
    }
    nextQIndex = 0;
  }

  await db.update(roomsTable).set({
    currentQuestionIndex: nextQIndex,
    questionIds: newQuestionIds,
    roundPhase: "discussion",
    roundPhaseStartedAt: new Date(),
    saboteurEliminationDone: false,
  }).where(eq(roomsTable.id, room.id));

  res.json({ ok: true, nextRound: nextQIndex });
});

// ─── Kick Player (host only) ─────────────────────────────────────────────────
router.post("/:roomCode/kick/:userId", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const targetUserId = parseInt(req.params.userId);
  if (isNaN(targetUserId)) { res.status(400).json({ error: "Invalid userId" }); return; }

  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }
  if (room.hostId !== authedReq.userId) { res.status(403).json({ error: "Only the host can kick players" }); return; }
  if (targetUserId === authedReq.userId) { res.status(400).json({ error: "Cannot kick yourself" }); return; }

  await db.delete(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, targetUserId)));
  res.json({ ok: true });
});

// ─── Leave Room ───────────────────────────────────────────────────────────────
router.delete("/:roomCode/leave", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const roomCode = req.params.roomCode?.toUpperCase();
  const [room] = await db.select().from(roomsTable).where(eq(roomsTable.code, roomCode)).limit(1);
  if (!room) { res.status(404).json({ error: "Room not found" }); return; }

  if (room.hostId === authedReq.userId) {
    await deleteRoom(room.id);
    res.json({ ok: true, deleted: true }); return;
  }

  await db.delete(roomPlayersTable).where(and(eq(roomPlayersTable.roomId, room.id), eq(roomPlayersTable.userId, authedReq.userId)));
  const [remaining] = await db.select({ count: count() }).from(roomPlayersTable).where(eq(roomPlayersTable.roomId, room.id));
  if ((remaining?.count ?? 0) === 0) await deleteRoom(room.id);

  res.json({ ok: true });
});

export default router;
