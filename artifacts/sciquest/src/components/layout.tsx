import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { ParticlesBackground } from "@/components/particles";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { 
  LogOut, 
  Home, 
  User, 
  Trophy, 
  Gamepad2, 
  BrainCircuit, 
  Menu,
  Sun,
  Moon,
  Users,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX
} from "lucide-react";
import { useState } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useTheme } from "@/hooks/use-theme";
import { useAccent, ACCENTS } from "@/hooks/use-accent";
import { FriendsBarToggle } from "@/components/friends-bar";
import { useSocial } from "@/hooks/use-social";
import { isMuted, toggleMuted } from "@/lib/sounds";

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const { accent, setAccent } = useAccent();
  const [location] = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [muted, setMutedState] = useState(() => isMuted());
  const { pendingIncoming, friendsOpen, setFriendsOpen } = useSocial();

  const handleToggleMute = () => {
    const next = toggleMuted();
    setMutedState(next);
  };

  const navBefore = [
    { name: "Dashboard", href: "/home", icon: Home },
    { name: "Solo Quiz", href: "/quiz", icon: BrainCircuit },
    { name: "Multiplayer", href: "/multiplayer", icon: Gamepad2 },
    { name: "AI Study", href: "/ai-study", icon: Sparkles },
    { name: "Profile", href: "/profile", icon: User },
  ];
  const navAfter = [
    { name: "Leaderboard", href: "/leaderboard", icon: Trophy },
    ...(user && [1, 2].includes(user.id) ? [{ name: "Admin Panel", href: "/admin", icon: ShieldCheck }] : []),
  ];

  const NavItem = ({ item, onClick }: { item: { name: string; href: string; icon: React.ElementType }; onClick?: () => void }) => {
    const isActive = location === item.href || location.startsWith(`${item.href}/`);
    return (
      <Link href={item.href} onClick={onClick}>
        <div className={`flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all cursor-pointer ${
          isActive 
            ? "bg-foreground/10 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.1)] glow-primary" 
            : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
        }`}>
          <item.icon className="w-5 h-5" />
          <span className="font-medium">{item.name}</span>
        </div>
      </Link>
    );
  };

  const FriendsNavButton = ({ onClick }: { onClick?: () => void }) => (
    <button
      onClick={() => { setFriendsOpen(!friendsOpen); onClick?.(); }}
      className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all cursor-pointer ${
        friendsOpen
          ? "bg-foreground/10 text-secondary shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
          : "text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
      }`}
    >
      <Users className="w-5 h-5" />
      <span className="font-medium">Friends</span>
      {pendingIncoming.length > 0 && (
        <span className="ml-auto w-5 h-5 rounded-full bg-red-500 text-foreground text-[10px] font-bold flex items-center justify-center">
          {pendingIncoming.length}
        </span>
      )}
    </button>
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row relative overflow-hidden">
      <ParticlesBackground />
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 flex-col border-r border-border bg-card/40 backdrop-blur-xl z-10 p-4">
        <Link href="/home">
          <div className="flex items-center gap-3 mb-8 px-2 cursor-pointer hover:opacity-80 transition-opacity">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shrink-0 shadow-[0_0_20px_-5px_hsl(var(--primary))]">
              <BrainCircuit className="w-6 h-6 text-foreground" />
            </div>
            <span className="text-xl font-bold tracking-tight text-gradient">SciLearner</span>
          </div>
        </Link>

        <nav className="flex-1 space-y-1">
          {navBefore.map(item => <NavItem key={item.name} item={item} />)}
          <FriendsNavButton />
          {navAfter.map(item => <NavItem key={item.name} item={item} />)}
        </nav>

        {/* Theme Toggle */}
        <button
          onClick={toggle}
          className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground transition-all group"
          aria-label="Toggle theme"
        >
          <div className="relative w-5 h-5">
            <Sun className="absolute inset-0 w-5 h-5 transition-all duration-300 rotate-0 scale-100 dark:rotate-90 dark:scale-0" />
            <Moon className="absolute inset-0 w-5 h-5 transition-all duration-300 rotate-90 scale-0 dark:rotate-0 dark:scale-100" />
          </div>
          <span className="font-medium">{theme === "dark" ? "Light Mode" : "Dark Mode"}</span>
        </button>

        {/* Mute Toggle */}
        <button
          onClick={handleToggleMute}
          className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground transition-all group"
          aria-label={muted ? "Unmute sounds" : "Mute sounds"}
        >
          {muted
            ? <VolumeX className="w-5 h-5" />
            : <Volume2 className="w-5 h-5" />
          }
          <span className="font-medium">{muted ? "Sounds Off" : "Sounds On"}</span>
        </button>

        {/* Accent Color Picker */}
        <div className="px-3 py-2">
          <p className="text-xs text-muted-foreground font-medium mb-2">Accent color</p>
          <div className="flex items-center gap-1.5 flex-wrap">
            {ACCENTS.map(a => (
              <button
                key={a.key}
                onClick={() => setAccent(a.key)}
                aria-label={a.label}
                title={a.label}
                className="w-6 h-6 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{
                  backgroundColor: a.hex,
                  boxShadow: accent.key === a.key ? `0 0 0 2px hsl(var(--background)), 0 0 0 4px ${a.hex}` : "none",
                  transform: accent.key === a.key ? "scale(1.15)" : "scale(1)",
                }}
              />
            ))}
          </div>
        </div>

        {user && (
          <div className="border-t border-border pt-4 flex flex-col gap-2">
            <Link href="/profile">
              <div className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-foreground/5 cursor-pointer transition-colors">
                <Avatar className="w-10 h-10 border border-border">
                  <AvatarImage src={user.avatarUrl || undefined} />
                  <AvatarFallback className="bg-primary/20 text-primary">{user.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{user.username}</p>
                  <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                </div>
              </div>
            </Link>
            <Button variant="ghost" className="w-full justify-start text-muted-foreground hover:text-destructive hover:bg-destructive/10" onClick={logout}>
              <LogOut className="w-4 h-4 mr-2" />
              Sign out
            </Button>
          </div>
        )}
      </aside>
      {/* Mobile Header */}
      <header className="md:hidden flex items-center justify-between p-4 border-b border-border bg-card/40 backdrop-blur-xl z-20 sticky top-0">
        <Link href="/home">
          <div className="flex items-center gap-2 cursor-pointer">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center shrink-0">
              <BrainCircuit className="w-5 h-5 text-foreground" />
            </div>
            <span className="text-lg font-bold tracking-tight text-gradient">SciLearn</span>
          </div>
        </Link>

        <div className="flex items-center gap-1">
          <FriendsBarToggle />
          <Button variant="ghost" size="icon" onClick={handleToggleMute} aria-label={muted ? "Unmute" : "Mute"}>
            {muted
              ? <VolumeX className="w-5 h-5 text-muted-foreground" />
              : <Volume2 className="w-5 h-5 text-muted-foreground" />}
          </Button>
          <Button variant="ghost" size="icon" onClick={toggle} aria-label="Toggle theme">
            {theme === "dark"
              ? <Sun className="w-5 h-5 text-muted-foreground" />
              : <Moon className="w-5 h-5 text-muted-foreground" />}
          </Button>

          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="w-6 h-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-72 bg-background border-r border-border p-0 flex flex-col">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center shrink-0">
                    <BrainCircuit className="w-5 h-5 text-foreground" />
                  </div>
                  <span className="text-lg font-bold tracking-tight text-gradient">SciLearn</span>
                </div>
              </div>
              
              <nav className="flex-1 p-4 space-y-1">
                {navBefore.map(item => <NavItem key={item.name} item={item} onClick={() => setIsMobileMenuOpen(false)} />)}
                <FriendsNavButton onClick={() => setIsMobileMenuOpen(false)} />
                {navAfter.map(item => <NavItem key={item.name} item={item} onClick={() => setIsMobileMenuOpen(false)} />)}
              </nav>

              {/* Mobile Accent Picker */}
              <div className="px-4 pb-3 border-t border-border pt-3">
                <p className="text-xs text-muted-foreground font-medium mb-2">Accent color</p>
                <div className="flex items-center gap-2 flex-wrap">
                  {ACCENTS.map(a => (
                    <button
                      key={a.key}
                      onClick={() => setAccent(a.key)}
                      aria-label={a.label}
                      title={a.label}
                      className="w-7 h-7 rounded-full transition-all"
                      style={{
                        backgroundColor: a.hex,
                        boxShadow: accent.key === a.key ? `0 0 0 2px hsl(var(--background)), 0 0 0 4px ${a.hex}` : "none",
                        transform: accent.key === a.key ? "scale(1.15)" : "scale(1)",
                      }}
                    />
                  ))}
                </div>
              </div>

              {user && (
                <div className="p-4 border-t border-border">
                  <div className="flex items-center gap-3 mb-4">
                    <Avatar className="w-10 h-10 border border-border">
                      <AvatarImage src={user.avatarUrl || undefined} />
                      <AvatarFallback className="bg-primary/20 text-primary">{user.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{user.username}</p>
                      <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                    </div>
                  </div>
                  <Button variant="outline" className="w-full text-destructive border-destructive/30 hover:bg-destructive/10" onClick={() => {
                    setIsMobileMenuOpen(false);
                    logout();
                  }}>
                    <LogOut className="w-4 h-4 mr-2" />
                    Sign out
                  </Button>
                </div>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </header>
      {/* Main Content Area */}
      <main className="flex-1 overflow-y-auto relative z-10 p-4 md:p-8">
        <div className="max-w-6xl mx-auto h-full flex flex-col">
          {children}
        </div>
      </main>
    </div>
  );
}
