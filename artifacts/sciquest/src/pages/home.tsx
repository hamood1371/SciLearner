import { AppLayout } from "@/components/layout";
import { ProtectedRoute } from "@/components/protected-route";
import { useAuth } from "@/hooks/use-auth";
import { useGetUserStats, getGetUserStatsQueryKey, useGetLeaderboard, getGetLeaderboardQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Link, useLocation } from "wouter";
import { BrainCircuit, Gamepad2, Trophy, Target, Zap, Activity, Medal, Play, FlaskConical, Atom, Dna, Sparkles, Upload } from "lucide-react";
import { playNavigate, playSubject } from "@/lib/sounds";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useStaggerIn } from "@/hooks/use-stagger-in";

export default function HomePage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <DashboardContent />
      </AppLayout>
    </ProtectedRoute>
  );
}

const SUBJECTS = [
  { id: "physics", label: "Physics", icon: Atom, color: "text-blue-400", border: "border-blue-400/30", bg: "bg-blue-400/10", glow: "hover:shadow-[0_0_20px_rgba(96,165,250,0.3)]" },
  { id: "biology", label: "Biology", icon: Dna, color: "text-green-400", border: "border-green-400/30", bg: "bg-green-400/10", glow: "hover:shadow-[0_0_20px_rgba(74,222,128,0.3)]" },
  { id: "chemistry", label: "Chemistry", icon: FlaskConical, color: "text-purple-400", border: "border-purple-400/30", bg: "bg-purple-400/10", glow: "hover:shadow-[0_0_20px_rgba(167,139,250,0.3)]" },
  { id: "mixed", label: "Mixed", icon: BrainCircuit, color: "text-primary", border: "border-primary/30", bg: "bg-primary/10", glow: "hover:shadow-[0_0_20px_hsl(var(--primary)/0.3)]" },
];

function DashboardContent() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const { data: stats, isLoading: statsLoading } = useGetUserStats({
    query: {
      enabled: !!user,
      queryKey: getGetUserStatsQueryKey()
    }
  });

  const { data: leaderboard, isLoading: leaderboardLoading } = useGetLeaderboard(
    { limit: 5 },
    { query: { queryKey: getGetLeaderboardQueryKey({ limit: 5 }) } }
  );

  const statsRef = useStaggerIn("[data-stagger]", [statsLoading], { delay: 60, duration: 380 });
  const cardsRef = useStaggerIn("[data-stagger]", [], { delay: 80, duration: 420, yOffset: 22 });

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground mb-1">
            Welcome back, <span className="text-gradient">{user?.username}</span>
          </h1>
          <p className="text-muted-foreground">Select a module and begin your next challenge.</p>
        </div>
      </header>

      {/* Stats Overview */}
      <div ref={statsRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div data-stagger><StatCard
          title="Total Score"
          value={stats?.totalScore?.toLocaleString() || "0"}
          icon={<Trophy className="w-5 h-5 text-amber-600 dark:text-yellow-400" />}
          loading={statsLoading}
        /></div>
        <div data-stagger><StatCard
          title="Accuracy"
          value={`${stats?.accuracyPercent || 0}%`}
          icon={<Target className="w-5 h-5 text-primary" />}
          loading={statsLoading}
        /></div>
        <div data-stagger><StatCard
          title="Games Played"
          value={stats?.gamesPlayed?.toString() || "0"}
          icon={<Activity className="w-5 h-5 text-secondary" />}
          loading={statsLoading}
        /></div>
        <div data-stagger><StatCard
          title="Best Subject"
          value={stats?.bestSubject ? stats.bestSubject.charAt(0).toUpperCase() + stats.bestSubject.slice(1) : "N/A"}
          icon={<BrainCircuit className="w-5 h-5 text-green-400" />}
          loading={statsLoading}
        /></div>
      </div>

      <div ref={cardsRef} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Actions */}
        <div className="col-span-1 lg:col-span-2 space-y-6" data-stagger>

          {/* Solo Quiz Card */}
          <Card
            className="glass-panel border-primary/20 relative overflow-hidden group cursor-pointer"
            onClick={() => { playNavigate(); setLocation("/quiz"); }}
          >
            <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
            <CardHeader>
              <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center mb-4">
                <BrainCircuit className="w-6 h-6 text-primary" />
              </div>
              <CardTitle className="text-2xl text-foreground">Solo Quiz</CardTitle>
              <CardDescription className="text-base text-muted-foreground">
                Pick a subject below and dive straight in — 10 questions, 30 seconds each.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                {SUBJECTS.map((subject) => {
                  const Icon = subject.icon;
                  return (
                    <div
                      key={subject.id}
                      onClick={(e) => { e.stopPropagation(); playSubject(); setLocation(`/quiz?subject=${subject.id}`); }}
                      className={`border ${subject.border} ${subject.bg} ${subject.glow} rounded-xl p-4 text-center cursor-pointer transition-all duration-200 hover:-translate-y-1 hover:scale-105 flex flex-col items-center gap-2`}
                    >
                      <Icon className={`w-6 h-6 ${subject.color}`} />
                      <span className={`text-sm font-semibold ${subject.color} capitalize`}>{subject.label}</span>
                    </div>
                  );
                })}
              </div>
              <Button
                size="lg"
                className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-[0_0_20px_hsl(var(--primary)/0.3)]"
                onClick={(e) => { e.stopPropagation(); playNavigate(); setLocation("/quiz"); }}
              >
                <Play className="w-4 h-4 mr-2 fill-current" />
                Browse All Subjects
              </Button>
            </CardContent>
          </Card>

          {/* Multiplayer Card */}
          <Card
            className="glass-panel border-primary/20 relative overflow-hidden group cursor-pointer"
            onClick={() => { playNavigate(); setLocation("/multiplayer"); }}
          >
            <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
            <CardHeader>
              <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center mb-4">
                <Gamepad2 className="w-6 h-6 text-primary" />
              </div>
              <CardTitle className="text-2xl text-foreground">Multiplayer Arena</CardTitle>
              <CardDescription className="text-base text-muted-foreground">
                Create a room or join one. Compete against others in real-time quiz battles.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="flex-1 flex items-center gap-3 bg-foreground/5 border border-border rounded-lg px-4 py-3 w-full">
                  <Activity className="w-5 h-5 text-primary animate-pulse" />
                  <div>
                    <div className="text-sm font-medium text-foreground">Rooms Available</div>
                    <div className="text-xs text-muted-foreground">Create private or join public rooms</div>
                  </div>
                </div>
                <Button
                  size="lg"
                  className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-[0_0_20px_hsl(var(--primary)/0.3)]"
                  onClick={(e) => { e.stopPropagation(); playNavigate(); setLocation("/multiplayer"); }}
                >
                  <Zap className="w-4 h-4 mr-2" />
                  Enter Arena
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* AI Study Card */}
          <Card
            className="glass-panel border-primary/20 relative overflow-hidden group cursor-pointer"
            onClick={() => { playNavigate(); setLocation("/ai-study"); }}
          >
            <div className="absolute inset-0 bg-gradient-to-br from-primary/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
            <CardHeader>
              <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center mb-4">
                <Sparkles className="w-6 h-6 text-primary" />
              </div>
              <CardTitle className="text-2xl text-foreground">AI Study Assistant</CardTitle>
              <CardDescription className="text-base text-muted-foreground">
                Upload any science file — PDF, image, or notes — and get an instant AI summary plus a custom quiz to test yourself.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="flex-1 flex items-center gap-3 bg-foreground/5 border border-border rounded-lg px-4 py-3 w-full">
                  <Upload className="w-5 h-5 text-primary" />
                  <div>
                    <div className="text-sm font-medium text-foreground">Supports PDF, Images, Text</div>
                    <div className="text-xs text-muted-foreground">AI-powered · Up to 50 MB</div>
                  </div>
                </div>
                <Button
                  size="lg"
                  className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground font-medium shadow-[0_0_20px_hsl(var(--primary)/0.3)]"
                  onClick={(e) => { e.stopPropagation(); playNavigate(); setLocation("/ai-study"); }}
                >
                  <Sparkles className="w-4 h-4 mr-2" />
                  Study Now
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Leaderboard Sidebar */}
        <div className="col-span-1 space-y-6" data-stagger>
          <Card className="glass-panel h-full flex flex-col">
            <CardHeader className="pb-4 border-b border-border">
              <div className="flex items-center justify-between">
                <CardTitle className="text-lg flex items-center gap-2 text-foreground">
                  <Medal className="w-5 h-5 text-amber-600 dark:text-yellow-400" />
                  Top Minds
                </CardTitle>
                <Link href="/leaderboard">
                  <span className="text-xs text-primary hover:text-primary/80 cursor-pointer uppercase tracking-wider font-bold">View All</span>
                </Link>
              </div>
            </CardHeader>
            <CardContent className="pt-4 flex-1">
              {leaderboardLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="flex items-center gap-3 animate-pulse">
                      <div className="w-6 h-6 rounded bg-foreground/10" />
                      <div className="w-8 h-8 rounded-full bg-foreground/10" />
                      <div className="h-4 bg-foreground/10 rounded w-24" />
                      <div className="ml-auto h-4 bg-foreground/10 rounded w-12" />
                    </div>
                  ))}
                </div>
              ) : leaderboard?.length ? (
                <div className="space-y-4">
                  {leaderboard.map((entry, index) => (
                    <div key={entry.userId} className="flex items-center gap-3 p-2 rounded-lg hover:bg-foreground/5 transition-colors">
                      <div className={`w-6 text-center font-bold text-sm ${index === 0 ? 'text-amber-600 dark:text-yellow-400' : index === 1 ? 'text-gray-400' : index === 2 ? 'text-amber-600' : 'text-muted-foreground'}`}>
                        #{entry.rank}
                      </div>
                      <Avatar className="w-8 h-8 border border-border">
                        <AvatarImage src={entry.avatarUrl || undefined} />
                        <AvatarFallback className="bg-primary/20 text-primary text-xs">{entry.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="font-medium text-foreground truncate flex-1">{entry.username}</div>
                      <div className="font-mono text-sm text-primary font-bold">{entry.score.toLocaleString()}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  <Trophy className="w-8 h-8 mx-auto mb-3 opacity-20" />
                  <p>No rankings yet.</p>
                  <p className="text-xs mt-1">Be the first to play!</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StatCard({ title, value, icon, loading }: { title: string, value: string, icon: React.ReactNode, loading: boolean }) {
  return (
    <Card className="glass-panel overflow-hidden relative">
      <CardContent className="p-6 flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-muted-foreground mb-1">{title}</p>
          {loading ? (
            <div className="h-8 w-24 bg-foreground/10 rounded animate-pulse" />
          ) : (
            <p className="text-3xl font-bold text-foreground tracking-tight">{value}</p>
          )}
        </div>
        <div className="w-12 h-12 rounded-2xl bg-foreground/5 flex items-center justify-center">
          {icon}
        </div>
      </CardContent>
    </Card>
  );
}
