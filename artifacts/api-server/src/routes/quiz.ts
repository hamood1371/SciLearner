import { Router } from "express";
import { db, questionsTable, quizResultsTable, usersTable, categoriesTable } from "@workspace/db";
import { eq, and, sql, desc, inArray, count, isNull, or, ne } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { SubmitQuizBody, GetLeaderboardQueryParams } from "@workspace/api-zod";
import { z } from "zod";

const router = Router();

const ADMIN_IDS = [1, 2];

async function isAdmin(userId: number): Promise<boolean> {
  return ADMIN_IDS.includes(userId);
}

// Filter to exclude saboteur-only questions from public / solo quiz endpoints
const notSaboteurOnly = or(isNull(questionsTable.gameModeRestriction), ne(questionsTable.gameModeRestriction, "saboteur"));

router.get("/questions", async (req, res) => {
  const { subject, difficulty, category, limit: limitStr } = req.query as Record<string, string>;
  const limit = Math.min(parseInt(limitStr ?? "10") || 10, 50);

  const conditions: ReturnType<typeof eq>[] = [notSaboteurOnly as ReturnType<typeof eq>];
  if (category && category !== "mixed") {
    conditions.push(eq(questionsTable.category, category));
  } else if (subject && subject !== "mixed") {
    conditions.push(eq(questionsTable.subject, subject));
  }
  if (difficulty && difficulty !== "mixed") {
    conditions.push(eq(questionsTable.difficulty, difficulty));
  }

  const results = await db.select().from(questionsTable)
    .where(and(...conditions as [any, ...any[]]))
    .orderBy(sql`RANDOM()`)
    .limit(limit);

  res.json(results);
});

router.get("/categories", async (_req, res) => {
  const cats = await db.select().from(categoriesTable).orderBy(categoriesTable.subject, categoriesTable.name);
  res.json(cats);
});

router.get("/count", async (req, res) => {
  const { subject, difficulty, category } = req.query as Record<string, string>;

  const conditions: ReturnType<typeof eq>[] = [notSaboteurOnly as ReturnType<typeof eq>];
  if (category && category !== "mixed") {
    conditions.push(eq(questionsTable.category, category));
  } else if (subject && subject !== "mixed") {
    conditions.push(eq(questionsTable.subject, subject));
  }
  if (difficulty && difficulty !== "mixed") {
    conditions.push(eq(questionsTable.difficulty, difficulty));
  }

  const [row] = await db.select({ count: count() }).from(questionsTable)
    .where(and(...conditions as [any, ...any[]]));

  res.json({ count: row?.count ?? 0 });
});

router.post("/submit", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const parsed = SubmitQuizBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { answers, subject } = parsed.data;
  const questionIds = answers.map((a) => a.questionId);
  const questions = await db.select().from(questionsTable).where(inArray(questionsTable.id, questionIds));
  const qMap = new Map(questions.map((q) => [q.id, q]));

  const answersDetail = answers.map((a) => {
    const q = qMap.get(a.questionId);
    const correct = q ? q.correctIndex === a.selectedIndex : false;
    return { questionId: a.questionId, correct, correctIndex: q?.correctIndex ?? 0, selectedIndex: a.selectedIndex };
  });

  const correctCount = answersDetail.filter((a) => a.correct).length;
  const score = correctCount * 10;

  await db.insert(quizResultsTable).values({ userId: authedReq.userId, subject, score, correct: correctCount, total: answers.length, answersDetail });
  await db.update(usersTable).set({
    totalScore: sql`${usersTable.totalScore} + ${score}`,
    gamesPlayed: sql`${usersTable.gamesPlayed} + 1`,
  }).where(eq(usersTable.id, authedReq.userId));

  res.json({ score, correct: correctCount, total: answers.length, percentCorrect: Math.round((correctCount / answers.length) * 100), answersDetail });
});

router.get("/leaderboard", async (req, res) => {
  const parsed = GetLeaderboardQueryParams.safeParse(req.query);
  const limit = parsed.success ? (parsed.data.limit ?? 50) : 50;
  const subject = parsed.success ? parsed.data.subject : undefined;

  if (subject && subject !== "mixed") {
    const rows = await db.select({
      userId: quizResultsTable.userId,
      score: sql<number>`cast(sum(${quizResultsTable.score}) as int)`,
      gamesPlayed: sql<number>`cast(count(*) as int)`,
    }).from(quizResultsTable).where(eq(quizResultsTable.subject, subject))
      .groupBy(quizResultsTable.userId).orderBy(desc(sql`sum(${quizResultsTable.score})`)).limit(limit);

    if (rows.length === 0) { res.json([]); return; }
    const userIds = rows.map(r => r.userId);
    const userRecords = await db.select({ id: usersTable.id, username: usersTable.username, avatarUrl: usersTable.avatarUrl })
      .from(usersTable).where(inArray(usersTable.id, userIds));
    const userMap = Object.fromEntries(userRecords.map(u => [u.id, u]));
    res.json(rows.map((r, i) => ({ rank: i + 1, userId: r.userId, username: userMap[r.userId]?.username ?? "Unknown", avatarUrl: userMap[r.userId]?.avatarUrl ?? null, score: r.score, gamesPlayed: r.gamesPlayed })));
    return;
  }

  if (subject === "mixed") {
    const rows = await db.select({
      userId: quizResultsTable.userId,
      score: sql<number>`cast(sum(${quizResultsTable.score}) as int)`,
      gamesPlayed: sql<number>`cast(count(*) as int)`,
    }).from(quizResultsTable).groupBy(quizResultsTable.userId).orderBy(desc(sql`sum(${quizResultsTable.score})`)).limit(limit);

    if (rows.length === 0) { res.json([]); return; }
    const userIds = rows.map(r => r.userId);
    const userRecords = await db.select({ id: usersTable.id, username: usersTable.username, avatarUrl: usersTable.avatarUrl })
      .from(usersTable).where(inArray(usersTable.id, userIds));
    const userMap = Object.fromEntries(userRecords.map(u => [u.id, u]));
    res.json(rows.map((r, i) => ({ rank: i + 1, userId: r.userId, username: userMap[r.userId]?.username ?? "Unknown", avatarUrl: userMap[r.userId]?.avatarUrl ?? null, score: r.score, gamesPlayed: r.gamesPlayed })));
    return;
  }

  const users = await db.select().from(usersTable).orderBy(desc(usersTable.totalScore)).limit(limit);
  res.json(users.map((u, i) => ({ rank: i + 1, userId: u.id, username: u.username, avatarUrl: u.avatarUrl ?? null, score: u.totalScore, gamesPlayed: u.gamesPlayed })));
});

// ─── ADMIN ENDPOINTS ─────────────────────────────────────────────────────────

const QuestionBody = z.object({
  subject: z.enum(["physics", "biology", "chemistry"]),
  category: z.string().min(1).max(100).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]),
  questionText: z.string().min(5).max(2000),
  options: z.array(z.string().min(1).max(500)).length(4),
  correctIndex: z.number().int().min(0).max(3),
  explanation: z.string().max(1000).optional(),
  gameModeRestriction: z.string().nullable().optional(),
});

const CategoryBody = z.object({
  name: z.string().min(1).max(100),
  subject: z.enum(["physics", "biology", "chemistry"]),
});

router.get("/admin/categories", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  if (!(await isAdmin(authedReq.userId))) { res.status(403).json({ error: "Admin only" }); return; }
  const cats = await db.select().from(categoriesTable).orderBy(categoriesTable.subject, categoriesTable.name);
  res.json(cats);
});

router.post("/admin/categories", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  if (!(await isAdmin(authedReq.userId))) { res.status(403).json({ error: "Admin only" }); return; }
  const parsed = CategoryBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid data", details: parsed.error.flatten() }); return; }
  try {
    const [cat] = await db.insert(categoriesTable).values(parsed.data).returning();
    res.status(201).json(cat);
  } catch { res.status(409).json({ error: "Category already exists" }); }
});

router.delete("/admin/categories/:id", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  if (!(await isAdmin(authedReq.userId))) { res.status(403).json({ error: "Admin only" }); return; }
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(categoriesTable).where(eq(categoriesTable.id, id));
  res.json({ ok: true });
});

router.get("/admin/questions", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  if (!(await isAdmin(authedReq.userId))) { res.status(403).json({ error: "Admin only" }); return; }

  const { subject, difficulty, category, modeRestriction } = req.query as Record<string, string>;
  const conditions: ReturnType<typeof eq>[] = [];
  if (subject) conditions.push(eq(questionsTable.subject, subject));
  if (difficulty) conditions.push(eq(questionsTable.difficulty, difficulty));
  if (category) conditions.push(eq(questionsTable.category, category));
  if (modeRestriction === "saboteur") conditions.push(eq(questionsTable.gameModeRestriction, "saboteur"));
  else if (modeRestriction === "none") conditions.push(isNull(questionsTable.gameModeRestriction) as any);

  const questions = conditions.length > 0
    ? await db.select().from(questionsTable).where(and(...conditions as [any, ...any[]])).orderBy(questionsTable.id)
    : await db.select().from(questionsTable).orderBy(questionsTable.id);

  res.json(questions);
});

router.post("/admin/questions", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  if (!(await isAdmin(authedReq.userId))) { res.status(403).json({ error: "Admin only" }); return; }

  const parsed = QuestionBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid question data", details: parsed.error.flatten() }); return; }

  const { gameModeRestriction, ...rest } = parsed.data;
  const [question] = await db.insert(questionsTable).values({ ...rest, gameModeRestriction: gameModeRestriction ?? null }).returning();
  res.status(201).json(question);
});

router.put("/admin/questions/:id", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  if (!(await isAdmin(authedReq.userId))) { res.status(403).json({ error: "Admin only" }); return; }

  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }

  const parsed = QuestionBody.partial().safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: "Invalid data" }); return; }

  const { gameModeRestriction, ...rest } = parsed.data;
  const updateData: Record<string, unknown> = { ...rest };
  if (gameModeRestriction !== undefined) updateData.gameModeRestriction = gameModeRestriction;

  const [updated] = await db.update(questionsTable).set(updateData).where(eq(questionsTable.id, id)).returning();
  if (!updated) { res.status(404).json({ error: "Question not found" }); return; }

  res.json(updated);
});

router.delete("/admin/questions/:id", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  if (!(await isAdmin(authedReq.userId))) { res.status(403).json({ error: "Admin only" }); return; }
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid ID" }); return; }
  await db.delete(questionsTable).where(eq(questionsTable.id, id));
  res.json({ ok: true });
});

router.get("/admin/me", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  const admin = await isAdmin(authedReq.userId);
  res.json({ isAdmin: admin });
});

// ─── Seed Saboteur Questions ──────────────────────────────────────────────────
router.post("/admin/seed-saboteur", requireAuth, async (req, res) => {
  const authedReq = req as typeof req & { userId: number };
  if (!(await isAdmin(authedReq.userId))) { res.status(403).json({ error: "Admin only" }); return; }

  const [existingRow] = await db.select({ count: count() }).from(questionsTable)
    .where(eq(questionsTable.gameModeRestriction, "saboteur"));
  if ((existingRow?.count ?? 0) >= 5) {
    res.json({ ok: true, message: "Saboteur questions already seeded", count: existingRow?.count ?? 0 });
    return;
  }

  const saboteurQuestions = [
    {
      subject: "physics", category: "Quantum Mechanics", difficulty: "hard",
      questionText: "Single photons are fired one at a time through a double-slit. Over many shots an interference pattern appears on the screen. What does this most directly demonstrate?",
      options: ["Each photon interferes with itself as a probability wave passing through both slits simultaneously", "Photons collide with slit edges and scatter into overlapping arc patterns", "The detector emits reverse photons that interfere with incoming ones", "Gravity curves individual photons into sinusoidal arcs before they hit the screen"],
      correctIndex: 0,
      explanation: "This is wave-particle duality. A single photon's probability amplitude evolves as a wave through both slits and self-interferes. The detection event collapses this wave to a point, but the statistical pattern over many shots reveals the underlying wave nature.",
    },
    {
      subject: "physics", category: "Special Relativity", difficulty: "hard",
      questionText: "Spaceship A measures spaceship B (flying past at 0.9c) as shorter than its rest length. What does the pilot of B measure about A's length?",
      options: ["A is also shorter than its rest length — both pilots see each other's ship contracted", "A appears normal length because the pilot of B is stationary relative to A", "A appears longer because only B is actually moving relative to absolute space", "Length contraction is asymmetric — only the 'truly moving' object contracts"],
      correctIndex: 0,
      explanation: "Length contraction is fully symmetric in special relativity. Each inertial frame treats itself as at rest and measures the other frame's lengths as contracted. This follows from the relativity of simultaneity and does not violate causality.",
    },
    {
      subject: "physics", category: "Thermodynamics", difficulty: "hard",
      questionText: "An ideal gas expands freely into a vacuum inside a rigid insulated container (Joule expansion). Which outcome is correct?",
      options: ["Temperature and internal energy are unchanged; only entropy increases", "Temperature drops because the gas does work pushing the vacuum out of the way", "Entropy decreases as the gas occupies a more ordered smaller portion of the container", "Pressure remains exactly equal to its initial value because ideal gases are incompressible"],
      correctIndex: 0,
      explanation: "Free expansion into vacuum: W=0 (no external pressure to push against), Q=0 (insulated rigid walls). Therefore ΔU=0 and temperature is constant for an ideal gas. Entropy increases (irreversible process) — more microstates available in the larger volume.",
    },
    {
      subject: "biology", category: "CRISPR & Gene Editing", difficulty: "hard",
      questionText: "CRISPR-Cas9 causes double-strand breaks in DNA. Which cellular repair pathway is most commonly activated, and what risk does it introduce?",
      options: ["Non-homologous end joining (NHEJ) — it is error-prone and creates insertions or deletions at the cut site", "Homologous recombination using the sister chromatid — always restores the original sequence without error", "Base excision repair (BER) — it flags the break and precisely removes only the damaged base", "Mismatch repair (MMR) — it ligates blunt ends cleanly using a complementary scaffold"],
      correctIndex: 0,
      explanation: "NHEJ dominates in most mammalian cell types because it does not require a homologous template. It simply ligates the two broken ends, but this is error-prone and frequently introduces small insertions or deletions (indels) that disrupt the reading frame.",
    },
    {
      subject: "biology", category: "Evolution & Genetics", difficulty: "hard",
      questionText: "An island lizard population develops uniformly pale scales over many generations. No predators exist and mate choice shows no colour preference. Which evolutionary force BEST explains this?",
      options: ["Genetic drift — random allele frequency changes dominate in small isolated populations without selection", "Natural selection — pale scales absorb less heat and provide a metabolic advantage", "Lamarckian inheritance — lizards acquired pale pigment from island rocks and passed it to offspring", "Mutation pressure — pale alleles have a systematically higher mutation rate than pigmented alleles"],
      correctIndex: 0,
      explanation: "When no selective pressure acts on a trait in a small population, random sampling effects (genetic drift) can fix or eliminate alleles purely by chance. Island populations are classic examples where drift overrides selection.",
    },
    {
      subject: "biology", category: "Cell Biology", difficulty: "hard",
      questionText: "A drug blocks GTP hydrolysis by dynamin. Vesicles still form but never pinch off from the membrane. What is dynamin's primary function in vesicle formation?",
      options: ["Membrane fission — dynamin encircles the vesicle neck and its GTP hydrolysis-driven conformational change severs it", "Membrane fusion — dynamin merges two bilayers using GTP energy to allow cargo transfer", "Coat assembly — dynamin recruits clathrin to form the outer scaffold of the coated vesicle", "Cargo sorting — dynamin phosphorylates receptor tails to cluster them inside the forming bud"],
      correctIndex: 0,
      explanation: "Dynamin is a GTPase that oligomerises into a helical collar around the narrow neck of a budding vesicle. GTP hydrolysis drives a conformational change that constricts and severs the neck, releasing the vesicle. Without GTP hydrolysis, budding stalls at the neck stage.",
    },
    {
      subject: "chemistry", category: "Electrochemistry", difficulty: "hard",
      questionText: "In a zinc-copper galvanic cell, which electrode is the anode and why does the cell produce a voltage at all?",
      options: ["Zinc is the anode because it is more easily oxidised (lower standard reduction potential); the potential difference drives electron flow to the copper cathode", "Copper is the anode because copper ions in solution are reduced first at higher potential, releasing energy", "Zinc is the cathode because its higher reactivity means it attracts electrons from the external circuit", "No voltage is produced without an external EMF source — this setup describes an electrolytic cell"],
      correctIndex: 0,
      explanation: "Standard reduction potential: Zn²⁺/Zn = −0.76 V; Cu²⁺/Cu = +0.34 V. Zinc is more easily oxidised (lower potential), making it the anode. Electrons flow from Zn through the wire to Cu, where Cu²⁺ is reduced. Cell EMF = 0.34 − (−0.76) = 1.10 V.",
    },
    {
      subject: "chemistry", category: "Organic Chemistry", difficulty: "hard",
      questionText: "Why does benzene undergo electrophilic substitution rather than the electrophilic addition reactions typical of alkenes?",
      options: ["Adding across a benzene double bond would destroy aromaticity and lose ~150 kJ/mol of resonance stabilisation; substitution restores the aromatic ring", "Benzene has no π bonds — all six C-C bonds are identical σ bonds that cannot react with electrophiles", "The C-C bond lengths in benzene are shorter than in alkenes, making them physically inaccessible to reagents", "Benzene alternates between single and double bonds, leaving only every other carbon available for addition"],
      correctIndex: 0,
      explanation: "Benzene's aromatic delocalisation (6 π electrons, Hückel 4n+2 with n=1) provides ~150 kJ/mol of extra stability. Electrophilic addition would produce a non-aromatic cyclohexadiene, forfeiting this energy. Substitution via the arenium ion intermediate restores aromaticity and is strongly favoured.",
    },
    {
      subject: "chemistry", category: "Acid-Base Chemistry", difficulty: "hard",
      questionText: "An acetic acid/sodium acetate buffer resists pH change when HCl is added. What is the chemical mechanism of this resistance?",
      options: ["Acetate ions (CH₃COO⁻) react with the added H⁺ to form acetic acid, consuming the extra protons so the pH barely changes", "Acetic acid donates protons to neutralise Cl⁻ ions, which are the actual source of the acidity in HCl", "Sodium acetate is a strong base that completely neutralises any strong acid with no pH change whatsoever", "The buffer physically stores HCl molecules and releases them at a controlled rate to flatten the pH curve"],
      correctIndex: 0,
      explanation: "CH₃COO⁻ + H⁺ → CH₃COOH. The weak base (acetate) consumes added protons, converting them to the weak acid. Since [CH₃COO⁻]/[CH₃COOH] changes only slightly, pH (given by Henderson–Hasselbalch) changes very little.",
    },
    {
      subject: "physics", category: "Electrostatics", difficulty: "hard",
      questionText: "An uncharged metal sphere is brought near (but not touching) a positive charge, then split into two halves while still in the presence of the charge. What charges do the two halves carry when separated?",
      options: ["The half closest to the positive charge is negative; the far half is positive", "Both halves carry equal positive charge because the sphere is near a positive charge", "Both halves remain neutral; induction only creates surface charges that vanish when separated", "The half closest to the positive charge is positive; the far half is negative"],
      correctIndex: 0,
      explanation: "Electrostatic induction: free electrons in the conductor are attracted toward the external positive charge, making the near side negative and leaving the far side positive. Splitting while polarised traps these charges permanently on the two halves.",
    },
  ];

  const inserted = await db.insert(questionsTable).values(
    saboteurQuestions.map(q => ({ ...q, gameModeRestriction: "saboteur" as string | null }))
  ).returning();

  res.json({ ok: true, message: `Seeded ${inserted.length} saboteur questions`, count: inserted.length });
});

export default router;
