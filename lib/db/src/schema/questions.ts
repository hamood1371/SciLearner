import { pgTable, text, serial, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const categoriesTable = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  subject: text("subject").notNull(),
});

export const questionsTable = pgTable("questions", {
  id: serial("id").primaryKey(),
  subject: text("subject").notNull(),
  category: text("category").notNull().default("General"),
  difficulty: text("difficulty").notNull().default("medium"),
  questionText: text("question_text").notNull(),
  options: jsonb("options").notNull().$type<string[]>(),
  correctIndex: integer("correct_index").notNull(),
  explanation: text("explanation"),
  gameModeRestriction: text("game_mode_restriction"),
});

export const insertQuestionSchema = createInsertSchema(questionsTable).omit({
  id: true,
});

export const insertCategorySchema = createInsertSchema(categoriesTable).omit({
  id: true,
});

export type InsertQuestion = z.infer<typeof insertQuestionSchema>;
export type Question = typeof questionsTable.$inferSelect;
export type Category = typeof categoriesTable.$inferSelect;
