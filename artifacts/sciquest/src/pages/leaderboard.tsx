import { AppLayout } from "@/components/layout";
import { ProtectedRoute } from "@/components/protected-route";
import { useGetLeaderboard, getGetLeaderboardQueryKey, GetLeaderboardSubject } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Trophy, Medal, Star, Flame } from "lucide-react";
import { useState } from "react";
import { useStaggerIn } from "@/hooks/use-stagger-in";

export default function LeaderboardPage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <LeaderboardContent />
      </AppLayout>
    </ProtectedRoute>
  );
}

function LeaderboardContent() {
  const [subject, setSubject] = useState<GetLeaderboardSubject | undefined>(undefined);

  const { data: leaderboard, isLoading } = useGetLeaderboard(
    { subject, limit: 50 },
    { 
      query: { 
        queryKey: getGetLeaderboardQueryKey({ subject, limit: 50 }),
        refetchInterval: 30000
      } 
    }
  );

  const rowsRef = useStaggerIn(":scope > div", [subject, isLoading, leaderboard?.length], { delay: 30, duration: 280, yOffset: 10 });

  return (
    <div className="max-w-4xl mx-auto w-full space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <header className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-yellow-400/10 border border-yellow-400/20 mb-4 shadow-[0_0_30px_rgba(250,204,21,0.2)]">
          <Trophy className="w-8 h-8 text-amber-600 dark:text-yellow-400" />
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-foreground mb-2">Global Rankings</h1>
        <p className="text-xl text-muted-foreground">The most brilliant minds in the website.</p>
      </header>
      <Tabs defaultValue="all" onValueChange={(v) => setSubject(v === 'all' ? undefined : v as GetLeaderboardSubject)} className="w-full">
        <TabsList className="grid grid-cols-2 md:grid-cols-5 w-full bg-foreground/5 border border-border p-1 rounded-xl h-auto mb-8">
          <TabsTrigger value="all" className="rounded-lg py-2.5 data-[state=active]:bg-foreground/10 data-[state=active]:text-foreground">All Subjects</TabsTrigger>
          <TabsTrigger value="physics" className="rounded-lg py-2.5 data-[state=active]:bg-blue-400/20 data-[state=active]:text-blue-500">Physics</TabsTrigger>
          <TabsTrigger value="biology" className="rounded-lg py-2.5 data-[state=active]:bg-green-400/20 data-[state=active]:text-green-600">Biology</TabsTrigger>
          <TabsTrigger value="chemistry" className="rounded-lg py-2.5 data-[state=active]:bg-purple-400/20 data-[state=active]:text-purple-500">Chemistry</TabsTrigger>
          <TabsTrigger value="mixed" className="rounded-lg py-2.5 data-[state=active]:bg-primary/20 data-[state=active]:text-primary">Mixed</TabsTrigger>
        </TabsList>

        <Card className="glass-panel overflow-hidden">
            {/* Table Header */}
            <div className="grid grid-cols-[40px_1fr_100px_80px] md:grid-cols-[60px_1fr_150px_120px] gap-4 p-4 border-b border-border bg-foreground/5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <div className="text-center">Rank</div>
              <div>Subject Identity</div>
              <div className="text-right">Score</div>
              <div className="text-right hidden md:block">Games</div>
              <div className="text-right md:hidden">Plays</div>
            </div>

            <CardContent className="p-0">
              {isLoading ? (
                <div className="divide-y divide-border">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                    <div key={i} className="grid grid-cols-[40px_1fr_100px_80px] md:grid-cols-[60px_1fr_150px_120px] gap-4 p-4 items-center animate-pulse">
                      <div className="h-6 w-6 bg-foreground/10 rounded mx-auto" />
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-foreground/10" />
                        <div className="h-4 w-24 bg-foreground/10 rounded" />
                      </div>
                      <div className="h-5 w-16 bg-foreground/10 rounded ml-auto" />
                      <div className="h-5 w-12 bg-foreground/10 rounded ml-auto" />
                    </div>
                  ))}
                </div>
              ) : leaderboard && leaderboard.length > 0 ? (
                <div ref={rowsRef} className="divide-y divide-border">
                  {leaderboard.map((entry, index) => {
                    const isTop3 = index < 3;
                    const rowClasses = isTop3
                      ? `bg-foreground/5 hover:bg-foreground/10 transition-colors relative`
                      : `hover:bg-foreground/5 transition-colors relative`;

                    return (
                      <div key={entry.userId} className={rowClasses}>
                        {isTop3 && (
                          <div className={`absolute left-0 top-0 bottom-0 w-1 ${
                            index === 0 ? 'bg-yellow-400 shadow-[0_0_10px_rgba(250,204,21,0.5)]' :
                            index === 1 ? 'bg-gray-400' :
                            'bg-amber-600'
                          }`} />
                        )}

                        <div className="grid grid-cols-[40px_1fr_100px_80px] md:grid-cols-[60px_1fr_150px_120px] gap-4 p-4 items-center">
                          <div className="text-center flex justify-center">
                            {index === 0 ? <Medal className="w-6 h-6 text-amber-600 dark:text-yellow-400 drop-shadow-md" /> :
                             index === 1 ? <Medal className="w-6 h-6 text-gray-400" /> :
                             index === 2 ? <Medal className="w-6 h-6 text-amber-600" /> :
                             <span className="font-mono text-muted-foreground text-sm font-medium">{entry.rank}</span>}
                          </div>

                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar className={`w-10 h-10 border ${isTop3 ? 'border-foreground/20' : 'border-transparent'}`}>
                              <AvatarImage src={entry.avatarUrl || undefined} />
                              <AvatarFallback className="bg-primary/20 text-primary text-xs">
                                {entry.username.substring(0, 2).toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="truncate">
                              <div className={`font-bold truncate ${isTop3 ? 'text-foreground' : 'text-foreground/80'}`}>
                                {entry.username}
                              </div>
                              {index === 0 && <div className="text-[10px] text-yellow-500 font-bold uppercase tracking-wider flex items-center gap-1"><Star className="w-3 h-3 fill-current" /> Grandmaster</div>}
                            </div>
                          </div>

                          <div className="text-right">
                            <div className={`font-mono text-lg tracking-tight ${isTop3 ? 'text-primary font-bold' : 'text-primary/80 font-medium'}`}>
                              {entry.score.toLocaleString()}
                            </div>
                          </div>

                          <div className="text-right text-muted-foreground font-mono text-sm">
                            {entry.gamesPlayed}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-12 text-center text-muted-foreground border-t border-border border-dashed">
                  <Flame className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p className="text-lg">No rankings available yet.</p>
                  <p className="text-sm">Complete modules to set the first score.</p>
                </div>
              )}
            </CardContent>
          </Card>
      </Tabs>
    </div>
  );
}
