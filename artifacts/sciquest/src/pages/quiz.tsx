import { useState, useEffect } from "react";
import { useStaggerIn } from "@/hooks/use-stagger-in";
import { AppLayout } from "@/components/layout";
import { ProtectedRoute } from "@/components/protected-route";
import { useSubmitQuiz, SubmitQuizBodySubject, getGetUserStatsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import {
  BrainCircuit, Clock, CheckCircle2, XCircle, RotateCcw, AlertTriangle,
  FlaskConical, Atom, Dna, Loader2, Trophy, Zap, Shield, Flame, BookOpen, Hash
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { playCorrect, playWrong, playTick, playFanfare } from "@/lib/sounds";

type Difficulty = 'easy' | 'medium' | 'hard' | 'mixed';

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

const SUBJECT_META: Record<string, { icon: React.ElementType; color: string; border: string; bg: string }> = {
  physics:   { icon: Atom,        color: 'text-blue-400',   border: 'border-blue-400/30',   bg: 'bg-blue-400/10' },
  biology:   { icon: Dna,         color: 'text-green-400',  border: 'border-green-400/30',  bg: 'bg-green-400/10' },
  chemistry: { icon: FlaskConical, color: 'text-purple-400', border: 'border-purple-400/30', bg: 'bg-purple-400/10' },
};

const DIFFICULTIES: { id: Difficulty; label: string; icon: React.ElementType; color: string; desc: string }[] = [
  { id: 'easy',   label: 'Easy',   icon: Shield,       color: 'text-green-400',  desc: 'Perfect for beginners' },
  { id: 'medium', label: 'Medium', icon: Zap,          color: 'text-amber-600 dark:text-yellow-400', desc: 'A moderate challenge' },
  { id: 'hard',   label: 'Hard',   icon: Flame,        color: 'text-red-400',    desc: 'For the brave' },
  { id: 'mixed',  label: 'Mixed',  icon: BrainCircuit, color: 'text-primary',    desc: 'Surprise me!' },
];

const QUESTION_TIME = 30;

interface CategoryItem {
  id: number;
  name: string;
  subject: string;
}


export default function QuizPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <QuizController />
      </AppLayout>
    </ProtectedRoute>
  );
}

function QuizController() {
  const [selectedCategory, setSelectedCategory] = useState<CategoryItem | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty | null>(null);
  const [selectedCount, setSelectedCount] = useState<number>(10);
  const [step, setStep] = useState<"category" | "difficulty" | "count" | "quiz">("category");

  const handleCategorySelect = (cat: CategoryItem | null) => {
    setSelectedCategory(cat);
    setStep("difficulty");
  };

  const handleDifficultySelect = (difficulty: Difficulty) => {
    setSelectedDifficulty(difficulty);
    setStep("count");
  };

  const handleCountConfirm = (count: number) => {
    setSelectedCount(count);
    setStep("quiz");
  };

  const handleBack = () => {
    setSelectedCategory(null);
    setSelectedDifficulty(null);
    setSelectedCount(10);
    setStep("category");
  };

  const handleBackToDifficulty = () => {
    setSelectedDifficulty(null);
    setStep("difficulty");
  };

  const handleBackToCount = () => {
    setStep("count");
  };

  if (step === "category") return <CategorySelection onSelect={handleCategorySelect} />;
  if (step === "difficulty") return <DifficultySelection category={selectedCategory} onSelect={handleDifficultySelect} onBack={handleBack} />;
  if (step === "count") return (
    <CountSelection
      category={selectedCategory}
      difficulty={selectedDifficulty!}
      onConfirm={handleCountConfirm}
      onBack={handleBackToDifficulty}
    />
  );
  return <ActiveQuiz category={selectedCategory} difficulty={selectedDifficulty!} count={selectedCount} onEnd={handleBack} />;
}

function CategorySelection({ onSelect }: { onSelect: (cat: CategoryItem | null) => void }) {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("sciquest_token");
    fetch(`${BASE_URL}/api/quiz/categories`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(r => r.json())
      .then(data => { setCategories(Array.isArray(data) ? data : []); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const groupedCategories: Record<string, CategoryItem[]> = {};
  for (const cat of categories) {
    if (!groupedCategories[cat.subject]) groupedCategories[cat.subject] = [];
    groupedCategories[cat.subject].push(cat);
  }

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-4xl mx-auto w-full">
      <header className="text-center mb-6">
        <h1 className="text-4xl font-bold tracking-tight text-foreground mb-4">Choose Your Lesson</h1>
        <p className="text-xl text-muted-foreground">Pick a topic to focus on, or go mixed for all categories.</p>
      </header>

      {/* Mixed option */}
      <Card
        className="glass-panel border-primary/30 hover:border-primary/60 cursor-pointer transition-all duration-300 hover:-translate-y-1 group relative overflow-hidden"
        onClick={() => onSelect(null)}
      >
        <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 bg-primary/10" />
        <CardContent className="p-6 flex items-center gap-5 relative z-10">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center border border-primary/30 bg-primary/10 shrink-0">
            <BrainCircuit className="w-7 h-7 text-primary" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Mixed — All Categories</h2>
            <p className="text-muted-foreground text-sm">Random questions from every subject and lesson</p>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 text-primary animate-spin" /></div>
      ) : (
        Object.entries(groupedCategories).map(([subject, cats]) => {
          const meta = SUBJECT_META[subject] ?? { icon: BookOpen, color: 'text-foreground', border: 'border-border', bg: 'bg-foreground/10' };
          const Icon = meta.icon;
          return (
            <div key={subject}>
              <div className="flex items-center gap-3 mb-4">
                <Icon className={`w-5 h-5 ${meta.color}`} />
                <h2 className="text-lg font-bold text-foreground capitalize">{subject}</h2>
                <div className="flex-1 h-px bg-foreground/10" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {cats.map(cat => (
                  <Card
                    key={cat.id}
                    className={`glass-panel ${meta.border} hover:border-opacity-80 cursor-pointer transition-all duration-300 hover:-translate-y-1 group relative overflow-hidden`}
                    onClick={() => onSelect(cat)}
                  >
                    <div className={`absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${meta.bg}`} />
                    <CardContent className="p-6 flex flex-col items-center text-center relative z-10">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center mb-4 border ${meta.border} ${meta.bg}`}>
                        <Icon className={`w-6 h-6 ${meta.color}`} />
                      </div>
                      <h3 className="font-bold text-foreground text-base">{cat.name}</h3>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

function DifficultySelection({ category, onSelect, onBack }: { category: CategoryItem | null; onSelect: (d: Difficulty) => void; onBack: () => void }) {
  const meta = category ? SUBJECT_META[category.subject] ?? { icon: BookOpen, color: 'text-foreground', border: 'border-border', bg: 'bg-foreground/10' } : { icon: BrainCircuit, color: 'text-primary', border: 'border-primary/30', bg: 'bg-primary/10' };
  const Icon = meta.icon;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-3xl mx-auto w-full">
      <div className="flex items-center gap-4 mb-2">
        <Button variant="ghost" className="text-muted-foreground hover:text-foreground -ml-4" onClick={onBack}>
          ← Back
        </Button>
      </div>

      <header className="text-center">
        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 ${meta.bg} border ${meta.border}`}>
          <Icon className={`w-8 h-8 ${meta.color}`} />
        </div>
        <h1 className="text-3xl font-bold text-foreground mb-2">{category ? category.name : "Mixed — All Categories"}</h1>
        <p className="text-muted-foreground">Choose your difficulty level</p>
      </header>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {DIFFICULTIES.map((d) => {
          const DiffIcon = d.icon;
          return (
            <Card
              key={d.id}
              className="glass-panel border-border hover:border-border cursor-pointer transition-all duration-300 hover:-translate-y-1 group relative overflow-hidden"
              onClick={() => onSelect(d.id)}
            >
              <CardContent className="p-6 flex flex-col items-center text-center">
                <DiffIcon className={`w-8 h-8 mb-3 ${d.color}`} />
                <h3 className="font-bold text-foreground mb-1">{d.label}</h3>
                <p className="text-xs text-muted-foreground">{d.desc}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function CountSelection({
  category,
  difficulty,
  onConfirm,
  onBack,
}: {
  category: CategoryItem | null;
  difficulty: Difficulty;
  onConfirm: (count: number) => void;
  onBack: () => void;
}) {
  const [maxAvailable, setMaxAvailable] = useState<number>(20);
  const [loadingCount, setLoadingCount] = useState(true);
  const [count, setCount] = useState(10);

  useEffect(() => {
    setLoadingCount(true);
    const params = new URLSearchParams();
    if (category) params.set("category", category.name);
    else if (difficulty !== "mixed") params.set("difficulty", difficulty);
    if (difficulty !== "mixed") params.set("difficulty", difficulty);
    const token = localStorage.getItem("sciquest_token");
    fetch(`${BASE_URL}/api/quiz/count?${params}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(r => r.json())
      .then(data => {
        const available = Math.min(data.count ?? 20, 20);
        setMaxAvailable(available);
        setCount(Math.min(10, available));
        setLoadingCount(false);
      })
      .catch(() => { setMaxAvailable(20); setCount(10); setLoadingCount(false); });
  }, [category?.name, difficulty]);

  const meta = category
    ? SUBJECT_META[category.subject] ?? { icon: BookOpen, color: 'text-foreground', border: 'border-border', bg: 'bg-foreground/10' }
    : { icon: BrainCircuit, color: 'text-primary', border: 'border-primary/30', bg: 'bg-primary/10' };
  const Icon = meta.icon;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-2xl mx-auto w-full">
      <div className="flex items-center gap-4 mb-2">
        <Button variant="ghost" className="text-muted-foreground hover:text-foreground -ml-4" onClick={onBack}>
          ← Back
        </Button>
      </div>

      <header className="text-center">
        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 ${meta.bg} border ${meta.border}`}>
          <Hash className={`w-8 h-8 ${meta.color}`} />
        </div>
        <h1 className="text-3xl font-bold text-foreground mb-2">How many questions?</h1>
        <p className="text-muted-foreground">
          {category ? category.name : "Mixed"} · {difficulty === "mixed" ? "All difficulties" : difficulty}
        </p>
      </header>

      <Card className="glass-panel border-border">
        <CardContent className="p-8 space-y-8">
          {loadingCount ? (
            <div className="flex justify-center py-4">
              <Loader2 className="w-6 h-6 text-primary animate-spin" />
            </div>
          ) : (
            <>
              <div className="text-center">
                <div className="text-6xl font-bold text-primary mb-2">{count}</div>
                <div className="text-muted-foreground text-sm">questions</div>
              </div>
              <div className="space-y-3">
                <Slider
                  min={3}
                  max={maxAvailable}
                  step={1}
                  value={[count]}
                  onValueChange={([val]) => setCount(val)}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>3 min</span>
                  <span className="text-foreground/60">{maxAvailable} available</span>
                  <span>{maxAvailable} max</span>
                </div>
              </div>
              {maxAvailable < 3 && (
                <p className="text-destructive text-sm text-center">
                  Not enough questions available for this combination. Try a different category or difficulty.
                </p>
              )}
            </>
          )}
        </CardContent>
        <CardFooter className="px-8 pb-8 pt-0">
          <Button
            className="w-full h-14 text-lg bg-primary hover:bg-primary/90 font-bold"
            disabled={loadingCount || maxAvailable < 3}
            onClick={() => onConfirm(count)}
          >
            Start Quiz — {count} Questions
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

interface Question {
  id: number;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string | null;
  subject: string;
  category: string;
  difficulty: string;
}

function ActiveQuiz({ category, difficulty, count, onEnd }: { category: CategoryItem | null; difficulty: Difficulty; count: number; onEnd: () => void }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<{ questionId: number; selectedIndex: number }[]>([]);
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [showFeedback, setShowFeedback] = useState(false);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);

  const submitMutation = useSubmitQuiz();
  const questionRef = useStaggerIn("[data-stagger]", [currentQuestionIndex], { delay: 60 });

  useEffect(() => {
    const params = new URLSearchParams();
    params.set("limit", String(count));
    if (category) {
      params.set("category", category.name);
    }
    if (difficulty !== "mixed") params.set("difficulty", difficulty);
    const token = localStorage.getItem("sciquest_token");
    fetch(`${BASE_URL}/api/quiz/questions?${params}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(r => r.json())
      .then(data => { setQuestions(data); setIsLoading(false); })
      .catch(() => { setIsError(true); setIsLoading(false); });
  }, [category?.name, difficulty, count]);

  useEffect(() => {
    if (showFeedback || result || isLoading || isError || !questions || questions.length === 0) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          handleTimeUp();
          return QUESTION_TIME;
        }
        if (prev <= 5) playTick();
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [currentQuestionIndex, showFeedback, result, isLoading, isError, questions]);

  const handleTimeUp = () => {
    if (!questions) return;
    const currentQ = questions[currentQuestionIndex];
    handleAnswerSelect(-1, currentQ.id);
  };

  const handleAnswerSelect = (index: number, questionId: number) => {
    if (showFeedback) return;
    setSelectedOption(index);
    setShowFeedback(true);
    const isCorrect = questions && index === questions[currentQuestionIndex]?.correctIndex;
    if (index >= 0) { if (isCorrect) playCorrect(); else playWrong(); }
    const newAnswers = [...answers, { questionId, selectedIndex: index }];
    setAnswers(newAnswers);

    setTimeout(() => {
      setShowFeedback(false);
      setSelectedOption(null);
      if (questions && currentQuestionIndex < questions.length - 1) {
        setCurrentQuestionIndex(prev => prev + 1);
        setTimeLeft(QUESTION_TIME);
      } else {
        finishQuiz(newAnswers);
      }
    }, 1800);
  };

  const finishQuiz = async (finalAnswers: { questionId: number; selectedIndex: number }[]) => {
    setIsSubmitting(true);
    playFanfare();
    try {
      const subject = (category?.subject ?? "mixed") as SubmitQuizBodySubject;
      const res = await submitMutation.mutateAsync({
        data: { subject, answers: finalAnswers }
      });
      setResult(res);
      queryClient.invalidateQueries({ queryKey: getGetUserStatsQueryKey() });
    } catch (error: any) {
      toast({ title: "Error submitting quiz", description: error?.message || "Something went wrong", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[400px] space-y-4">
        <Loader2 className="w-16 h-16 text-primary animate-spin" />
        <p className="text-xl text-foreground font-medium animate-pulse">Initializing Module...</p>
      </div>
    );
  }

  if (isError || !questions || questions.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full min-h-[400px] space-y-4">
        <AlertTriangle className="w-16 h-16 text-destructive" />
        <h2 className="text-2xl font-bold text-foreground">No questions available</h2>
        <p className="text-muted-foreground">Try a different category or difficulty</p>
        <Button onClick={onEnd} variant="outline" className="border-border text-foreground hover:bg-foreground/10">Return to Menu</Button>
      </div>
    );
  }

  if (result) {
    const percentage = result.percentCorrect;
    const grade = percentage >= 90 ? "Excellent!" : percentage >= 70 ? "Great job!" : percentage >= 50 ? "Good effort!" : "Keep practicing!";
    return (
      <div className="max-w-2xl mx-auto w-full animate-in zoom-in-95 duration-500">
        <Card className="glass-panel border-primary/30 overflow-hidden">
          <div className="bg-primary/10 p-8 text-center border-b border-border">
            <div className="w-24 h-24 bg-primary/20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-[0_0_30px_hsl(var(--primary)/0.4)]">
              <Trophy className="w-12 h-12 text-primary" />
            </div>
            <h2 className="text-3xl font-bold text-foreground mb-1">Module Complete!</h2>
            <p className="text-muted-foreground text-lg">{grade}</p>
          </div>
          <CardContent className="p-8">
            <div className="flex items-center justify-center gap-12 mb-8">
              <div className="text-center">
                <div className="text-4xl font-bold text-foreground mb-1">{result.correct}/{result.total}</div>
                <div className="text-sm text-muted-foreground uppercase tracking-wider">Correct</div>
              </div>
              <div className="w-px h-16 bg-foreground/10" />
              <div className="text-center">
                <div className="text-4xl font-bold text-primary mb-1">{result.score}</div>
                <div className="text-sm text-muted-foreground uppercase tracking-wider">Points</div>
              </div>
              <div className="w-px h-16 bg-foreground/10" />
              <div className="text-center">
                <div className="text-4xl font-bold text-foreground mb-1">{result.percentCorrect}%</div>
                <div className="text-sm text-muted-foreground uppercase tracking-wider">Accuracy</div>
              </div>
            </div>
            <Button onClick={onEnd} className="w-full h-14 text-lg bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-[0_0_20px_hsl(var(--primary)/0.3)]">
              <RotateCcw className="w-5 h-5 mr-2" />
              Play Again
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentQ = questions[currentQuestionIndex];
  const progress = (currentQuestionIndex / questions.length) * 100;
  const timeProgress = (timeLeft / QUESTION_TIME) * 100;

  return (
    <div ref={questionRef} className="max-w-3xl mx-auto w-full space-y-6">
      <div className="flex items-center justify-between bg-card/40 backdrop-blur-sm border border-border p-4 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="text-muted-foreground font-medium uppercase tracking-wider text-sm">
            Question {currentQuestionIndex + 1}/{questions.length}
          </div>
          <div className="w-2 h-2 rounded-full bg-primary/50" />
          <div className="text-primary font-bold">{category ? category.name : "Mixed"}</div>
          {difficulty !== "mixed" && (
            <span className={`text-xs font-bold px-2 py-0.5 rounded uppercase ${
              difficulty === "easy" ? "bg-green-500/20 text-green-400" :
              difficulty === "medium" ? "bg-yellow-500/20 text-amber-600 dark:text-yellow-400" :
              "bg-red-500/20 text-red-400"
            }`}>{difficulty}</span>
          )}
        </div>
        <div className="flex items-center gap-2 text-foreground font-mono text-xl bg-foreground/5 px-4 py-1.5 rounded-lg border border-border">
          <Clock className={`w-5 h-5 ${timeLeft <= 5 ? 'text-destructive animate-pulse' : 'text-muted-foreground'}`} />
          <span className={timeLeft <= 5 ? 'text-destructive font-bold' : ''}>
            00:{timeLeft.toString().padStart(2, '0')}
          </span>
        </div>
      </div>

      <Progress value={progress} className="h-2 bg-foreground/5" />
      <Progress value={timeProgress} className={`h-1 ${timeLeft <= 5 ? '[&>div]:bg-destructive' : '[&>div]:bg-primary'}`} />

      <Card className="glass-panel border-border mt-8 min-h-[400px] flex flex-col">
        <CardHeader className="pb-8" data-stagger>
          <CardTitle className="text-2xl md:text-3xl leading-tight text-foreground font-medium">
            {currentQ.questionText}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex-1 flex flex-col gap-4">
          {currentQ.options.map((option, idx) => {
            const isSelected = selectedOption === idx;
            const isCorrect = idx === currentQ.correctIndex;

            let btnClass = "relative w-full h-auto py-4 px-6 text-left justify-start whitespace-normal text-lg transition-all duration-300 border bg-foreground/5 text-foreground/90 hover:bg-foreground/10 hover:border-primary/50";
            let icon = null;

            if (showFeedback) {
              if (isSelected && isCorrect) {
                btnClass = "relative w-full h-auto py-4 px-6 text-left justify-start whitespace-normal text-lg border-green-500 bg-green-500/20 text-foreground shadow-[0_0_20px_rgba(34,197,94,0.3)]";
                icon = <CheckCircle2 className="w-6 h-6 text-green-500 absolute right-4 top-1/2 -translate-y-1/2" />;
              } else if (isSelected && !isCorrect) {
                btnClass = "relative w-full h-auto py-4 px-6 text-left justify-start whitespace-normal text-lg border-destructive bg-destructive/20 text-foreground";
                icon = <XCircle className="w-6 h-6 text-destructive absolute right-4 top-1/2 -translate-y-1/2" />;
              } else if (isCorrect) {
                btnClass = "relative w-full h-auto py-4 px-6 text-left justify-start whitespace-normal text-lg border-green-500/50 bg-green-500/10 text-foreground";
                icon = <CheckCircle2 className="w-6 h-6 text-green-500/50 absolute right-4 top-1/2 -translate-y-1/2" />;
              } else {
                btnClass = "relative w-full h-auto py-4 px-6 text-left justify-start whitespace-normal text-lg border-border bg-foreground/5 text-foreground/50 opacity-50";
              }
            }

            return (
              <Button
                key={idx}
                data-stagger
                variant="outline"
                className={btnClass}
                disabled={showFeedback || isSubmitting}
                onClick={() => handleAnswerSelect(idx, currentQ.id)}
              >
                <div className="flex items-start pr-8">
                  <span className="font-mono text-primary/70 mr-4 font-bold">{String.fromCharCode(65 + idx)}.</span>
                  <span>{option}</span>
                </div>
                {icon}
              </Button>
            );
          })}
        </CardContent>
        {showFeedback && currentQ.explanation && (
          <CardFooter className="bg-foreground/5 border-t border-border p-6 animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="text-sm text-muted-foreground">
              <span className="font-bold text-foreground mr-2">Explanation:</span>
              {currentQ.explanation}
            </div>
          </CardFooter>
        )}
      </Card>

      {isSubmitting && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center">
          <div className="text-center">
            <Loader2 className="w-12 h-12 text-primary animate-spin mx-auto mb-4" />
            <h2 className="text-xl font-bold text-foreground">Analyzing Results...</h2>
          </div>
        </div>
      )}
    </div>
  );
}
