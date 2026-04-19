import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { ParticlesBackground } from "@/components/particles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrainCircuit, ArrowLeft, Loader2, CheckCircle2, XCircle, Eye, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") || "";

export default function ResetPasswordPage() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();
  const [token, setToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [invalidToken, setInvalidToken] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("token");
    if (!t) {
      setInvalidToken(true);
      return;
    }
    setToken(t);

    // Verify token is valid
    fetch(`${BASE_URL}/api/auth/verify-reset-token?token=${t}`)
      .then(r => { if (!r.ok) setInvalidToken(true); })
      .catch(() => setInvalidToken(true));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (newPassword.length < 8) {
      toast({ title: "Password too short", description: "Password must be at least 8 characters.", variant: "destructive" });
      return;
    }

    if (newPassword !== confirmPassword) {
      toast({ title: "Passwords don't match", description: "Please make sure both passwords are the same.", variant: "destructive" });
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to reset password");

      setDone(true);
      setTimeout(() => setLocation("/login"), 3000);
    } catch (err: any) {
      toast({ title: "Reset failed", description: err.message, variant: "destructive" });
    } finally {
      setIsLoading(false);
    }
  };

  const passwordStrength = (pw: string) => {
    if (!pw) return null;
    if (pw.length < 6) return { level: 0, label: "Too short", color: "bg-red-500" };
    if (pw.length < 8) return { level: 1, label: "Weak", color: "bg-red-400" };
    const hasLetter = /[a-zA-Z]/.test(pw);
    const hasNumber = /\d/.test(pw);
    const hasSpecial = /[^a-zA-Z0-9]/.test(pw);
    const score = (hasLetter ? 1 : 0) + (hasNumber ? 1 : 0) + (hasSpecial ? 1 : 0);
    if (score === 1) return { level: 2, label: "Fair", color: "bg-amber-600 dark:bg-yellow-400" };
    if (score === 2) return { level: 3, label: "Good", color: "bg-green-500" };
    return { level: 4, label: "Strong", color: "bg-green-400" };
  };

  const strength = passwordStrength(newPassword);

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
              {invalidToken ? (
                <div className="text-center">
                  <div className="w-16 h-16 rounded-2xl bg-destructive/20 border border-destructive/30 flex items-center justify-center mx-auto mb-6">
                    <XCircle className="w-8 h-8 text-destructive" />
                  </div>
                  <h1 className="text-2xl font-bold text-foreground mb-3">Link Expired or Invalid</h1>
                  <p className="text-muted-foreground text-sm leading-relaxed mb-8">
                    This password reset link has expired or already been used. Please request a new one.
                  </p>
                  <Link href="/forgot-password">
                    <Button className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground">
                      Request a New Link
                    </Button>
                  </Link>
                </div>
              ) : done ? (
                <div className="text-center">
                  <div className="w-16 h-16 rounded-2xl bg-green-500/20 border border-green-500/30 flex items-center justify-center mx-auto mb-6">
                    <CheckCircle2 className="w-8 h-8 text-green-500" />
                  </div>
                  <h1 className="text-2xl font-bold text-foreground mb-3">Password Updated!</h1>
                  <p className="text-muted-foreground text-sm leading-relaxed mb-8">
                    Your password has been successfully reset. Redirecting you to sign in...
                  </p>
                  <Link href="/login">
                    <Button className="w-full h-11 bg-primary hover:bg-primary/90 text-primary-foreground">
                      Go to Sign In
                    </Button>
                  </Link>
                </div>
              ) : (
                <>
                  <div className="flex flex-col items-center mb-8">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-[0_0_30px_hsl(var(--primary)/0.3)] mb-6">
                      <BrainCircuit className="w-8 h-8 text-foreground" />
                    </div>
                    <h1 className="text-2xl font-bold text-foreground mb-2">Set a new password</h1>
                    <p className="text-muted-foreground text-center text-sm">
                      Choose a strong password for your SciLearn account.
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-2">
                      <label className="text-sm font-medium text-foreground/80">New password</label>
                      <div className="relative">
                        <Input
                          type={showPassword ? "text" : "password"}
                          placeholder="At least 8 characters"
                          value={newPassword}
                          onChange={e => setNewPassword(e.target.value)}
                          required
                          minLength={8}
                          className="pr-10 bg-foreground/5 border-border h-12 focus-visible:ring-primary text-foreground"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      {strength && (
                        <div className="space-y-1">
                          <div className="flex gap-1">
                            {[1, 2, 3, 4].map(i => (
                              <div key={i} className={`h-1 flex-1 rounded-full transition-all ${i <= strength.level ? strength.color : "bg-foreground/10"}`} />
                            ))}
                          </div>
                          <p className="text-xs text-muted-foreground">{strength.label}</p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="text-sm font-medium text-foreground/80">Confirm new password</label>
                      <Input
                        type={showPassword ? "text" : "password"}
                        placeholder="Repeat your password"
                        value={confirmPassword}
                        onChange={e => setConfirmPassword(e.target.value)}
                        required
                        className={`bg-foreground/5 border-border h-12 focus-visible:ring-primary text-foreground transition-colors ${
                          confirmPassword && confirmPassword !== newPassword ? "border-destructive" : ""
                        }`}
                      />
                      {confirmPassword && confirmPassword !== newPassword && (
                        <p className="text-xs text-destructive">Passwords don't match</p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      className="w-full h-12 text-base font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_hsl(var(--primary)/0.3)] mt-2"
                      disabled={isLoading || !newPassword || !confirmPassword}
                    >
                      {isLoading ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        "Update Password"
                      )}
                    </Button>
                  </form>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
