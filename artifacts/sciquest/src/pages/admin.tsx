import { useState, useEffect } from "react";
import { AppLayout } from "@/components/layout";
import { ProtectedRoute } from "@/components/protected-route";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  ShieldAlert, Plus, Pencil, Trash2, Loader2, Search, Filter,
  CheckCircle2, XCircle, FlaskConical, Atom, Dna, BrainCircuit,
  LayoutDashboard, BookOpen, FolderOpen, ArrowRightLeft
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Link } from "wouter";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";
const ADMIN_IDS = [1, 2];

function authHeaders() {
  const token = localStorage.getItem("sciquest_token");
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

async function apiGet(path: string) {
  const res = await fetch(`${BASE_URL}/api${path}`, { headers: authHeaders() });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}
async function apiPost(path: string, body: object) {
  const res = await fetch(`${BASE_URL}/api${path}`, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}
async function apiPut(path: string, body: object) {
  const res = await fetch(`${BASE_URL}/api${path}`, { method: "PUT", headers: authHeaders(), body: JSON.stringify(body) });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}
async function apiDelete(path: string) {
  const res = await fetch(`${BASE_URL}/api${path}`, { method: "DELETE", headers: authHeaders() });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

interface Question {
  id: number;
  subject: string;
  category: string;
  difficulty: string;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string | null;
  gameModeRestriction: string | null;
}

interface CategoryItem {
  id: number;
  name: string;
  subject: string;
}

const SUBJECT_ICONS: Record<string, React.ElementType> = {
  physics: Atom,
  biology: Dna,
  chemistry: FlaskConical,
};

const SUBJECT_COLORS: Record<string, string> = {
  physics: "text-blue-400 bg-blue-400/10",
  biology: "text-green-400 bg-green-400/10",
  chemistry: "text-purple-400 bg-purple-400/10",
};

const DIFFICULTY_COLORS: Record<string, string> = {
  easy: "text-green-400 bg-green-400/10",
  medium: "text-amber-600 dark:text-yellow-400 bg-yellow-400/10",
  hard: "text-red-400 bg-red-400/10",
};

const emptyForm = {
  subject: "physics" as "physics" | "biology" | "chemistry",
  category: "",
  difficulty: "medium" as "easy" | "medium" | "hard",
  questionText: "",
  options: ["", "", "", ""],
  correctIndex: 0,
  explanation: "",
  gameModeRestriction: "" as "" | "saboteur",
};

type Tab = "questions" | "categories";

export default function AdminPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <AdminContent />
      </AppLayout>
    </ProtectedRoute>
  );
}

function AdminContent() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState<Tab>("questions");

  const isAdmin = user && ADMIN_IDS.includes(user.id);

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[500px] space-y-4 text-center">
        <ShieldAlert className="w-20 h-20 text-destructive opacity-50" />
        <h1 className="text-3xl font-bold text-foreground">Access Denied</h1>
        <p className="text-muted-foreground max-w-md">This admin panel is restricted to authorized administrators only.</p>
        <Link href="/home">
          <Button variant="outline">Back to Home</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto w-full space-y-8 animate-in fade-in duration-500">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <LayoutDashboard className="w-5 h-5 text-primary" />
            <span className="text-xs font-bold text-primary uppercase tracking-wider">Admin Panel</span>
          </div>
          <h1 className="text-3xl font-bold text-foreground">Question Management</h1>
          <p className="text-muted-foreground mt-1">Manage the quiz question database and lesson categories</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-border pb-0">
        <button
          onClick={() => setTab("questions")}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors ${tab === "questions" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          <BookOpen className="w-4 h-4 inline mr-2" />Question Bank
        </button>
        <button
          onClick={() => setTab("categories")}
          className={`px-4 py-2 text-sm font-semibold border-b-2 transition-colors ${tab === "categories" ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}
        >
          <FolderOpen className="w-4 h-4 inline mr-2" />Lesson Categories
        </button>
      </div>

      {tab === "questions" && <QuestionsTab toast={toast} />}
      {tab === "categories" && <CategoriesTab toast={toast} />}
    </div>
  );
}

function QuestionsTab({ toast }: { toast: ReturnType<typeof useToast>["toast"] }) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterSubject, setFilterSubject] = useState("all");
  const [filterDifficulty, setFilterDifficulty] = useState("all");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterModeRestriction, setFilterModeRestriction] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [movingQuestion, setMovingQuestion] = useState<Question | null>(null);
  const [moveToCategory, setMoveToCategory] = useState("");
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [stats, setStats] = useState({ total: 0, physics: 0, biology: 0, chemistry: 0, easy: 0, medium: 0, hard: 0, saboteur: 0 });

  const fetchCategories = async () => {
    try {
      const data = await apiGet("/quiz/admin/categories");
      setCategories(Array.isArray(data) ? data : []);
    } catch {}
  };

  const fetchQuestions = async () => {
    try {
      const params = new URLSearchParams();
      if (filterSubject !== "all") params.set("subject", filterSubject);
      if (filterDifficulty !== "all") params.set("difficulty", filterDifficulty);
      if (filterCategory !== "all") params.set("category", filterCategory);
      if (filterModeRestriction !== "all") params.set("modeRestriction", filterModeRestriction);
      const data: Question[] = await apiGet(`/quiz/admin/questions?${params}`);
      setQuestions(data);

      const allData: Question[] = await apiGet("/quiz/admin/questions");
      setStats({
        total: allData.length,
        physics: allData.filter(q => q.subject === "physics").length,
        biology: allData.filter(q => q.subject === "biology").length,
        chemistry: allData.filter(q => q.subject === "chemistry").length,
        easy: allData.filter(q => q.difficulty === "easy").length,
        medium: allData.filter(q => q.difficulty === "medium").length,
        hard: allData.filter(q => q.difficulty === "hard").length,
        saboteur: allData.filter(q => q.gameModeRestriction === "saboteur").length,
      });
    } catch (err: any) {
      toast({ title: "Failed to load questions", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchCategories(); }, []);
  useEffect(() => { fetchQuestions(); }, [filterSubject, filterDifficulty, filterCategory, filterModeRestriction]);

  const openAdd = () => {
    setEditingQuestion(null);
    setForm({ ...emptyForm });
    setDialogOpen(true);
  };

  const openEdit = (q: Question) => {
    setEditingQuestion(q);
    setForm({
      subject: q.subject as any,
      category: q.category ?? "",
      difficulty: q.difficulty as any,
      questionText: q.questionText,
      options: [...q.options],
      correctIndex: q.correctIndex,
      explanation: q.explanation ?? "",
      gameModeRestriction: (q.gameModeRestriction as "" | "saboteur") ?? "",
    });
    setDialogOpen(true);
  };

  const openMove = (q: Question) => {
    setMovingQuestion(q);
    setMoveToCategory(q.category ?? "");
    setMoveDialogOpen(true);
  };

  const handleMoveCategory = async () => {
    if (!movingQuestion || !moveToCategory) return;
    setIsSaving(true);
    try {
      const cat = categories.find(c => c.name === moveToCategory);
      await apiPut(`/quiz/admin/questions/${movingQuestion.id}`, {
        category: moveToCategory,
        subject: cat?.subject ?? movingQuestion.subject,
      });
      toast({ title: "Question moved!", description: `Moved to "${moveToCategory}"` });
      setMoveDialogOpen(false);
      fetchQuestions();
    } catch (err: any) {
      toast({ title: "Failed to move", description: err.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async () => {
    if (!form.questionText.trim()) { toast({ title: "Question text is required", variant: "destructive" }); return; }
    if (form.options.some(o => !o.trim())) { toast({ title: "All 4 options must be filled", variant: "destructive" }); return; }

    setIsSaving(true);
    try {
      const body: any = {
        subject: form.subject,
        difficulty: form.difficulty,
        questionText: form.questionText.trim(),
        options: form.options.map(o => o.trim()),
        correctIndex: form.correctIndex,
        explanation: form.explanation.trim() || undefined,
        gameModeRestriction: form.gameModeRestriction || null,
      };
      if (form.category) body.category = form.category;

      if (editingQuestion) {
        await apiPut(`/quiz/admin/questions/${editingQuestion.id}`, body);
        toast({ title: "Question updated!" });
      } else {
        await apiPost("/quiz/admin/questions", body);
        toast({ title: "Question added!" });
      }

      setDialogOpen(false);
      fetchQuestions();
    } catch (err: any) {
      toast({ title: "Failed to save", description: err.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    setDeletingId(id);
    try {
      await apiDelete(`/quiz/admin/questions/${id}`);
      toast({ title: "Question deleted" });
      fetchQuestions();
    } catch (err: any) {
      toast({ title: "Failed to delete", description: err.message, variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  };

  const filtered = questions.filter(q =>
    searchText === "" || q.questionText.toLowerCase().includes(searchText.toLowerCase())
  );

  const groupedCategories: Record<string, CategoryItem[]> = {};
  for (const cat of categories) {
    if (!groupedCategories[cat.subject]) groupedCategories[cat.subject] = [];
    groupedCategories[cat.subject].push(cat);
  }

  const categoriesForSubject = form.subject ? categories.filter(c => c.subject === form.subject) : categories;

  return (
    <>
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: "Total", value: stats.total, color: "text-foreground" },
          { label: "Physics", value: stats.physics, color: "text-blue-400" },
          { label: "Biology", value: stats.biology, color: "text-green-400" },
          { label: "Chemistry", value: stats.chemistry, color: "text-purple-400" },
          { label: "Easy", value: stats.easy, color: "text-green-400" },
          { label: "Medium", value: stats.medium, color: "text-amber-600 dark:text-yellow-400" },
          { label: "Hard", value: stats.hard, color: "text-red-400" },
          { label: "🕵️ Saboteur", value: stats.saboteur, color: "text-violet-400" },
        ].map(s => (
          <Card key={s.label} className="glass-panel border-border text-center p-3">
            <div className={`text-2xl font-bold ${s.color}`}>{s.value}</div>
            <div className="text-xs text-muted-foreground mt-0.5">{s.label}</div>
          </Card>
        ))}
      </div>

      {/* Filters + Add */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search questions..."
            value={searchText}
            onChange={e => setSearchText(e.target.value)}
            className="pl-9 bg-foreground/5 border-border text-foreground"
          />
        </div>
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-44 bg-foreground/5 border-border text-foreground">
            <FolderOpen className="w-4 h-4 mr-2" /><SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent className="bg-card border-border text-foreground">
            <SelectItem value="all">All Categories</SelectItem>
            {Object.entries(groupedCategories).map(([subj, cats]) => (
              <div key={subj}>
                <div className="px-2 py-1 text-xs font-bold text-muted-foreground uppercase tracking-wider capitalize border-t border-border mt-1">{subj}</div>
                {cats.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
              </div>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterSubject} onValueChange={setFilterSubject}>
          <SelectTrigger className="w-36 bg-foreground/5 border-border text-foreground">
            <Filter className="w-4 h-4 mr-2" /><SelectValue placeholder="Subject" />
          </SelectTrigger>
          <SelectContent className="bg-card border-border text-foreground">
            <SelectItem value="all">All Subjects</SelectItem>
            <SelectItem value="physics">Physics</SelectItem>
            <SelectItem value="biology">Biology</SelectItem>
            <SelectItem value="chemistry">Chemistry</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterDifficulty} onValueChange={setFilterDifficulty}>
          <SelectTrigger className="w-36 bg-foreground/5 border-border text-foreground">
            <SelectValue placeholder="Difficulty" />
          </SelectTrigger>
          <SelectContent className="bg-card border-border text-foreground">
            <SelectItem value="all">All Levels</SelectItem>
            <SelectItem value="easy">Easy</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="hard">Hard</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterModeRestriction} onValueChange={setFilterModeRestriction}>
          <SelectTrigger className="w-40 bg-foreground/5 border-border text-foreground">
            <SelectValue placeholder="Mode" />
          </SelectTrigger>
          <SelectContent className="bg-card border-border text-foreground">
            <SelectItem value="all">All Modes</SelectItem>
            <SelectItem value="saboteur">🕵️ Saboteur Only</SelectItem>
            <SelectItem value="none">No Restriction</SelectItem>
          </SelectContent>
        </Select>
        <Button className="bg-primary hover:bg-primary/90 text-primary-foreground shrink-0" onClick={openAdd}>
          <Plus className="w-4 h-4 mr-2" /> Add Question
        </Button>
      </div>

      {/* Questions Table */}
      {isLoading ? (
        <div className="flex items-center justify-center min-h-[200px]">
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <BookOpen className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p>No questions found</p>
            </div>
          ) : (
            filtered.map((q) => {
              const SubjectIcon = SUBJECT_ICONS[q.subject] ?? BrainCircuit;
              return (
                <Card key={q.id} className="glass-panel border-border hover:border-border transition-colors">
                  <CardContent className="p-4">
                    <div className="flex gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 mb-2">
                          <span className="text-xs text-muted-foreground font-mono">#{q.id}</span>
                          <span className={`inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded ${SUBJECT_COLORS[q.subject] ?? "text-foreground bg-foreground/10"}`}>
                            <SubjectIcon className="w-3 h-3" />{q.subject}
                          </span>
                          {q.category && (
                            <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded bg-foreground/10 text-foreground/70">
                              <FolderOpen className="w-3 h-3" />{q.category}
                            </span>
                          )}
                          <span className={`text-xs font-bold px-2 py-0.5 rounded ${DIFFICULTY_COLORS[q.difficulty] ?? "text-foreground bg-foreground/10"}`}>
                            {q.difficulty}
                          </span>
                          {q.gameModeRestriction === "saboteur" && (
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-violet-400/15 text-violet-300">🕵️ saboteur</span>
                          )}
                        </div>
                        <p className="text-foreground font-medium text-sm mb-2 leading-snug">{q.questionText}</p>
                        <div className="grid grid-cols-2 gap-1">
                          {q.options.map((opt, i) => (
                            <div key={i} className={`text-xs px-2 py-1 rounded flex items-center gap-1.5 ${i === q.correctIndex ? "bg-green-500/15 text-green-400" : "text-muted-foreground bg-foreground/5"}`}>
                              {i === q.correctIndex ? <CheckCircle2 className="w-3 h-3 shrink-0" /> : <XCircle className="w-3 h-3 shrink-0 opacity-30" />}
                              <span className="truncate">{opt}</span>
                            </div>
                          ))}
                        </div>
                        {q.explanation && (
                          <p className="text-xs text-muted-foreground mt-2 italic">{q.explanation}</p>
                        )}
                      </div>
                      <div className="flex flex-col gap-2 shrink-0">
                        <Button variant="ghost" size="icon" className="w-8 h-8 hover:bg-foreground/10" title="Edit question" onClick={() => openEdit(q)}>
                          <Pencil className="w-4 h-4 text-muted-foreground" />
                        </Button>
                        <Button variant="ghost" size="icon" className="w-8 h-8 hover:bg-secondary/20 hover:text-secondary" title="Move to different category" onClick={() => openMove(q)}>
                          <ArrowRightLeft className="w-4 h-4 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="w-8 h-8 hover:bg-destructive/20 hover:text-destructive"
                          onClick={() => handleDelete(q.id)}
                          disabled={deletingId === q.id}
                        >
                          {deletingId === q.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4 text-muted-foreground" />}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(open) => !open && setDialogOpen(false)}>
        <DialogContent className="bg-card border-border text-foreground sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingQuestion ? "Edit Question" : "Add New Question"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-5 py-2">
            <div className="grid grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label>Subject</Label>
                <Select value={form.subject} onValueChange={v => setForm(f => ({ ...f, subject: v as any, category: "" }))}>
                  <SelectTrigger className="bg-foreground/5 border-border text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border text-foreground">
                    <SelectItem value="physics">Physics</SelectItem>
                    <SelectItem value="biology">Biology</SelectItem>
                    <SelectItem value="chemistry">Chemistry</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Category (Lesson)</Label>
                <Select value={form.category || "_none"} onValueChange={v => setForm(f => ({ ...f, category: v === "_none" ? "" : v }))}>
                  <SelectTrigger className="bg-foreground/5 border-border text-foreground">
                    <SelectValue placeholder="Pick category..." />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border text-foreground">
                    <SelectItem value="_none">No category</SelectItem>
                    {categoriesForSubject.map(cat => (
                      <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Difficulty</Label>
                <Select value={form.difficulty} onValueChange={v => setForm(f => ({ ...f, difficulty: v as any }))}>
                  <SelectTrigger className="bg-foreground/5 border-border text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border text-foreground">
                    <SelectItem value="easy">Easy</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="hard">Hard</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Mode Restriction <span className="text-muted-foreground text-xs">(optional — limits which game mode can use this question)</span></Label>
              <Select value={form.gameModeRestriction || "_none"} onValueChange={v => setForm(f => ({ ...f, gameModeRestriction: (v === "_none" ? "" : v) as "" | "saboteur" }))}>
                <SelectTrigger className="bg-foreground/5 border-border text-foreground">
                  <SelectValue placeholder="No restriction" />
                </SelectTrigger>
                <SelectContent className="bg-card border-border text-foreground">
                  <SelectItem value="_none">No restriction (available to all modes)</SelectItem>
                  <SelectItem value="saboteur">🕵️ Saboteur Mode Only</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Question Text</Label>
              <Textarea
                placeholder="Enter the question..."
                value={form.questionText}
                onChange={e => setForm(f => ({ ...f, questionText: e.target.value }))}
                className="bg-foreground/5 border-border text-foreground min-h-[80px] resize-none"
              />
            </div>

            <div className="space-y-3">
              <Label>Answer Options <span className="text-muted-foreground text-xs">(click circle to set correct answer)</span></Label>
              {form.options.map((opt, idx) => (
                <div key={idx} className={`flex items-center gap-3 p-2 rounded-lg border transition-colors ${form.correctIndex === idx ? "border-green-500/50 bg-green-500/10" : "border-border bg-foreground/5"}`}>
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, correctIndex: idx }))}
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${form.correctIndex === idx ? "border-green-500 bg-green-500" : "border-border hover:border-white/60"}`}
                  >
                    {form.correctIndex === idx && <div className="w-2 h-2 rounded-full bg-white" />}
                  </button>
                  <span className="font-mono text-muted-foreground font-bold text-sm w-5">{String.fromCharCode(65 + idx)}.</span>
                  <Input
                    placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                    value={opt}
                    onChange={e => {
                      const newOpts = [...form.options];
                      newOpts[idx] = e.target.value;
                      setForm(f => ({ ...f, options: newOpts }));
                    }}
                    className="bg-transparent border-0 text-foreground focus-visible:ring-0 focus-visible:ring-offset-0 p-0 h-auto"
                  />
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <Label>Explanation <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Textarea
                placeholder="Explain why the correct answer is correct..."
                value={form.explanation}
                onChange={e => setForm(f => ({ ...f, explanation: e.target.value }))}
                className="bg-foreground/5 border-border text-foreground min-h-[60px] resize-none"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <Button variant="ghost" className="flex-1 hover:bg-foreground/10" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button className="flex-1 bg-primary hover:bg-primary/90" onClick={handleSave} disabled={isSaving}>
                {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                {editingQuestion ? "Save Changes" : "Add Question"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Move Category Dialog */}
      <Dialog open={moveDialogOpen} onOpenChange={(open) => !open && setMoveDialogOpen(false)}>
        <DialogContent className="bg-card border-border text-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5 text-secondary" /> Move to Category
            </DialogTitle>
          </DialogHeader>
          {movingQuestion && (
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-lg bg-foreground/5 border border-border">
                <p className="text-sm text-foreground font-medium leading-snug">{movingQuestion.questionText}</p>
                <p className="text-xs text-muted-foreground mt-1">Currently in: <span className="text-foreground">{movingQuestion.category || "No category"}</span></p>
              </div>
              <div className="space-y-2">
                <Label>Move to Category</Label>
                <Select value={moveToCategory} onValueChange={setMoveToCategory}>
                  <SelectTrigger className="bg-foreground/5 border-border text-foreground">
                    <SelectValue placeholder="Pick category..." />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border text-foreground">
                    {Object.entries(
                      categories.reduce((acc, c) => {
                        if (!acc[c.subject]) acc[c.subject] = [];
                        acc[c.subject].push(c);
                        return acc;
                      }, {} as Record<string, CategoryItem[]>)
                    ).map(([subj, cats]) => (
                      <div key={subj}>
                        <div className="px-2 py-1 text-xs font-bold text-muted-foreground uppercase tracking-wider capitalize border-t border-border mt-1">{subj}</div>
                        {cats.map(cat => <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>)}
                      </div>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-3 pt-2">
                <Button variant="ghost" className="flex-1 hover:bg-foreground/10" onClick={() => setMoveDialogOpen(false)}>Cancel</Button>
                <Button className="flex-1 bg-secondary hover:bg-secondary/90 text-secondary-foreground" onClick={handleMoveCategory} disabled={isSaving || !moveToCategory}>
                  {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <ArrowRightLeft className="w-4 h-4 mr-2" />}
                  Move Question
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function CategoriesTab({ toast }: { toast: ReturnType<typeof useToast>["toast"] }) {
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newSubject, setNewSubject] = useState<"physics" | "biology" | "chemistry">("physics");
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchCategories = async () => {
    try {
      const data = await apiGet("/quiz/admin/categories");
      setCategories(Array.isArray(data) ? data : []);
    } catch (err: any) {
      toast({ title: "Failed to load categories", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchCategories(); }, []);

  const handleAdd = async () => {
    if (!newName.trim()) { toast({ title: "Category name required", variant: "destructive" }); return; }
    setIsSaving(true);
    try {
      await apiPost("/quiz/admin/categories", { name: newName.trim(), subject: newSubject });
      toast({ title: "Category created!", description: `"${newName.trim()}" added` });
      setAddOpen(false);
      setNewName("");
      fetchCategories();
    } catch (err: any) {
      toast({ title: "Failed to create", description: err.message, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (cat: CategoryItem) => {
    setDeletingId(cat.id);
    try {
      await apiDelete(`/quiz/admin/categories/${cat.id}`);
      toast({ title: "Category deleted", description: `"${cat.name}" removed` });
      fetchCategories();
    } catch (err: any) {
      toast({ title: "Failed to delete", description: err.message, variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  };

  const grouped: Record<string, CategoryItem[]> = {};
  for (const cat of categories) {
    if (!grouped[cat.subject]) grouped[cat.subject] = [];
    grouped[cat.subject].push(cat);
  }

  return (
    <>
      <div className="flex justify-between items-center">
        <p className="text-muted-foreground text-sm">{categories.length} categories total</p>
        <Button className="bg-primary hover:bg-primary/90" onClick={() => { setAddOpen(true); setNewName(""); }}>
          <Plus className="w-4 h-4 mr-2" /> Add Category
        </Button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-10 h-10 text-primary animate-spin" /></div>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped).map(([subject, cats]) => {
            const Icon = SUBJECT_ICONS[subject] ?? BrainCircuit;
            const colorClass = SUBJECT_COLORS[subject] ?? "text-foreground bg-foreground/10";
            return (
              <div key={subject}>
                <div className="flex items-center gap-3 mb-3">
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg capitalize ${colorClass}`}>
                    <Icon className="w-4 h-4" />{subject}
                  </span>
                  <span className="text-xs text-muted-foreground">{cats.length} categories</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {cats.map(cat => (
                    <Card key={cat.id} className="glass-panel border-border hover:border-border transition-colors">
                      <CardContent className="p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${colorClass}`}>
                            <FolderOpen className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground text-sm truncate">{cat.name}</p>
                            <p className="text-xs text-muted-foreground capitalize">{cat.subject}</p>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="w-8 h-8 shrink-0 hover:bg-destructive/20 hover:text-destructive"
                          onClick={() => handleDelete(cat)}
                          disabled={deletingId === cat.id}
                        >
                          {deletingId === cat.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4 text-muted-foreground" />}
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            );
          })}

          {categories.length === 0 && (
            <div className="text-center py-16 text-muted-foreground">
              <FolderOpen className="w-12 h-12 mx-auto mb-4 opacity-30" />
              <p>No categories yet — add your first one!</p>
            </div>
          )}
        </div>
      )}

      {/* Add Category Dialog */}
      <Dialog open={addOpen} onOpenChange={(open) => !open && setAddOpen(false)}>
        <DialogContent className="bg-card border-border text-foreground sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-primary" /> New Lesson Category
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Subject</Label>
              <Select value={newSubject} onValueChange={v => setNewSubject(v as any)}>
                <SelectTrigger className="bg-foreground/5 border-border text-foreground">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-card border-border text-foreground">
                  <SelectItem value="physics">Physics</SelectItem>
                  <SelectItem value="biology">Biology</SelectItem>
                  <SelectItem value="chemistry">Chemistry</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Category Name</Label>
              <Input
                placeholder="e.g. Thermodynamics"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                className="bg-foreground/5 border-border text-foreground"
                onKeyDown={e => e.key === "Enter" && handleAdd()}
                autoFocus
              />
            </div>
            <div className="flex gap-3 pt-2">
              <Button variant="ghost" className="flex-1 hover:bg-foreground/10" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button className="flex-1 bg-primary hover:bg-primary/90" onClick={handleAdd} disabled={isSaving}>
                {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Plus className="w-4 h-4 mr-2" />}
                Create Category
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
