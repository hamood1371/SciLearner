import { Router } from "express";
import { db, usersTable, conversationsTable, conversationParticipantsTable, messagesTable } from "@workspace/db";
import { eq, and, inArray, desc, lt } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

function displayId(id: number): string {
  return String(id).padStart(8, "0");
}

// Get all conversations for the current user
router.get("/", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;

  const participations = await db
    .select({ conversationId: conversationParticipantsTable.conversationId })
    .from(conversationParticipantsTable)
    .where(eq(conversationParticipantsTable.userId, userId));

  if (participations.length === 0) { res.json([]); return; }

  const convIds = participations.map(p => p.conversationId);
  const conversations = await db.select().from(conversationsTable).where(inArray(conversationsTable.id, convIds));

  const result = await Promise.all(conversations.map(async (conv) => {
    const participants = await db
      .select({ id: usersTable.id, username: usersTable.username, avatarUrl: usersTable.avatarUrl })
      .from(conversationParticipantsTable)
      .innerJoin(usersTable, eq(usersTable.id, conversationParticipantsTable.userId))
      .where(eq(conversationParticipantsTable.conversationId, conv.id));

    const [lastMsg] = await db
      .select({ content: messagesTable.content, senderId: messagesTable.senderId, createdAt: messagesTable.createdAt })
      .from(messagesTable)
      .where(eq(messagesTable.conversationId, conv.id))
      .orderBy(desc(messagesTable.createdAt))
      .limit(1);

    const otherParticipant = conv.type === "direct" ? participants.find(p => p.id !== userId) : null;
    const name = conv.type === "direct"
      ? otherParticipant?.username ?? "Unknown"
      : conv.name ?? "Group Chat";

    const senderUsername = lastMsg
      ? (participants.find(p => p.id === lastMsg.senderId)?.username ?? "Someone")
      : null;

    return {
      id: conv.id,
      type: conv.type,
      name,
      avatarUrl: conv.avatarUrl ?? null,
      createdBy: conv.createdBy,
      otherUserId: otherParticipant?.id ?? null,
      participants: participants.map(p => ({ ...p, displayId: displayId(p.id) })),
      lastMessage: lastMsg
        ? { content: lastMsg.content, senderId: lastMsg.senderId, senderUsername, createdAt: lastMsg.createdAt.toISOString() }
        : null,
      createdAt: conv.createdAt.toISOString(),
    };
  }));

  result.sort((a, b) => {
    const ta = a.lastMessage?.createdAt ?? a.createdAt;
    const tb = b.lastMessage?.createdAt ?? b.createdAt;
    return tb.localeCompare(ta);
  });

  res.json(result);
});

// Create a conversation (DM or group)
router.post("/", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const { type, participantIds, name } = req.body;

  if (!type || !["direct", "group"].includes(type) || !Array.isArray(participantIds) || participantIds.length === 0) {
    res.status(400).json({ error: "Invalid request" }); return;
  }

  const allParticipantIds: number[] = [...new Set([userId, ...participantIds.map(Number)])];

  if (type === "direct" && allParticipantIds.length !== 2) {
    res.status(400).json({ error: "Direct conversations require exactly one other participant" }); return;
  }
  if (type === "group" && !name?.trim()) {
    res.status(400).json({ error: "Group conversations require a name" }); return;
  }

  if (type === "direct") {
    const otherId = allParticipantIds.find(id => id !== userId)!;
    const myConvs = await db
      .select({ conversationId: conversationParticipantsTable.conversationId })
      .from(conversationParticipantsTable)
      .where(eq(conversationParticipantsTable.userId, userId));
    for (const { conversationId } of myConvs) {
      const [conv] = await db.select().from(conversationsTable).where(and(eq(conversationsTable.id, conversationId), eq(conversationsTable.type, "direct"))).limit(1);
      if (!conv) continue;
      const participants = await db.select({ userId: conversationParticipantsTable.userId }).from(conversationParticipantsTable).where(eq(conversationParticipantsTable.conversationId, conv.id));
      const ids = participants.map(p => p.userId);
      if (ids.includes(otherId) && ids.length === 2) {
        res.json({ id: conv.id, type: conv.type, name: null, createdAt: conv.createdAt.toISOString() }); return;
      }
    }
  }

  const [conv] = await db
    .insert(conversationsTable)
    .values({ type, name: type === "group" ? name.trim() : null, createdBy: userId })
    .returning();

  await db.insert(conversationParticipantsTable).values(
    allParticipantIds.map(uid => ({ conversationId: conv.id, userId: uid }))
  );

  res.status(201).json({ id: conv.id, type: conv.type, name: conv.name, createdAt: conv.createdAt.toISOString() });
});

// Update group (name or avatarUrl) — admin only
router.patch("/:conversationId", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const convId = parseInt(req.params.conversationId, 10);
  const { name, avatarUrl } = req.body;

  const [conv] = await db.select().from(conversationsTable).where(eq(conversationsTable.id, convId)).limit(1);
  if (!conv || conv.type !== "group") { res.status(404).json({ error: "Group not found" }); return; }
  if (conv.createdBy !== userId) { res.status(403).json({ error: "Only the group admin can do this" }); return; }

  const updates: Record<string, unknown> = {};
  if (typeof name === "string" && name.trim()) updates.name = name.trim();
  if (typeof avatarUrl === "string") updates.avatarUrl = avatarUrl || null;

  const [updated] = await db.update(conversationsTable).set(updates).where(eq(conversationsTable.id, convId)).returning();
  res.json({ id: updated.id, name: updated.name, avatarUrl: updated.avatarUrl });
});

// Leave a conversation
router.post("/:conversationId/leave", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const convId = parseInt(req.params.conversationId, 10);

  await db
    .delete(conversationParticipantsTable)
    .where(and(eq(conversationParticipantsTable.conversationId, convId), eq(conversationParticipantsTable.userId, userId)));

  // If group is now empty, delete it
  const remaining = await db
    .select({ userId: conversationParticipantsTable.userId })
    .from(conversationParticipantsTable)
    .where(eq(conversationParticipantsTable.conversationId, convId));
  if (remaining.length === 0) {
    await db.delete(conversationsTable).where(eq(conversationsTable.id, convId));
  }

  res.json({ success: true });
});

// Kick a participant (admin only)
router.delete("/:conversationId/participants/:targetUserId", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const convId = parseInt(req.params.conversationId, 10);
  const targetUserId = parseInt(req.params.targetUserId, 10);

  const [conv] = await db.select().from(conversationsTable).where(eq(conversationsTable.id, convId)).limit(1);
  if (!conv || conv.type !== "group") { res.status(404).json({ error: "Group not found" }); return; }
  if (conv.createdBy !== userId) { res.status(403).json({ error: "Only the group admin can kick members" }); return; }
  if (targetUserId === userId) { res.status(400).json({ error: "Admin cannot kick themselves" }); return; }

  await db
    .delete(conversationParticipantsTable)
    .where(and(eq(conversationParticipantsTable.conversationId, convId), eq(conversationParticipantsTable.userId, targetUserId)));

  res.json({ success: true });
});

// Get messages for a conversation (supports ?before=<messageId> for pagination)
router.get("/:conversationId/messages", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const convId = parseInt(req.params.conversationId, 10);
  const beforeId = req.query.before ? parseInt(req.query.before as string, 10) : undefined;
  const PAGE = 50;

  const [participant] = await db
    .select()
    .from(conversationParticipantsTable)
    .where(and(eq(conversationParticipantsTable.conversationId, convId), eq(conversationParticipantsTable.userId, userId)))
    .limit(1);
  if (!participant) { res.status(403).json({ error: "Not a participant" }); return; }

  const whereClause = beforeId
    ? and(eq(messagesTable.conversationId, convId), lt(messagesTable.id, beforeId))
    : eq(messagesTable.conversationId, convId);

  const rows = await db
    .select({
      id: messagesTable.id,
      content: messagesTable.content,
      senderId: messagesTable.senderId,
      senderUsername: usersTable.username,
      senderAvatar: usersTable.avatarUrl,
      editedAt: messagesTable.editedAt,
      createdAt: messagesTable.createdAt,
    })
    .from(messagesTable)
    .innerJoin(usersTable, eq(usersTable.id, messagesTable.senderId))
    .where(whereClause)
    .orderBy(desc(messagesTable.createdAt))
    .limit(PAGE + 1);

  const hasMore = rows.length > PAGE;
  const messages = (hasMore ? rows.slice(0, PAGE) : rows).reverse();

  res.json({
    messages: messages.map(m => ({
      ...m,
      editedAt: m.editedAt ? m.editedAt.toISOString() : null,
      createdAt: m.createdAt.toISOString(),
    })),
    hasMore,
  });
});

// Send a message
router.post("/:conversationId/messages", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const convId = parseInt(req.params.conversationId, 10);
  const { content } = req.body;

  if (!content?.trim()) { res.status(400).json({ error: "Message content required" }); return; }

  const [participant] = await db
    .select()
    .from(conversationParticipantsTable)
    .where(and(eq(conversationParticipantsTable.conversationId, convId), eq(conversationParticipantsTable.userId, userId)))
    .limit(1);
  if (!participant) { res.status(403).json({ error: "Not a participant" }); return; }

  const [msg] = await db
    .insert(messagesTable)
    .values({ conversationId: convId, senderId: userId, content: content.trim() })
    .returning();

  const [sender] = await db
    .select({ username: usersTable.username, avatarUrl: usersTable.avatarUrl })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .limit(1);

  res.status(201).json({
    id: msg.id,
    content: msg.content,
    senderId: msg.senderId,
    senderUsername: sender?.username ?? "Unknown",
    senderAvatar: sender?.avatarUrl ?? null,
    editedAt: null,
    createdAt: msg.createdAt.toISOString(),
  });
});

// Edit a message (own messages only)
router.patch("/:conversationId/messages/:messageId", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const convId = parseInt(req.params.conversationId, 10);
  const msgId = parseInt(req.params.messageId, 10);
  const { content } = req.body;

  if (!content?.trim()) { res.status(400).json({ error: "Content required" }); return; }

  const [msg] = await db
    .select()
    .from(messagesTable)
    .where(and(eq(messagesTable.id, msgId), eq(messagesTable.conversationId, convId), eq(messagesTable.senderId, userId)))
    .limit(1);
  if (!msg) { res.status(404).json({ error: "Message not found or not yours" }); return; }

  const [updated] = await db
    .update(messagesTable)
    .set({ content: content.trim(), editedAt: new Date() })
    .where(eq(messagesTable.id, msgId))
    .returning();

  res.json({ id: updated.id, content: updated.content, editedAt: updated.editedAt?.toISOString() ?? null });
});

// Delete a message (own messages, or admin deletes any in their group)
router.delete("/:conversationId/messages/:messageId", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const convId = parseInt(req.params.conversationId, 10);
  const msgId = parseInt(req.params.messageId, 10);

  const [msg] = await db
    .select()
    .from(messagesTable)
    .where(and(eq(messagesTable.id, msgId), eq(messagesTable.conversationId, convId)))
    .limit(1);
  if (!msg) { res.status(404).json({ error: "Message not found" }); return; }

  // Allow if own message OR if user is the group admin
  const isOwn = msg.senderId === userId;
  if (!isOwn) {
    const [conv] = await db.select().from(conversationsTable).where(eq(conversationsTable.id, convId)).limit(1);
    if (!conv || conv.createdBy !== userId) {
      res.status(403).json({ error: "Not allowed" }); return;
    }
  }

  await db.delete(messagesTable).where(eq(messagesTable.id, msgId));
  res.json({ success: true });
});

export default router;
