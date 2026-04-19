import { pgTable, serial, text, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { usersTable } from "./users";

export type FakeAnswerSubmission = { userId: number; username: string; text: string };
export type FakeAnswerData = {
  phase: "collecting" | "voting";
  submissions: FakeAnswerSubmission[];
  options?: string[];
  realOptionIndex?: number;
  collectingEndsAt: string;
  votingEndsAt?: string;
};

export const roomsTable = pgTable("rooms", {
  id: serial("id").primaryKey(),
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  subject: text("subject").notNull().default("mixed"),
  category: text("category"),
  difficulty: text("difficulty").notNull().default("mixed"),
  isPrivate: boolean("is_private").notNull().default(false),
  status: text("status").notNull().default("waiting"),
  maxPlayers: integer("max_players").notNull().default(4),
  totalQuestions: integer("total_questions").notNull().default(10),
  secondsPerQuestion: integer("seconds_per_question").notNull().default(28),
  gameMode: text("game_mode").notNull().default("classic"),
  hostId: integer("host_id")
    .notNull()
    .references(() => usersTable.id),
  questionIds: jsonb("question_ids").$type<number[]>(),
  currentQuestionIndex: integer("current_question_index").notNull().default(0),
  questionStartedAt: timestamp("question_started_at"),
  startedAt: timestamp("started_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  bombHolderId: integer("bomb_holder_id"),
  fakeAnswers: jsonb("fake_answers").$type<Record<string, FakeAnswerData>>(),
  startingHp: integer("starting_hp").notNull().default(500),
  // Saboteur mode fields
  saboteurUserId: integer("saboteur_user_id"),
  roundPhase: text("round_phase"),
  roundPhaseStartedAt: timestamp("round_phase_started_at"),
  discussionSeconds: integer("discussion_seconds").notNull().default(90),
  saboteurEliminationDone: boolean("saboteur_elimination_done").notNull().default(false),
});

export const roomPlayersTable = pgTable("room_players", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => roomsTable.id),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id),
  score: integer("score").notNull().default(0),
  health: integer("health").notNull().default(500),
  isEliminated: boolean("is_eliminated").notNull().default(false),
  isSaboteur: boolean("is_saboteur").notNull().default(false),
  joinedAt: timestamp("joined_at").notNull().defaultNow(),
  lastSeenAt: timestamp("last_seen_at").notNull().defaultNow(),
});

export const roomAnswersTable = pgTable("room_answers", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => roomsTable.id),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id),
  questionId: integer("question_id").notNull(),
  questionIndex: integer("question_index").notNull(),
  selectedIndex: integer("selected_index").notNull(),
  isCorrect: boolean("is_correct").notNull(),
  confidence: integer("confidence"),
  answeredAt: timestamp("answered_at").notNull().defaultNow(),
});

export const roomChatMessagesTable = pgTable("room_chat_messages", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => roomsTable.id),
  userId: integer("user_id")
    .notNull()
    .references(() => usersTable.id),
  message: text("message").notNull(),
  isSpectator: boolean("is_spectator").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const roomVotesTable = pgTable("room_votes", {
  id: serial("id").primaryKey(),
  roomId: integer("room_id")
    .notNull()
    .references(() => roomsTable.id),
  roundIndex: integer("round_index").notNull(),
  voterId: integer("voter_id")
    .notNull()
    .references(() => usersTable.id),
  targetId: integer("target_id")
    .notNull()
    .references(() => usersTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const insertRoomSchema = createInsertSchema(roomsTable).omit({
  id: true,
  code: true,
  status: true,
  questionIds: true,
  currentQuestionIndex: true,
  questionStartedAt: true,
  startedAt: true,
  createdAt: true,
  bombHolderId: true,
  fakeAnswers: true,
});

export type InsertRoom = z.infer<typeof insertRoomSchema>;
export type Room = typeof roomsTable.$inferSelect;
export type RoomPlayer = typeof roomPlayersTable.$inferSelect;
