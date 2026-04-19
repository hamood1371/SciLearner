import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { db, usersTable, passwordResetTokensTable } from "@workspace/db";
import { eq, and, gt } from "drizzle-orm";
import { RegisterBody, LoginBody } from "@workspace/api-zod";
import { signToken } from "../lib/auth";
import { requireAuth } from "../middlewares/requireAuth";
import { sendPasswordResetEmail } from "../lib/email";

const router = Router();

const APP_BASE_URL = process.env.APP_BASE_URL || process.env.REPLIT_DEV_DOMAIN
  ? `https://${process.env.REPLIT_DEV_DOMAIN}`
  : "http://localhost:23875";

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

router.post("/register", async (req, res) => {
  const parsed = RegisterBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { username, email, password } = parsed.data;

  const [existing] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (existing) {
    res.status(409).json({ error: "Email already registered" });
    return;
  }

  const [existingUsername] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.username, username))
    .limit(1);

  if (existingUsername) {
    res.status(409).json({ error: "Username already taken" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const [user] = await db
    .insert(usersTable)
    .values({ username, email, passwordHash })
    .returning();

  const token = signToken(user.id);

  res.status(201).json({ user: formatUser(user), token });
});

router.post("/login", async (req, res) => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { email, password } = parsed.data;

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  if (!user) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }

  const token = signToken(user.id);
  res.json({ user: formatUser(user), token });
});

router.post("/logout", (_req, res) => {
  res.json({ success: true });
});

router.get("/me", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, authedReq.userId))
    .limit(1);

  if (!user) {
    res.status(401).json({ error: "User not found" });
    return;
  }

  res.json(formatUser(user));
});

// ─── Password Reset ───────────────────────────────────────────────────────────

router.post("/forgot-password", async (req, res) => {
  const { email } = req.body as { email?: string };
  if (!email || typeof email !== "string") {
    res.status(400).json({ error: "Email is required" });
    return;
  }

  const isDev = process.env.NODE_ENV !== "production";

  try {
    const [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, email.toLowerCase().trim()))
      .limit(1);

    if (!user) {
      // Don't leak whether email exists — still return success
      res.json({ success: true });
      return;
    }

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await db.insert(passwordResetTokensTable).values({
      userId: user.id,
      token,
      expiresAt,
    });

    const resetUrl = `${APP_BASE_URL}/reset-password?token=${token}`;

    // Always log the reset link to the server console for debugging
    console.log(`\n=== PASSWORD RESET LINK (for ${user.email}) ===\n${resetUrl}\n${"=".repeat(60)}\n`);

    let emailSent = false;
    try {
      await sendPasswordResetEmail({ to: user.email, username: user.username, resetUrl });
      emailSent = true;
    } catch (emailErr: any) {
      console.error("Email send failed:", emailErr?.message ?? emailErr);
    }

    if (isDev && !emailSent) {
      // In dev mode with no working email, return the reset link directly
      res.json({ success: true, devResetUrl: resetUrl });
    } else {
      res.json({ success: true });
    }
  } catch (err) {
    console.error("Forgot-password error:", err);
    res.json({ success: true }); // never reveal server errors
  }
});

router.get("/verify-reset-token", async (req, res) => {
  const { token } = req.query as { token?: string };
  if (!token) {
    res.status(400).json({ error: "Token is required" });
    return;
  }

  const [record] = await db
    .select()
    .from(passwordResetTokensTable)
    .where(
      and(
        eq(passwordResetTokensTable.token, token),
        eq(passwordResetTokensTable.used, false),
        gt(passwordResetTokensTable.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!record) {
    res.status(400).json({ error: "Token is invalid or expired" });
    return;
  }

  res.json({ valid: true });
});

router.post("/reset-password", async (req, res) => {
  const { token, newPassword } = req.body as { token?: string; newPassword?: string };

  if (!token || !newPassword) {
    res.status(400).json({ error: "Token and new password are required" });
    return;
  }

  if (newPassword.length < 8) {
    res.status(400).json({ error: "Password must be at least 8 characters" });
    return;
  }

  const [record] = await db
    .select()
    .from(passwordResetTokensTable)
    .where(
      and(
        eq(passwordResetTokensTable.token, token),
        eq(passwordResetTokensTable.used, false),
        gt(passwordResetTokensTable.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!record) {
    res.status(400).json({ error: "Reset link is invalid or has expired" });
    return;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);

  await Promise.all([
    db
      .update(usersTable)
      .set({ passwordHash })
      .where(eq(usersTable.id, record.userId)),
    db
      .update(passwordResetTokensTable)
      .set({ used: true })
      .where(eq(passwordResetTokensTable.id, record.id)),
  ]);

  res.json({ success: true });
});

export default router;
