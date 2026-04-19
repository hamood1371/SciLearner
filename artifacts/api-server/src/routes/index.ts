import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import usersRouter from "./users";
import quizRouter from "./quiz";
import roomsRouter from "./rooms";
import friendsRouter from "./friends";
import conversationsRouter from "./conversations";
import aiStudyRouter from "./ai-study";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/users", usersRouter);
router.use("/quiz", quizRouter);
router.use("/rooms", roomsRouter);
router.use("/friends", friendsRouter);
router.use("/conversations", conversationsRouter);
router.use("/ai-study", aiStudyRouter);

export default router;
