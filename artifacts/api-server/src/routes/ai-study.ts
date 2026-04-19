import { Router } from "express";
import multer from "multer";
import OpenAI from "openai";
import { execFile } from "node:child_process";
import { writeFileSync, unlinkSync } from "node:fs";
import { promisify } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const execFileAsync = promisify(execFile);

async function parsePdf(buffer: Buffer): Promise<string> {
  const id = randomBytes(8).toString("hex");
  const inFile = join(tmpdir(), `scilearn-${id}.pdf`);
  try {
    writeFileSync(inFile, buffer);
    const { stdout } = await execFileAsync("pdftotext", ["-q", inFile, "-"]);
    return stdout;
  } finally {
    try { unlinkSync(inFile); } catch { }
  }
}

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB
  fileFilter(_req, _file, cb) {
    cb(null, true);
  },
});

function getOpenAIClient() {
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  if (!baseURL || !apiKey) throw new Error("OpenAI integration not configured. Please connect OpenAI in Replit integrations.");
  return new OpenAI({ baseURL, apiKey });
}

async function extractTextFromFile(
  file: Express.Multer.File
): Promise<{ text?: string; imageBase64?: string; mimeType?: string }> {
  const { mimetype, buffer } = file;

  if (mimetype === "application/pdf") {
    try {
      const text = await parsePdf(buffer);
      if (text.trim()) return { text };
    } catch { }
    return { text: buffer.toString("utf-8") };
  }

  if (mimetype.startsWith("image/")) {
    const supportedImageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (supportedImageTypes.includes(mimetype)) {
      return { imageBase64: buffer.toString("base64"), mimeType: mimetype };
    }
  }

  return { text: buffer.toString("utf-8") };
}

function shuffleOptions(
  options: string[],
  correctIndex: number
): { options: string[]; correctIndex: number } {
  const arr = [...options];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
    if (correctIndex === i) correctIndex = j;
    else if (correctIndex === j) correctIndex = i;
  }
  const letters = ["A", "B", "C", "D"];
  const relabeled = arr.map((opt, idx) => {
    const clean = opt.replace(/^[A-Da-d][).]\s*/, "");
    return `${letters[idx]}) ${clean}`;
  });
  return { options: relabeled, correctIndex };
}

const SYSTEM_PROMPT = `You are a study tutor that analyzes any document or content and creates quiz questions from it.
When given content, respond ONLY with a valid JSON object — no markdown fences, no extra text.

FIRST — decide whether the content is understandable:
- If the content is random bytes, binary noise, encrypted/garbled data, or completely incoherent with no discernible meaning, respond with:
  {"cannotUnderstand": true, "reason": "one sentence explaining what the problem is (e.g. 'The file appears to contain binary or encrypted data that cannot be read as text.')"}
- If the content is too short or lacks enough substance to generate meaningful questions, respond with:
  {"cannotUnderstand": true, "reason": "brief explanation"}

Otherwise, if the content IS readable and understandable (any topic — science, history, math, law, literature, etc.), respond with:
{
  "subject": "the subject area (e.g. Physics, History, Mathematics, Computer Science, Law, etc.)",
  "topic": "short topic name",
  "summary": "A clear, structured summary of the key concepts (150-300 words). Start important ideas on new lines with a bullet: \\n• idea here.",
  "questions": [
    {
      "id": 1,
      "question": "question text here?",
      "options": ["first option text", "second option text", "third option text", "fourth option text"],
      "correctIndex": 2,
      "explanation": "A concise explanation of why option at correctIndex is correct, and briefly why the others are wrong."
    }
  ]
}

Critical rules:
- Generate up to 10 questions (minimum 3 if content is limited), based ONLY on what the content actually says.
- NEVER invent or guess questions about topics not present in the content.
- "options" must have EXACTLY 4 plain text strings — do NOT add A)/B)/C)/D) prefixes; the server adds them.
- "correctIndex" is 0-based (0 = first option, 1 = second, 2 = third, 3 = fourth).
- VARY where the correct answer sits — do NOT always put it at index 0. Spread correctIndex values across 0,1,2,3 throughout the questions.
- Questions should range from basic recall to deeper understanding.
- Every question must be clearly answerable from the provided content.
- explanation must reference why the correct answer is right.`;

router.post("/analyze", upload.single("file"), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: "No file uploaded" });
    return;
  }

  try {
    const openai = getOpenAIClient();
    const extracted = await extractTextFromFile(req.file);

    let messages: OpenAI.Chat.ChatCompletionMessageParam[];

    if (extracted.imageBase64) {
      messages = [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: "Analyze this study material (image) and return the JSON:" },
            {
              type: "image_url",
              image_url: { url: `data:${extracted.mimeType};base64,${extracted.imageBase64}` },
            },
          ],
        },
      ];
    } else {
      const text = extracted.text?.slice(0, 15000) ?? "";
      if (!text.trim()) {
        res.status(400).json({ error: "The file appears to be empty or unreadable." });
        return;
      }
      messages = [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: `Analyze this study material and return the JSON:\n\n${text}`,
        },
      ];
    }

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      max_completion_tokens: 8192,
      messages,
    });

    const raw = completion.choices[0]?.message?.content ?? "";

    let parsed: any;
    try {
      const cleaned = raw.replace(/^```(?:json)?\n?/, "").replace(/\n?```$/, "").trim();
      parsed = JSON.parse(cleaned);
    } catch {
      console.error("AI returned non-JSON:", raw.slice(0, 500));
      res.status(500).json({ error: "AI returned an unexpected response. Please try again." });
      return;
    }

    if (parsed.cannotUnderstand) {
      const reason = parsed.reason ?? "The file content could not be understood or is not suitable for generating questions.";
      res.status(422).json({ error: reason });
      return;
    }

    if (!parsed.summary || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      res.status(500).json({ error: "AI returned incomplete data. Please try again." });
      return;
    }

    const questions = (parsed.questions as any[]).map((q, idx) => {
      const opts: string[] = Array.isArray(q.options) ? q.options : [];
      const { options, correctIndex } = shuffleOptions(opts, q.correctIndex ?? 0);
      return {
        id: idx + 1,
        question: q.question ?? "",
        options,
        correctIndex,
        explanation: q.explanation ?? "",
      };
    });

    res.json({
      subject: parsed.subject ?? "Science",
      topic: parsed.topic ?? req.file.originalname,
      summary: parsed.summary,
      questions,
    });
  } catch (err: any) {
    console.error("AI study analyze error:", err);
    if (err.message?.includes("not configured")) {
      res.status(503).json({ error: "AI assistant is not yet configured. Please ask an admin to connect the OpenAI integration." });
    } else if (err.message?.includes("PDF parsing failed")) {
      res.status(400).json({ error: err.message });
    } else {
      res.status(500).json({ error: "Failed to analyze file. Please try again." });
    }
  }
});

export default router;
