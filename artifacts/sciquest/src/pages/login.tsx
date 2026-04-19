import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useLogin } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ParticlesBackground } from "@/components/particles";
import { BrainCircuit, ArrowLeft, Loader2 } from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export default function LoginPage() {
  const [, setLocation] = useLocation();
  const { login: authenticate, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const loginMutation = useLogin();

  const form = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  useEffect(() => {
    if (isAuthenticated) {
      setLocation("/home");
    }
  }, [isAuthenticated, setLocation]);

  const onSubmit = async (values: z.infer<typeof loginSchema>) => {
    try {
      const response = await loginMutation.mutateAsync({ data: values });
      authenticate(response.token);
      toast({
        title: "Welcome back!",
        description: `Logged in as ${response.user.username}`,
      });
      setLocation("/home");
    } catch (error: any) {
      toast({
        title: "Login failed",
        description: error?.message || "Invalid credentials",
        variant: "destructive",
      });
    }
  };

  if (authLoading || isAuthenticated) return null;

  return (
    <div className="min-h-[100dvh] flex relative bg-background overflow-hidden">
      <ParticlesBackground />
      
      <div className="flex-1 flex items-center justify-center p-6 z-10">
        <div className="w-full max-w-md">
          <Link href="/">
            <Button variant="ghost" className="mb-8 text-muted-foreground hover:text-foreground -ml-4">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to Home
            </Button>
          </Link>
          
          <div className="glass-panel p-8 md:p-10 rounded-3xl border border-border shadow-2xl relative overflow-hidden">
            {/* Glow effect */}
            <div className="absolute -top-32 -right-32 w-64 h-64 bg-primary/20 blur-[100px] rounded-full pointer-events-none" />
            <div className="absolute -bottom-32 -left-32 w-64 h-64 bg-secondary/20 blur-[100px] rounded-full pointer-events-none" />
            
            <div className="relative z-10">
              <div className="flex flex-col items-center mb-8">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center shadow-[0_0_30px_hsl(var(--primary)/0.3)] mb-6">
                  <BrainCircuit className="w-8 h-8 text-foreground" />
                </div>
                <h1 className="text-3xl font-bold text-foreground mb-2">Welcome back :D</h1>
                <p className="text-muted-foreground text-center">Sign in to continue your journey and track your mastery.</p>
              </div>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-foreground/80">Email</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="scientist@example.com" 
                            className="bg-foreground/5 border-border h-12 focus-visible:ring-primary text-foreground" 
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="password"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-foreground/80">Password</FormLabel>
                        <FormControl>
                          <Input 
                            type="password" 
                            placeholder="••••••••" 
                            className="bg-foreground/5 border-border h-12 focus-visible:ring-primary text-foreground" 
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button 
                    type="submit" 
                    className="w-full h-12 text-base font-medium bg-primary hover:bg-primary/90 text-primary-foreground shadow-[0_0_20px_hsl(var(--primary)/0.3)] mt-8"
                    disabled={loginMutation.isPending}
                  >
                    {loginMutation.isPending ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      "Log In"
                    )}
                  </Button>
                </form>
              </Form>

              <div className="mt-5 text-center">
                <Link href="/forgot-password">
                  <span className="text-sm text-muted-foreground hover:text-primary cursor-pointer transition-colors">Forgot your password?</span>
                </Link>
              </div>

              <div className="mt-4 text-center text-muted-foreground text-sm">
                Don't have an access code?{" "}
                <Link href="/register">
                  <span className="text-primary hover:text-primary/80 font-medium cursor-pointer transition-colors">Request Access</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
