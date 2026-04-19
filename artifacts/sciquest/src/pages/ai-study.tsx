import { useState, useRef, useCallback } from "react";
import { AppLayout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import {
  Upload,
  FileText,
  Image,
  Sparkles,
  BookOpen,
  CheckCircle2,
  XCircle,
  ChevronRight,
  RotateCcw,
  Trophy,
  Brain,
  Atom,
  Microscope,
  FlaskConical,
  Loader2,
  X,
  ArrowRight,
  Hash,
} from "lucide-react";
import { Slider } from "@/components/ui/slider";

const BASE_URL = import.meta.env.BASE_URL.replace(/\/$/, "");

interface Question {
  id: number;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface StudyResult {
  subject: string;
  topic: string;
  summary: string;
  questions: Question[];
}

type Phase = "upload" | "analyzing" | "study" | "quiz" | "results";

const SUBJECT_ICONS: Record<string, React.ElementType> = {
  Physics: Atom,
  Biology: Microscope,
  Chemistry: FlaskConical,
  Science: Brain,
};

const SUBJECT_COLORS: Record<string, string> = {
  Physics: "from-blue-500 to-cyan-500",
  Biology: "from-green-500 to-emerald-500",
  Chemistry: "from-purple-500 to-violet-500",
  Science: "from-primary to-secondary",
};

function UploadArea({
  onFileSelect,
  isAnalyzing,
}: {
  onFileSelect: (file: File) => void;
  isAnalyzing: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) {
        setSelectedFile(file);
        onFileSelect(file);
      }
    },
    [onFileSelect]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      onFileSelect(file);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const getFileIcon = (file: File) => {
    if (file.type === "application/pdf") return FileText;
    if (file.type.startsWith("image/")) return Image;
    return FileText;
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => !isAnalyzing && inputRef.current?.click()}
        className={`
          relative border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-300
          ${dragging
            ? "border-primary bg-primary/10 scale-[1.02]"
            : "border-border hover:border-primary/50 hover:bg-foreground/5"
          }
          ${isAnalyzing ? "pointer-events-none opacity-60" : ""}
        `}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept=".pdf,.txt,.md,.jpg,.jpeg,.png,.webp"
          onChange={handleFileChange}
          disabled={isAnalyzing}
        />

        <div className="flex flex-col items-center gap-4">
          <div className={`w-20 h-20 rounded-2xl flex items-center justify-center shadow-lg transition-all duration-300 ${dragging ? "bg-primary/20 border-2 border-primary scale-110" : "bg-foreground/8 border border-border"}`}>
            <Upload className={`w-8 h-8 transition-colors ${dragging ? "text-primary" : "text-muted-foreground"}`} />
          </div>

          {selectedFile && !isAnalyzing ? (
            <div className="flex items-center gap-3 bg-primary/10 border border-primary/30 rounded-xl px-4 py-3">
              {(() => { const Icon = getFileIcon(selectedFile); return <Icon className="w-5 h-5 text-primary shrink-0" />; })()}
              <div className="text-left min-w-0">
                <p className="text-sm font-semibold text-foreground truncate max-w-[250px]">{selectedFile.name}</p>
                <p className="text-xs text-muted-foreground">{formatSize(selectedFile.size)}</p>
              </div>
              <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0" />
            </div>
          ) : (
            <>
              <div>
                <p className="text-lg font-semibold text-foreground mb-1">Drop your file here</p>
                <p className="text-sm text-muted-foreground">or click to browse</p>
              </div>
              <div className="flex flex-wrap gap-2 justify-center">
                {["PDF", "TXT", "JPG", "PNG"].map((ext) => (
                  <span key={ext} className="text-xs bg-foreground/8 border border-border rounded-lg px-3 py-1 font-mono text-muted-foreground">
                    .{ext.toLowerCase()}
                  </span>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Max 50MB</p>
            </>
          )}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3">
        {[
          { icon: Atom, label: "Physics", desc: "Forces, energy, waves" },
          { icon: Microscope, label: "Biology", desc: "Cells, genetics, ecosystems" },
          { icon: FlaskConical, label: "Chemistry", desc: "Reactions, bonds, elements" },
        ].map(({ icon: Icon, label, desc }) => (
          <div key={label} className="flex flex-col items-center gap-2 p-4 rounded-xl bg-foreground/5 border border-border text-center">
            <Icon className="w-6 h-6 text-primary" />
            <div>
              <p className="text-sm font-semibold text-foreground">{label}</p>
              <p className="text-xs text-muted-foreground">{desc}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AnalyzingState() {
  const steps = [
    "Reading your file...",
    "Extracting key concepts...",
    "Writing your summary...",
    "Crafting quiz questions...",
  ];
  const [step] = useState(0);

  return (
    <div className="max-w-md mx-auto text-center">
      <div className="relative w-24 h-24 mx-auto mb-8">
        <div className="absolute inset-0 rounded-full bg-gradient-to-br from-primary/30 to-secondary/30 animate-ping" />
        <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-[0_0_40px_hsl(var(--primary)/0.4)]">
          <Sparkles className="w-10 h-10 text-white animate-pulse" />
        </div>
      </div>
      <h2 className="text-2xl font-bold text-foreground mb-2">Analyzing your file</h2>
      <p className="text-muted-foreground mb-8">Our AI is reading through the content and preparing your study material...</p>
      <div className="space-y-3">
        {steps.map((s, i) => (
          <div key={s} className={`flex items-center gap-3 p-3 rounded-xl border transition-all duration-500 ${i === step ? "bg-primary/10 border-primary/30 text-foreground" : i < step ? "bg-green-500/10 border-green-500/20 text-muted-foreground" : "border-border text-muted-foreground/50"}`}>
            {i < step ? (
              <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
            ) : i === step ? (
              <Loader2 className="w-4 h-4 text-primary shrink-0 animate-spin" />
            ) : (
              <div className="w-4 h-4 rounded-full border-2 border-muted-foreground/30 shrink-0" />
            )}
            <span className="text-sm">{s}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SummaryView({
  result,
  onStartQuiz,
  onReset,
}: {
  result: StudyResult;
  onStartQuiz: (count: number) => void;
  onReset: () => void;
}) {
  const [questionCount, setQuestionCount] = useState(Math.min(10, result.questions.length));
  const SubjectIcon = SUBJECT_ICONS[result.subject] ?? Brain;
  const gradientClass = SUBJECT_COLORS[result.subject] ?? "from-primary to-secondary";

  const formatSummary = (text: string) => {
    return text.split(/\n/).map((line, i) => {
      if (line.startsWith("•")) {
        return (
          <li key={i} className="flex gap-2 text-sm text-foreground/90 leading-relaxed">
            <span className="text-primary mt-1">•</span>
            <span>{line.slice(1).trim()}</span>
          </li>
        );
      }
      if (!line.trim()) return null;
      return <p key={i} className="text-sm text-foreground/90 leading-relaxed">{line}</p>;
    }).filter(Boolean);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className={`rounded-2xl bg-gradient-to-br ${gradientClass} p-px mb-6`}>
        <div className="rounded-2xl bg-background p-6">
          <div className="flex items-start gap-4 mb-4">
            <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${gradientClass} flex items-center justify-center shrink-0 shadow-lg`}>
              <SubjectIcon className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1 flex-wrap">
                <Badge variant="secondary" className="text-xs">{result.subject}</Badge>
                <Badge variant="outline" className="text-xs">{result.questions.length} questions ready</Badge>
              </div>
              <h2 className="text-xl font-bold text-foreground">{result.topic}</h2>
            </div>
            <Button variant="ghost" size="icon" onClick={onReset} className="shrink-0 ml-auto text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </Button>
          </div>

          <div className="flex items-center gap-2 mb-3">
            <BookOpen className="w-4 h-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">Summary</span>
          </div>
          <div className="space-y-2 pl-2 border-l-2 border-primary/30">
            {formatSummary(result.summary)}
          </div>
        </div>
      </div>

      <div className="bg-foreground/5 border border-border rounded-2xl p-5 mb-6 space-y-5">
        <div className="flex items-center gap-3">
          <Hash className="w-5 h-5 text-primary" />
          <span className="font-semibold text-foreground">How many questions?</span>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-3xl font-bold text-primary">{questionCount}</span>
            <span className="text-xs text-muted-foreground">{result.questions.length} generated</span>
          </div>
          <Slider
            min={1}
            max={result.questions.length}
            step={1}
            value={[questionCount]}
            onValueChange={([val]) => setQuestionCount(val)}
            className="w-full"
          />
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>1 min</span>
            <span>{result.questions.length} max</span>
          </div>
        </div>
        <Button
          onClick={() => onStartQuiz(questionCount)}
          className="w-full h-12 bg-gradient-to-r from-primary to-secondary hover:opacity-90 text-white font-semibold text-base shadow-[0_0_30px_hsl(var(--primary)/0.3)] transition-all"
        >
          Start Quiz — {questionCount} Question{questionCount !== 1 ? "s" : ""}
          <ArrowRight className="w-5 h-5 ml-2" />
        </Button>
      </div>
    </div>
  );
}

function QuizView({
  result,
  onFinish,
}: {
  result: StudyResult;
  onFinish: (answers: number[]) => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);

  const question = result.questions[currentIndex];
  const total = result.questions.length;
  const progress = ((currentIndex) / total) * 100;
  const SubjectIcon = SUBJECT_ICONS[result.subject] ?? Brain;
  const gradientClass = SUBJECT_COLORS[result.subject] ?? "from-primary to-secondary";

  const handleSelect = (idx: number) => {
    if (revealed) return;
    setSelectedOption(idx);
    setRevealed(true);
  };

  const handleNext = () => {
    const newAnswers = [...answers, selectedOption ?? -1];
    if (currentIndex + 1 >= total) {
      onFinish(newAnswers);
    } else {
      setAnswers(newAnswers);
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
      setRevealed(false);
    }
  };

  const getOptionStyle = (idx: number) => {
    if (!revealed) {
      return selectedOption === idx
        ? "border-primary bg-primary/10 text-foreground"
        : "border-border hover:border-primary/50 hover:bg-foreground/5 text-foreground cursor-pointer";
    }
    if (idx === question.correctIndex) return "border-green-500 bg-green-500/15 text-green-400";
    if (idx === selectedOption && idx !== question.correctIndex) return "border-red-500 bg-red-500/15 text-red-400";
    return "border-border text-muted-foreground opacity-60";
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${gradientClass} flex items-center justify-center`}>
            <SubjectIcon className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-medium text-muted-foreground">{result.topic}</span>
        </div>
        <span className="text-sm font-semibold text-foreground">{currentIndex + 1} / {total}</span>
      </div>

      <div className="h-2 bg-foreground/10 rounded-full mb-6 overflow-hidden">
        <div
          className={`h-full bg-gradient-to-r ${gradientClass} rounded-full transition-all duration-500`}
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="bg-foreground/5 border border-border rounded-2xl p-6 mb-4">
        <p className="text-base font-semibold text-foreground leading-relaxed">{question.question}</p>
      </div>

      <div className="space-y-3 mb-6">
        {question.options.map((option, idx) => (
          <button
            key={idx}
            onClick={() => handleSelect(idx)}
            disabled={revealed}
            className={`w-full text-left p-4 rounded-xl border-2 transition-all duration-200 flex items-center gap-3 ${getOptionStyle(idx)}`}
          >
            <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${revealed && idx === question.correctIndex ? "bg-green-500 text-white" : revealed && idx === selectedOption && idx !== question.correctIndex ? "bg-red-500 text-white" : "bg-foreground/10 text-foreground"}`}>
              {["A", "B", "C", "D"][idx]}
            </span>
            <span className="text-sm leading-relaxed">{option.replace(/^[A-D]\)\s*/, "")}</span>
            {revealed && idx === question.correctIndex && (
              <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 ml-auto" />
            )}
            {revealed && idx === selectedOption && idx !== question.correctIndex && (
              <XCircle className="w-5 h-5 text-red-500 shrink-0 ml-auto" />
            )}
          </button>
        ))}
      </div>

      {revealed && (
        <div className="bg-foreground/5 border border-border rounded-xl p-4 mb-4 animate-in slide-in-from-bottom-2 duration-300">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">Explanation</p>
          <p className="text-sm text-foreground/90 leading-relaxed">{question.explanation}</p>
        </div>
      )}

      <Button
        onClick={handleNext}
        disabled={!revealed}
        className={`w-full h-12 font-semibold text-base transition-all ${revealed ? `bg-gradient-to-r ${gradientClass} hover:opacity-90 text-white shadow-[0_0_20px_hsl(var(--primary)/0.3)]` : "bg-foreground/10 text-muted-foreground"}`}
      >
        {currentIndex + 1 >= total ? "See Results" : "Next Question"}
        <ChevronRight className="w-5 h-5 ml-1" />
      </Button>
    </div>
  );
}

function ResultsView({
  result,
  answers,
  onRetryQuiz,
  onReset,
}: {
  result: StudyResult;
  answers: number[];
  onRetryQuiz: () => void;
  onReset: () => void;
}) {
  const correct = answers.filter((a, i) => a === result.questions[i]?.correctIndex).length;
  const total = result.questions.length;
  const pct = Math.round((correct / total) * 100);
  const gradientClass = SUBJECT_COLORS[result.subject] ?? "from-primary to-secondary";
  const SubjectIcon = SUBJECT_ICONS[result.subject] ?? Brain;

  const grade =
    pct >= 90 ? { label: "Excellent!", color: "text-green-400", emoji: "🏆" } :
    pct >= 70 ? { label: "Great job!", color: "text-blue-400", emoji: "🎉" } :
    pct >= 50 ? { label: "Good effort!", color: "text-yellow-400", emoji: "💪" } :
    { label: "Keep studying!", color: "text-red-400", emoji: "📚" };

  return (
    <div className="max-w-2xl mx-auto">
      <div className={`rounded-2xl bg-gradient-to-br ${gradientClass} p-px mb-6`}>
        <div className="rounded-2xl bg-background p-8 text-center">
          <div className="text-5xl mb-4">{grade.emoji}</div>
          <div className={`text-5xl font-black mb-2 ${grade.color}`}>{pct}%</div>
          <div className={`text-xl font-bold mb-1 ${grade.color}`}>{grade.label}</div>
          <p className="text-muted-foreground text-sm">{correct} out of {total} correct</p>
        </div>
      </div>

      <div className="space-y-3 mb-6">
        {result.questions.map((q, i) => {
          const isCorrect = answers[i] === q.correctIndex;
          return (
            <div key={q.id} className={`rounded-xl border p-4 ${isCorrect ? "border-green-500/30 bg-green-500/5" : "border-red-500/30 bg-red-500/5"}`}>
              <div className="flex items-start gap-3">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${isCorrect ? "bg-green-500/20" : "bg-red-500/20"}`}>
                  {isCorrect ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <XCircle className="w-4 h-4 text-red-500" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground mb-1">{q.question}</p>
                  {!isCorrect && (
                    <p className="text-xs text-muted-foreground mb-2">
                      Correct: <span className="text-green-400 font-medium">{q.options[q.correctIndex]?.replace(/^[A-D]\)\s*/, "")}</span>
                      {answers[i] >= 0 && <> · You chose: <span className="text-red-400">{q.options[answers[i]]?.replace(/^[A-D]\)\s*/, "")}</span></>}
                    </p>
                  )}
                  {q.explanation && (
                    <p className="text-xs text-muted-foreground/80 leading-relaxed border-l-2 border-foreground/10 pl-2 mt-1">
                      {q.explanation}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex gap-3">
        <Button
          onClick={onRetryQuiz}
          variant="outline"
          className="flex-1 h-11"
        >
          <RotateCcw className="w-4 h-4 mr-2" />
          Retry Quiz
        </Button>
        <Button
          onClick={onReset}
          className={`flex-1 h-11 bg-gradient-to-r ${gradientClass} text-white hover:opacity-90`}
        >
          <Upload className="w-4 h-4 mr-2" />
          New File
        </Button>
      </div>
    </div>
  );
}

export default function AIStudyPage() {
  const { toast } = useToast();
  const [phase, setPhase] = useState<Phase>("upload");
  const [result, setResult] = useState<StudyResult | null>(null);
  const [answers, setAnswers] = useState<number[]>([]);
  const [questionCount, setQuestionCount] = useState(10);

  const analyzeFile = async (file: File) => {
    setPhase("analyzing");
    try {
      const formData = new FormData();
      formData.append("file", file);

      const token = localStorage.getItem("sciquest_token");
      const res = await fetch(`${BASE_URL}/api/ai-study/analyze`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Analysis failed");
      }

      const data: StudyResult = await res.json();
      setResult(data);
      setQuestionCount(Math.min(10, data.questions.length));
      setPhase("study");
    } catch (err: any) {
      toast({
        title: "Analysis failed",
        description: err.message || "Something went wrong. Please try again.",
        variant: "destructive",
      });
      setPhase("upload");
    }
  };

  const handleReset = () => {
    setPhase("upload");
    setResult(null);
    setAnswers([]);
    setQuestionCount(10);
  };

  const handleFinishQuiz = (finalAnswers: number[]) => {
    setAnswers(finalAnswers);
    setPhase("results");
  };

  const handleStartQuiz = (count: number) => {
    setQuestionCount(count);
    setPhase("quiz");
  };

  const activeResult = result
    ? { ...result, questions: result.questions.slice(0, questionCount) }
    : null;

  return (
    <AppLayout>
      <div className="min-h-full p-4 md:p-6 lg:p-8">
        <div className="max-w-4xl mx-auto">
          <div className="mb-8 text-center">
            <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/30 rounded-full px-4 py-2 mb-4">
              <Sparkles className="w-4 h-4 text-primary" />
              <span className="text-sm font-semibold text-primary">AI-Powered</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-black text-foreground mb-3">
              AI Study Assistant
            </h1>
            <p className="text-muted-foreground text-base max-w-xl mx-auto">
              Upload any science file — PDF, image, or text — and get an instant summary plus a custom quiz to test yourself.
            </p>

            {phase !== "upload" && phase !== "analyzing" && (
              <div className="flex items-center justify-center gap-4 mt-6">
                {[
                  { key: "study", label: "Summary" },
                  { key: "quiz", label: "Quiz" },
                  { key: "results", label: "Results" },
                ].map(({ key, label }, i) => (
                  <div key={key} className="flex items-center gap-2">
                    {i > 0 && <div className="w-8 h-px bg-border" />}
                    <div className={`flex items-center gap-1.5 text-sm font-medium transition-colors ${phase === key ? "text-primary" : ["study", "quiz", "results"].indexOf(phase) > i ? "text-green-500" : "text-muted-foreground"}`}>
                      <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${phase === key ? "bg-primary text-white" : ["study", "quiz", "results"].indexOf(phase) > i ? "bg-green-500 text-white" : "bg-foreground/10"}`}>
                        {i + 1}
                      </div>
                      {label}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {phase === "upload" && (
            <UploadArea onFileSelect={analyzeFile} isAnalyzing={false} />
          )}
          {phase === "analyzing" && <AnalyzingState />}
          {phase === "study" && result && (
            <SummaryView
              result={result}
              onStartQuiz={handleStartQuiz}
              onReset={handleReset}
            />
          )}
          {phase === "quiz" && activeResult && (
            <QuizView result={activeResult} onFinish={handleFinishQuiz} />
          )}
          {phase === "results" && activeResult && (
            <ResultsView
              result={activeResult}
              answers={answers}
              onRetryQuiz={() => {
                setAnswers([]);
                setPhase("quiz");
              }}
              onReset={handleReset}
            />
          )}
        </div>
      </div>
    </AppLayout>
  );
}
