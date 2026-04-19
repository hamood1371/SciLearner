import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { ThemeProvider } from "@/hooks/use-theme";
import { AccentProvider } from "@/hooks/use-accent";
import { SocialProvider } from "@/hooks/use-social";
import { FriendsBar } from "@/components/friends-bar";
import { ChatPanel } from "@/components/chat-panel";
import { GlobalInteractionsProvider } from "@/hooks/use-global-interactions";

// Pages
import NotFound from "@/pages/not-found";
import LandingPage from "@/pages/landing";
import LoginPage from "@/pages/login";
import RegisterPage from "@/pages/register";
import ForgotPasswordPage from "@/pages/forgot-password";
import ResetPasswordPage from "@/pages/reset-password";
import HomePage from "@/pages/home";
import ProfilePage from "@/pages/profile";
import QuizPage from "@/pages/quiz";
import MultiplayerPage from "@/pages/multiplayer";
import CreateRoomPage from "@/pages/create-room";
import RoomPage from "@/pages/room";
import LeaderboardPage from "@/pages/leaderboard";
import AdminPage from "@/pages/admin";
import AIStudyPage from "@/pages/ai-study";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function Router() {
  return (
    <Switch>
      <Route path="/" component={LandingPage} />
      <Route path="/login" component={LoginPage} />
      <Route path="/register" component={RegisterPage} />
      <Route path="/forgot-password" component={ForgotPasswordPage} />
      <Route path="/reset-password" component={ResetPasswordPage} />
      <Route path="/home" component={HomePage} />
      <Route path="/profile" component={ProfilePage} />
      <Route path="/quiz" component={QuizPage} />
      <Route path="/multiplayer" component={MultiplayerPage} />
      <Route path="/multiplayer/create" component={CreateRoomPage} />
      <Route path="/multiplayer/room/:code" component={RoomPage} />
      <Route path="/leaderboard" component={LeaderboardPage} />
      <Route path="/admin" component={AdminPage} />
      <Route path="/ai-study" component={AIStudyPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function SocialLayer() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <FriendsBar />
      <ChatPanel />
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AccentProvider>
          <TooltipProvider>
            <GlobalInteractionsProvider>
              <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
                <AuthProvider>
                  <SocialProvider>
                    <Router />
                    <SocialLayer />
                  </SocialProvider>
                </AuthProvider>
              </WouterRouter>
              <Toaster />
            </GlobalInteractionsProvider>
          </TooltipProvider>
        </AccentProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
