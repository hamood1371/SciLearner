import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useRegister } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ParticlesBackground } from "@/components/particles";
import { BrainCircuit, ArrowLeft, Loader2 } from "lucide-react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const registerSchema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters").max(20, "Username must be less than 20 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export default function RegisterPage() {
  const [, setLocation] = useLocation();
  const { login: authenticate, isAuthenticated, isLoading: authLoading } = useAuth();
  const { toast } = useToast();
  const registerMutation = useRegister();

  const form = useForm<z.infer<typeof registerSchema>>({
    resolver: zodResolver(registerSchema),
    defaultValues: { username: "", email: "", password: "" },
  });

  useEffect(() => {
    if (isAuthenticated) {
      setLocation("/home");
    }
  }, [isAuthenticated, setLocation]);

  const onSubmit = async (values: z.infer<typeof registerSchema>) => {
    try {
      const response = await registerMutation.mutateAsync({ data: values });
      authenticate(response.token);
      toast({
        title: "Registration successful",
        description: `Welcome to SciLearn, ${response.user.username}!`,
      });
      setLocation("/home");
    } catch (error: any) {
      toast({
        title: "Registration failed",
        description: error?.message || "An error occurred",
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
            <div className="absolute -top-32 -right-32 w-64 h-64 bg-secondary/20 blur-[100px] rounded-full pointer-events-none" />
            <div className="absolute -bottom-32 -left-32 w-64 h-64 bg-primary/20 blur-[100px] rounded-full pointer-events-none" />
            
            <div className="relative z-10">
              <div className="flex flex-col items-center mb-8">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-secondary to-primary flex items-center justify-center shadow-[0_0_30px_hsl(var(--secondary)/0.3)] mb-6">
                  <BrainCircuit className="w-8 h-8 text-foreground" />
                </div>
                <h1 className="text-3xl font-bold text-foreground mb-2">Hi There Genius :D</h1>
                <p className="text-muted-foreground text-center">Create your identity and prepare for intellectual combat.</p>
              </div>

              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="username"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-foreground/80">Username</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="quantum_mind" 
                            className="bg-foreground/5 border-border h-12 focus-visible:ring-secondary text-foreground" 
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-foreground/80">Email</FormLabel>
                        <FormControl>
                          <Input 
                            placeholder="scientist@example.com" 
                            className="bg-foreground/5 border-border h-12 focus-visible:ring-secondary text-foreground" 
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
                            className="bg-foreground/5 border-border h-12 focus-visible:ring-secondary text-foreground" 
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <Button 
                    type="submit" 
                    className="w-full h-12 text-base font-medium bg-secondary hover:bg-secondary/90 text-secondary-foreground shadow-[0_0_20px_hsl(var(--secondary)/0.3)] mt-8"
                    disabled={registerMutation.isPending}
                  >
                    {registerMutation.isPending ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      "Establish Identity"
                    )}
                  </Button>
                </form>
              </Form>

              <div className="mt-8 text-center text-muted-foreground text-sm">
                Already have an account?{" "}
                <Link href="/login">
                  <span className="text-secondary hover:text-secondary/80 font-medium cursor-pointer transition-colors">Log in here</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
