import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ParticlesBackground } from "@/components/particles";
import { BrainCircuit, Zap, Globe, Trophy, ArrowRight, Sparkles } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-[100dvh] flex flex-col relative overflow-hidden bg-background text-foreground">
      <ParticlesBackground />
      <header className="absolute top-0 w-full z-20 px-6 py-6 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary/80 to-secondary/80 flex items-center justify-center">
            <BrainCircuit className="w-6 h-6 text-white" />
          </div>
          <span className="text-2xl font-bold tracking-tight text-gradient">SciLearner</span>
        </div>
        <div className="flex gap-4">
          <Link href="/login">
            <Button variant="ghost" className="text-muted-foreground hover:text-foreground">Sign In</Button>
          </Link>
          <Link href="/register">
            <Button className="bg-foreground text-background hover:bg-foreground/90 shadow-[0_0_20px_rgba(0,0,0,0.2)] font-medium">
              Join Now
            </Button>
          </Link>
        </div>
      </header>
      <main className="flex-1 flex flex-col items-center justify-center z-10 px-6 mt-20 md:mt-0">
        <div className="max-w-4xl mx-auto text-center space-y-8">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-primary/25 bg-primary/8 text-primary font-medium text-sm mb-6">
            <Zap className="w-4 h-4" />
            <span>The Next Generation Science Arena</span>
          </div>
          
          <h1 className="text-5xl md:text-7xl font-bold tracking-tighter leading-tight text-foreground drop-shadow-lg">
            Master the Universe,<br/>
            <span className="text-gradient">One Question at a Time.</span>
          </h1>
          
          <p className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Step into a high-stakes arena of knowledge. Challenge yourself in solo physics, biology, and chemistry modules, or battle minds worldwide in real-time multiplayer arenas.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-8">
            <Link href="/register">
              <Button size="lg" className="w-full sm:w-auto h-14 px-8 text-lg bg-primary hover:bg-primary/90 text-primary-foreground transition-all hover:scale-105 group">
                Enter the Arena
                <ArrowRight className="w-5 h-5 ml-2 group-hover:translate-x-1 transition-transform" />
              </Button>
            </Link>
            <Link href="/login">
              <Button size="lg" variant="outline" className="w-full sm:w-auto h-14 px-8 text-lg border-border bg-foreground/5 hover:bg-foreground/10 backdrop-blur-md">
                I already have an account
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 max-w-6xl mx-auto mt-24 mb-16 px-4">
          <FeatureCard 
            icon={<BrainCircuit className="w-8 h-8 text-primary" />}
            title="Solo Modules"
            description="Deep dive into physics, chemistry, and biology tracks to sharpen your knowledge."
          />
          <FeatureCard 
            icon={<Globe className="w-8 h-8 text-secondary" />}
            title="Global Multiplayer"
            description="Create or join real-time rooms. Face off against other minds in live science showdowns."
          />
          <FeatureCard 
            icon={<Sparkles className="w-8 h-8 text-cyan-400" />}
            title="AI Study Assistant"
            description="Upload any science file — PDF, image, or notes — and get an instant summary and custom quiz."
          />
          <FeatureCard 
            icon={<Trophy className="w-8 h-8 text-amber-600 dark:text-yellow-400" />}
            title="Live Leaderboards"
            description="Earn points, climb the global ranks, and prove you have the sharpest mind in the arena."
          />
        </div>

        <p className="text-center text-muted-foreground/50 text-xs pb-8 px-4">
          Made by Youssef Mohammed Mujahed and Mohammed Diyaelhag Omar
        </p>
      </main>
      <div className="absolute bottom-0 left-0 right-0 h-64 bg-gradient-to-t from-background to-transparent z-0 pointer-events-none" />
    </div>
  );
}

function FeatureCard({ icon, title, description }: { icon: React.ReactNode, title: string, description: string }) {
  return (
    <div className="glass-panel p-8 rounded-2xl flex flex-col items-center text-center group hover:-translate-y-2 transition-all duration-300">
      <div className="w-16 h-16 rounded-2xl bg-foreground/5 flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
        {icon}
      </div>
      <h3 className="text-xl font-bold mb-3 text-foreground">{title}</h3>
      <p className="text-muted-foreground leading-relaxed">{description}</p>
    </div>
  );
}
