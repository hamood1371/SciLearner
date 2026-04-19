# SciLearn

## Overview

SciLearn is a full-stack science quiz platform where users sign up, take solo quizzes (Physics/Biology/Chemistry/Mixed) with difficulty selection, and compete in real-time multiplayer quiz rooms with live scoreboards. Includes a social system with friends, real-time chat, and an admin panel.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **Frontend**: React + Vite (artifacts/sciquest)
- **API framework**: Express 5 (artifacts/api-server)
- **Database**: PostgreSQL + Drizzle ORM
- **Authentication**: JWT (bcryptjs + jsonwebtoken)
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Features

- Animated landing page with particle/constellation effects
- User sign up / login with JWT auth
- Profile page with avatar upload (file or camera capture)
- **Solo quiz**: category → difficulty → **question count slider** (3 to max available) → quiz
  - Per-question 30s timer, correct/wrong feedback with explanation, score tracking
  - Sound effects (Web Audio API): ding on correct, buzz on wrong, tick at last 5s, fanfare on finish
- **Multiplayer**: room system (public/private rooms, join by code, difficulty/category/question-count selector)
  - Real quiz gameplay with synchronized questions across all players
  - Live scoreboard (players ranked by score), time-based bonus points
  - **Host-controlled pacing**: host must click "Next Question" to advance (no auto-advance)
  - **Leave Game** button during active play; properly calls DELETE leave endpoint
  - **Disconnect detection**: players who stop polling for 45s are auto-kicked; if host disconnects, game ends
  - Full game loop: waiting lobby → active quiz → final results screen
  - **Configurable timer**: host sets 10–45s per question (step 5) when creating room; `secondsPerQuestion` stored in DB
  - **Host: Edit Settings** dialog during lobby to change difficulty + seconds/question before game starts
  - **Play Again** button on results screen (host only) — resets room to waiting state
  - Player avatars shown in lobby and on final scoreboard
- **AI Study Assistant**: upload PDF/image/doc → AI summary → question count slider → quiz → results (powered by Replit AI Integrations / OpenAI, no user API key needed)
- Global leaderboard
- **Social system**: friends list (8-digit IDs), DM/group chat, profanity filter, message edit/delete, friend nicknames, group admin controls
- **Admin panel** (`/admin`): restricted to user IDs 1 and 2
  - Full question bank management (add/edit/delete questions)
  - Statistics dashboard (questions by subject, difficulty, and saboteur count)
  - Filter/search across all questions; filter by `gameModeRestriction`
  - Seed saboteur questions via `/api/quiz/admin/seed-saboteur` (or direct DB insert)

## Game Modes

- **Classic** — point race, 100 pts + speed bonus per correct answer (cyan/teal theme)
- **Last Standing** — wrong answer = instant elimination; last player standing wins (orange-red danger theme)
- **Confidence Mode** — bet Low/Med/High multiplier before answering; penalty for wrong (gold/amber theme)
- **Duel** — 1v1 HP battle; damage on wrong or slower answer (electric violet theme)
- **The Saboteur** — social deduction (Among Us-style; crimson theme):
  - One randomly assigned player is secretly the Saboteur
  - Rounds cycle: `discussion` → `voting` → `result`
  - Discussion phase: hard science question shown; censored in-game chat (2s rate limit, 200 chars, 20-word profanity filter)
  - Voting phase: crew votes to eject who they think the saboteur is
  - Result phase: vote tally revealed; if >50% vote correctly → crew wins; else saboteur survives and picks one crew member to eliminate
  - Saboteur wins if alive crew ≤ 1; continues for multiple rounds until win condition
  - Restricted to hard questions (`gameModeRestriction = "saboteur"`) — 10 seeded questions (physics/biology/chemistry)
  - Min 3 players; discussion timer 60–180s configurable by host
  - Role revealed via animated card-flip overlay at game start
  - All saboteur UI in `room-saboteur.tsx`: RoleReveal, DiscussionView, VotingView, ResultView, GameOverView, Sidebar

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/sciquest run dev` — run frontend locally

## Initial Database Setup (already done)

On first run, these steps are required:
1. `pnpm --filter @workspace/db run push` — create all tables
2. `cd lib/db && pnpm dlx tsx src/seed-questions.ts` — seed 51 science questions
3. Seed 9 categories directly via SQL (Mechanics, Energy & Waves, Electricity & Magnetism, Cell Biology, Genetics & Evolution, Human Body Systems, Atomic Structure, Chemical Reactions, Organic Chemistry)

## Database Tables

- `users` — user accounts (id, username, email, passwordHash, avatarUrl, totalScore, gamesPlayed)
- `questions` — science questions (id, subject, difficulty, questionText, options[], correctIndex, explanation)
- `quiz_results` — user solo quiz history (id, userId, subject, score, correct, total, answersDetail)
- `rooms` — multiplayer rooms (id, code, name, subject, difficulty, isPrivate, status, maxPlayers, hostId, questionIds, startedAt, secondsPerQuestion [default 28])
- `room_players` — players in a room with their score
- `room_answers` — individual answers submitted during multiplayer games
- `friendships` — friend requests and relationships
- `conversations` — DM and group chat conversations
- `messages` — chat messages

## Auth

- JWT stored in `localStorage` as `sciquest_token`
- `requireAuth` middleware extracts user from Bearer token
- Admin users: user IDs 1 and 2 in the database (ID-based check, not username)

## Multiplayer Game Loop

1. Room created with subject + difficulty by host
2. Other players join (waiting lobby shows player list)
3. Host clicks "Start" → backend picks 10 random questions by subject/difficulty, stores `questionIds` and `startedAt` on the room
4. All clients poll `/api/rooms/:code/state` every 1.5s
5. Question index = `Math.floor(elapsed / (room.secondsPerQuestion * 1000))` (configurable, default 28s)
6. Player answers → POST `/api/rooms/:code/answer` → server validates, awards score (100 + time bonus)
7. After 10 questions, room status → "finished", final leaderboard shown

## Categories

9 lesson categories pre-seeded:
- **Physics**: Mechanics, Energy & Waves, Electricity & Magnetism
- **Biology**: Cell Biology, Genetics & Evolution, Human Body Systems
- **Chemistry**: Atomic Structure, Chemical Reactions, Organic Chemistry

Admins can add new categories and move questions between them.

## Admin API Routes

- `GET /api/quiz/admin/questions` — list all questions (admin only)
- `POST /api/quiz/admin/questions` — create question (admin only)
- `PUT /api/quiz/admin/questions/:id` — update question (admin only)
- `DELETE /api/quiz/admin/questions/:id` — delete question (admin only)
- `GET /api/quiz/admin/me` — check if current user is admin

## Question Bank

51 questions pre-seeded: 17 per subject (physics/biology/chemistry), split across easy/medium/hard.
Run `psql "$DATABASE_URL" < seed.sql` to re-seed if needed.
