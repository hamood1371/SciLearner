import { Router } from "express";
import { db, usersTable, friendshipsTable } from "@workspace/db";
import { eq, or, and, inArray } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

function displayId(id: number): string {
  return String(id).padStart(8, "0");
}

function formatUser(u: { id: number; username: string; avatarUrl: string | null }) {
  return { ...u, displayId: displayId(u.id) };
}

// Find user by 8-digit display ID
router.get("/find", requireAuth, async (req, res) => {
  const raw = String(req.query.displayId || "").trim();
  const numericId = parseInt(raw, 10);
  if (!raw || isNaN(numericId)) {
    res.status(400).json({ error: "Invalid display ID" });
    return;
  }
  const [user] = await db
    .select({ id: usersTable.id, username: usersTable.username, avatarUrl: usersTable.avatarUrl })
    .from(usersTable)
    .where(eq(usersTable.id, numericId))
    .limit(1);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.json(formatUser(user));
});

// List friends and pending requests
router.get("/", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;

  const rows = await db
    .select({
      id: friendshipsTable.id,
      requesterId: friendshipsTable.requesterId,
      addresseeId: friendshipsTable.addresseeId,
      status: friendshipsTable.status,
      requesterNickname: friendshipsTable.requesterNickname,
      addresseeNickname: friendshipsTable.addresseeNickname,
      createdAt: friendshipsTable.createdAt,
    })
    .from(friendshipsTable)
    .where(
      or(
        eq(friendshipsTable.requesterId, userId),
        eq(friendshipsTable.addresseeId, userId),
      ),
    );

  const userIds = [...new Set(rows.flatMap(r => [r.requesterId, r.addresseeId]).filter(id => id !== userId))];

  const users = userIds.length > 0
    ? await db
        .select({ id: usersTable.id, username: usersTable.username, avatarUrl: usersTable.avatarUrl })
        .from(usersTable)
        .where(inArray(usersTable.id, userIds))
    : [];

  const userMap = Object.fromEntries(users.map(u => [u.id, u]));

  const result = rows.map(r => {
    const isRequester = r.requesterId === userId;
    const otherId = isRequester ? r.addresseeId : r.requesterId;
    const other = userMap[otherId];
    // The current user's nickname for the other person
    const nickname = isRequester ? r.requesterNickname : r.addresseeNickname;
    return {
      friendshipId: r.id,
      status: r.status,
      isRequester,
      user: other ? formatUser(other) : null,
      nickname: nickname ?? null,
      createdAt: r.createdAt.toISOString(),
    };
  });

  res.json(result);
});

// Set or clear nickname for a friend
router.patch("/:friendshipId/nickname", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const friendshipId = parseInt(req.params.friendshipId, 10);
  const { nickname } = req.body;

  const [friendship] = await db
    .select()
    .from(friendshipsTable)
    .where(
      and(
        eq(friendshipsTable.id, friendshipId),
        or(eq(friendshipsTable.requesterId, userId), eq(friendshipsTable.addresseeId, userId)),
      ),
    )
    .limit(1);

  if (!friendship) { res.status(404).json({ error: "Friendship not found" }); return; }

  const isRequester = friendship.requesterId === userId;
  const sanitized = nickname?.trim() || null;

  await db
    .update(friendshipsTable)
    .set(isRequester ? { requesterNickname: sanitized } : { addresseeNickname: sanitized })
    .where(eq(friendshipsTable.id, friendshipId));

  res.json({ success: true, nickname: sanitized });
});

// Send friend request
router.post("/request", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const { displayId: targetDisplayId } = req.body;

  const numericId = parseInt(String(targetDisplayId || ""), 10);
  if (!targetDisplayId || isNaN(numericId)) {
    res.status(400).json({ error: "Invalid display ID" });
    return;
  }
  if (numericId === userId) {
    res.status(400).json({ error: "You cannot add yourself" });
    return;
  }

  const [target] = await db
    .select({ id: usersTable.id, username: usersTable.username, avatarUrl: usersTable.avatarUrl })
    .from(usersTable)
    .where(eq(usersTable.id, numericId))
    .limit(1);

  if (!target) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  // Check if friendship already exists
  const [existing] = await db
    .select()
    .from(friendshipsTable)
    .where(
      or(
        and(eq(friendshipsTable.requesterId, userId), eq(friendshipsTable.addresseeId, target.id)),
        and(eq(friendshipsTable.requesterId, target.id), eq(friendshipsTable.addresseeId, userId)),
      ),
    )
    .limit(1);

  if (existing) {
    if (existing.status === "accepted") res.status(409).json({ error: "Already friends" });
    else if (existing.status === "pending") res.status(409).json({ error: "Request already sent" });
    else res.status(409).json({ error: "Friendship already exists" });
    return;
  }

  const [friendship] = await db
    .insert(friendshipsTable)
    .values({ requesterId: userId, addresseeId: target.id, status: "pending" })
    .returning();

  res.status(201).json({
    friendshipId: friendship.id,
    status: friendship.status,
    isRequester: true,
    user: formatUser(target),
    createdAt: friendship.createdAt.toISOString(),
  });
});

// Accept friend request
router.post("/:friendshipId/accept", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const friendshipId = parseInt(req.params.friendshipId, 10);

  const [friendship] = await db
    .select()
    .from(friendshipsTable)
    .where(and(eq(friendshipsTable.id, friendshipId), eq(friendshipsTable.addresseeId, userId)))
    .limit(1);

  if (!friendship) {
    res.status(404).json({ error: "Request not found" });
    return;
  }
  if (friendship.status !== "pending") {
    res.status(400).json({ error: "Request is not pending" });
    return;
  }

  await db.update(friendshipsTable).set({ status: "accepted", updatedAt: new Date() }).where(eq(friendshipsTable.id, friendshipId));
  res.json({ success: true });
});

// Remove friend or reject request
router.delete("/:friendshipId", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const userId = authedReq.userId;
  const friendshipId = parseInt(req.params.friendshipId, 10);

  await db
    .delete(friendshipsTable)
    .where(
      and(
        eq(friendshipsTable.id, friendshipId),
        or(eq(friendshipsTable.requesterId, userId), eq(friendshipsTable.addresseeId, userId)),
      ),
    );

  res.json({ success: true });
});

export default router;
