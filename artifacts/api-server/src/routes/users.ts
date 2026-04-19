import { Router } from "express";
import { db, usersTable, quizResultsTable } from "@workspace/db";
import { eq, sum, count } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { UpdateProfileBody, UploadAvatarBody } from "@workspace/api-zod";

const router = Router();

function formatUser(user: typeof usersTable.$inferSelect) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    avatarUrl: user.avatarUrl,
    totalScore: user.totalScore,
    gamesPlayed: user.gamesPlayed,
    createdAt: user.createdAt.toISOString(),
  };
}

router.put("/profile", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const parsed = UpdateProfileBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const [user] = await db
    .update(usersTable)
    .set({ username: parsed.data.username })
    .where(eq(usersTable.id, authedReq.userId))
    .returning();

  res.json(formatUser(user));
});

router.post("/avatar", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const parsed = UploadAvatarBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { imageData, mimeType } = parsed.data;
  const avatarUrl = `data:${mimeType};base64,${imageData}`;

  await db
    .update(usersTable)
    .set({ avatarUrl })
    .where(eq(usersTable.id, authedReq.userId));

  res.json({ avatarUrl });
});

router.get("/stats", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, authedReq.userId))
    .limit(1);

  const allResults = await db
    .select()
    .from(quizResultsTable)
    .where(eq(quizResultsTable.userId, authedReq.userId));

  const totalAnswers = allResults.reduce((sum, r) => sum + (r.total as number), 0);
  const correctAnswers = allResults.reduce((sum, r) => sum + (r.correct as number), 0);
  const accuracyPercent = totalAnswers > 0 ? (correctAnswers / totalAnswers) * 100 : 0;

  const subjectScores: Record<string, number> = {};
  for (const r of allResults) {
    subjectScores[r.subject] = (subjectScores[r.subject] ?? 0) + (r.score as number);
  }

  const bestSubject =
    Object.keys(subjectScores).length > 0
      ? Object.entries(subjectScores).sort((a, b) => b[1] - a[1])[0][0]
      : null;

  res.json({
    totalScore: user.totalScore,
    gamesPlayed: user.gamesPlayed,
    correctAnswers,
    totalAnswers,
    accuracyPercent: Math.round(accuracyPercent * 10) / 10,
    bestSubject,
    multiplayerWins: 0,
  });
});

export default router;
