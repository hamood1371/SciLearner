import { useState } from "react";
import { Link } from "wouter";
import { ParticlesBackground } from "@/components/particles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrainCircuit, ArrowLeft, Loader2, Mail, CheckCircle2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

export default function ForgotPasswordPage() {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Something went wrong");
      }

      const data = await res.json().catch(() => ({}));
      if (data.devResetUrl) setDevResetUrl(data.devResetUrl);
      setSent(true);
    } catch (err: any) {
      toast({
        title: "Failed to send reset email",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex relative bg-background overflow-hidden">
      <ParticlesBackground />

      <div className="flex-1 flex items-center justify-center p-6 z-10">
        <div className="w-full max-w-md">
          <Link href="/login">
            <Button variant="ghost" className="mb-8 text-muted-foreground hover:text-foreground -ml-4">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Sign In
            </Button>
          </Link>

          <div className="glass-panel p-8 md:p-10 rounded-3xl border border-border shadow-2xl relative overflow-hidden">
            <div className="absolute -top-32 -right-32 w-64 h-64 bg-primary/20 blur-[100px] rounded-full pointer-events-none" />
            <div className="absolute -bottom-32 -left-32 w-64 h-64 bg-secondary/20 blur-[100px] rounded-full pointer-events-none" />

            <div className="relative z-10">
              {sent ? (
                <div className="text-center">
                  <div className="w-16 h-16 rounded-2xl bg-green-500/20 border border-green-500/30 flex items-center justify-center mx-auto mb-6">
                    <CheckCircle2 className="w-8 h-8 text-green-500" />
                  </div>
                  <h1 className="text-2xl font-bold text-foreground mb-3">
                    {devResetUrl ? "Reset link ready" : "Check your inbox"}
                  </h1>
                  {devResetUrl ? (
                    <>
                      <p className="text-muted-foreground text-sm leading-relaxed mb-4">
                        Email delivery isn't set up yet, so here is your password reset link directly. It expires in <span className="text-foreground font-medium">1 hour</span>.
                      </p>
                      <a
                        href={devResetUrl}
                        className="block w-full text-center py-3 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm transition-colors mb-4 shadow-[0_0_20px_hsl(var(--primary)/0.3)]"
                      >
                        Click Here to Reset Password
                      </a>
                      <div className="rounded-xl bg-foreground/5 border border-border p-3 mb-6 text-left">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">Or copy this link:</p>
                        <p className="text-[11px] text-primary break-all font-mono select-all">{devResetUrl}</p>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-muted-foreground text-sm leading-relaxed mb-2">
                        If <span className="text-foreground font-medium">{email}</span> is registered, we've sent a password reset link.
                      </p>
                      <p className="text-muted-foreground text-sm leading-relaxed mb-8">
                        The link expires in <span className="text-foreground font-medium">1 hour</span>. Check your spam folder if you don't see it.
                      </p>
                    </>
                  )}
                  <Link href="/login">
                    <Button className="w-full h-11 bg-foreground/10 hover:bg-foreground/20 text-foreground border border-border">
                      Return to Sign In
                    </Button>
                  </Link>
                </div>
              ) : (
                <>
                  <div className="flex flex-col items-center mb-8">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-[0_0_30px_hsl(var(--primary)/0.3)] mb-6">
                      <BrainCircuit className="w-8 h-8 text-foreground" />
                    </div>
                    <h1 className="text-2xl font-bold text-foreground mb-2">Forgot your password?</h1>
                    <p className="text-muted-foreground text-center text-sm leading-relaxed">
                      Enter your email address and we'll send you a link to reset your password.
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-foreground/80">Email address</label>
                      <div className="relative">
                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                        <Input
                          type="email"
                          placeholder="scientist@example.com"
                          value={email}
                          onChange={e => setEmail(e.target.value)}
                          required
                          className="pl-10 bg-foreground/5 border-border h-12 focus-visible:ring-primary text-foreground"
                          autoFocus
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      className="w-full h-12 text-base font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_hsl(var(--primary)/0.3)] mt-2"
                      disabled={isLoading || !email.trim()}
                    >
                      {isLoading ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        "Send Reset Link"
                      )}
                    </Button>
                  </form>

                  <div className="mt-6 text-center text-muted-foreground text-sm">
                    Remembered it?{" "}
                    <Link href="/login">
                      <span className="text-primary hover:text-primary/80 font-medium cursor-pointer transition-colors">Sign In</span>
                    </Link>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
