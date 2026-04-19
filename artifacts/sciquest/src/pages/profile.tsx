import { useState, useRef, useCallback } from "react";
import Cropper from "react-easy-crop";
import "react-easy-crop/react-easy-crop.css";
import { AppLayout } from "@/components/layout";
import { ProtectedRoute } from "@/components/protected-route";
import { useAuth } from "@/hooks/use-auth";
import { useUpdateProfile, useUploadAvatar, useGetUserStats, getGetUserStatsQueryKey, getGetMeQueryKey } from "@workspace/api-client-react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Trophy, Target, Activity, Camera, Upload, Loader2, Save, Copy, CheckCircle2, BrainCircuit, ZoomIn, ZoomOut, Check } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";

export default function ProfilePage() {
  return (
    <ProtectedRoute>
      <AppLayout>
        <ProfileContent />
      </AppLayout>
    </ProtectedRoute>
  );
}

async function getCroppedBlob(imageSrc: string, croppedAreaPixels: { x: number; y: number; width: number; height: number }, outputSize = 512): Promise<{ blob: Blob; mimeType: string }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", reject);
    image.setAttribute("crossOrigin", "anonymous");
    image.src = imageSrc;
  });

  const canvas = document.createElement("canvas");
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext("2d")!;

  ctx.drawImage(
    img,
    croppedAreaPixels.x, croppedAreaPixels.y,
    croppedAreaPixels.width, croppedAreaPixels.height,
    0, 0, outputSize, outputSize
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) { reject(new Error("Canvas toBlob failed")); return; }
      resolve({ blob, mimeType: "image/jpeg" });
    }, "image/jpeg", 0.9);
  });
}

function ProfileContent() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState(user?.username || "");
  const [copiedId, setCopiedId] = useState(false);
  const myDisplayId = user ? String(user.id).padStart(8, "0") : "--------";

  // Crop state
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [applying, setApplying] = useState(false);

  const updateProfile = useUpdateProfile();
  const uploadAvatar = useUploadAvatar();

  const { data: stats, isLoading: statsLoading } = useGetUserStats({
    query: { enabled: !!user, queryKey: getGetUserStatsQueryKey() }
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const copyDisplayId = () => {
    navigator.clipboard.writeText(myDisplayId);
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 2000);
    toast({ title: "ID copied to clipboard!" });
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || username === user?.username) return;
    try {
      await updateProfile.mutateAsync({ data: { username } });
      queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      toast({ title: "Profile updated", description: "Your username has been updated." });
    } catch (error: any) {
      toast({ title: "Update failed", description: error?.message || "Failed to update profile", variant: "destructive" });
    }
  };

  const openCropFor = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setCropSrc(reader.result as string);
      setCrop({ x: 0, y: 0 });
      setZoom(1);
      setCroppedAreaPixels(null);
      setCropOpen(true);
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    openCropFor(file);
  };

  const onCropComplete = useCallback((_: any, pixels: { x: number; y: number; width: number; height: number }) => {
    setCroppedAreaPixels(pixels);
  }, []);

  const handleApplyCrop = async () => {
    if (!cropSrc || !croppedAreaPixels) return;
    setApplying(true);
    try {
      const { blob, mimeType } = await getCroppedBlob(cropSrc, croppedAreaPixels);
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64Data = (reader.result as string).split(",")[1];
        try {
          await uploadAvatar.mutateAsync({ data: { imageData: base64Data, mimeType } });
          queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
          toast({ title: "Avatar updated", description: "Your profile picture has been updated." });
          setCropOpen(false);
        } catch (err: any) {
          toast({ title: "Upload failed", description: err?.message || "Failed to upload avatar", variant: "destructive" });
        }
      };
      reader.readAsDataURL(blob);
    } catch (err: any) {
      toast({ title: "Crop failed", description: err?.message || "Could not process image", variant: "destructive" });
    }
    setApplying(false);
  };

  if (!user) return null;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700 max-w-4xl mx-auto w-full">
      <header>
        <h1 className="text-3xl font-bold tracking-tight text-foreground mb-2">Subject Profile</h1>
        <p className="text-muted-foreground">Manage your identity and view your performance metrics.</p>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Profile Settings */}
        <div className="col-span-1 md:col-span-1 space-y-6">
          <Card className="glass-panel border-border">
            <CardHeader>
              <CardTitle className="text-foreground">Identity</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col items-center space-y-6">
              <div className="relative group">
                <Avatar className="w-32 h-32 border-4 border-primary/20 shadow-[0_0_30px_hsl(var(--primary)/0.2)]">
                  <AvatarImage src={user.avatarUrl || undefined} className="object-cover" />
                  <AvatarFallback className="bg-primary/10 text-primary text-4xl">{user.username.substring(0, 2).toUpperCase()}</AvatarFallback>
                </Avatar>

                {uploadAvatar.isPending ? (
                  <div className="absolute inset-0 rounded-full bg-black/60 flex items-center justify-center">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                  </div>
                ) : (
                  <div className="absolute inset-0 rounded-full bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2">
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-foreground hover:text-primary hover:bg-foreground/10 rounded-full" onClick={() => cameraInputRef.current?.click()}>
                      <Camera className="w-4 h-4" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-8 w-8 text-foreground hover:text-primary hover:bg-foreground/10 rounded-full" onClick={() => fileInputRef.current?.click()}>
                      <Upload className="w-4 h-4" />
                    </Button>
                  </div>
                )}

                <input type="file" accept="image/*" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
                <input type="file" accept="image/*" capture="user" className="hidden" ref={cameraInputRef} onChange={handleFileChange} />
              </div>

              <form onSubmit={handleUpdateProfile} className="w-full space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="username" className="text-foreground/80">Username</Label>
                  <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} className="bg-foreground/5 border-border text-foreground" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-foreground/80">Email</Label>
                  <Input id="email" value={user.email} disabled className="bg-foreground/5 border-border text-foreground/50 opacity-50 cursor-not-allowed" />
                </div>
                <div className="space-y-2">
                  <Label className="text-foreground/80">Your Friend ID</Label>
                  <button
                    type="button"
                    onClick={copyDisplayId}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg bg-foreground/5 border border-border hover:border-primary/40 hover:bg-primary/5 transition-all group"
                  >
                    <span className="font-mono font-bold text-xl text-foreground tracking-[0.2em]">{myDisplayId}</span>
                    {copiedId
                      ? <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                      : <Copy className="w-4 h-4 text-muted-foreground group-hover:text-primary shrink-0" />
                    }
                  </button>
                  <p className="text-[11px] text-muted-foreground">Share this 8-digit ID with friends so they can add you.</p>
                </div>
                <Button type="submit" className="w-full bg-primary hover:bg-primary/90 text-primary-foreground" disabled={username === user.username || updateProfile.isPending}>
                  {updateProfile.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                  Save Changes
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Stats */}
        <div className="col-span-1 md:col-span-2 space-y-6">
          <Card className="glass-panel border-border h-full">
            <CardHeader>
              <CardTitle className="text-foreground">Performance Metrics</CardTitle>
              <CardDescription className="text-muted-foreground">Your cumulative statistics across all modules.</CardDescription>
            </CardHeader>
            <CardContent>
              {statsLoading ? (
                <div className="grid grid-cols-2 gap-4">
                  {[1, 2, 3, 4].map(i => (
                    <div key={i} className="bg-foreground/5 border border-border rounded-xl p-4 animate-pulse h-24" />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <StatBox label="Total Score" value={stats?.totalScore?.toLocaleString() || "0"} icon={<Trophy className="w-6 h-6 text-amber-600 dark:text-yellow-400" />} color="bg-yellow-400/10 border-yellow-400/20" />
                  <StatBox label="Games Played" value={stats?.gamesPlayed?.toString() || "0"} icon={<Activity className="w-6 h-6 text-secondary" />} color="bg-secondary/10 border-secondary/20" />
                  <StatBox label="Accuracy" value={`${stats?.accuracyPercent || 0}%`} icon={<Target className="w-6 h-6 text-primary" />} color="bg-primary/10 border-primary/20" subtext={`${stats?.correctAnswers || 0} / ${stats?.totalAnswers || 0} correct`} />
                  <StatBox label="Best Subject" value={stats?.bestSubject ? stats.bestSubject.charAt(0).toUpperCase() + stats.bestSubject.slice(1) : "None"} icon={<BrainCircuit className="w-6 h-6 text-green-400" />} color="bg-green-400/10 border-green-400/20" />
                  <StatBox label="Multiplayer Wins" value={stats?.multiplayerWins?.toString() || "0"} icon={<Trophy className="w-6 h-6 text-orange-400" />} color="bg-orange-400/10 border-orange-400/20" />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Crop Dialog */}
      <Dialog open={cropOpen} onOpenChange={v => !applying && setCropOpen(v)}>
        <DialogContent className="bg-card border-border text-foreground sm:max-w-md p-0 overflow-hidden">
          <DialogHeader className="px-6 pt-5 pb-0">
            <DialogTitle>Crop Profile Picture</DialogTitle>
          </DialogHeader>

          {/* Crop area */}
          <div className="relative mx-6 mt-4 rounded-xl overflow-hidden bg-black" style={{ height: 300 }}>
            {cropSrc && (
              <Cropper
                image={cropSrc}
                crop={crop}
                zoom={zoom}
                aspect={1}
                cropShape="round"
                showGrid={false}
                onCropChange={setCrop}
                onZoomChange={setZoom}
                onCropComplete={onCropComplete}
                style={{}}
              />
            )}
          </div>

          {/* Zoom controls */}
          <div className="flex items-center gap-3 px-6 mt-3">
            <ZoomOut className="w-4 h-4 text-muted-foreground shrink-0" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={e => setZoom(Number(e.target.value))}
              className="flex-1 accent-primary"
            />
            <ZoomIn className="w-4 h-4 text-muted-foreground shrink-0" />
          </div>

          {/* Actions */}
          <div className="flex gap-3 px-6 py-5">
            <Button variant="ghost" className="flex-1 hover:bg-foreground/5" onClick={() => setCropOpen(false)} disabled={applying}>
              Cancel
            </Button>
            <Button className="flex-1 bg-primary hover:bg-primary/90" onClick={handleApplyCrop} disabled={applying}>
              {applying ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Check className="w-4 h-4 mr-2" />}
              Apply
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StatBox({ label, value, icon, color, subtext }: { label: string; value: string; icon: React.ReactNode; color: string; subtext?: string }) {
  return (
    <div className={`p-5 rounded-xl border flex flex-col justify-between ${color}`}>
      <div className="flex justify-between items-start mb-4">
        <p className="text-sm font-medium text-foreground/70">{label}</p>
        {icon}
      </div>
      <div>
        <p className="text-3xl font-bold text-foreground tracking-tight">{value}</p>
        {subtext && <p className="text-xs text-foreground/50 mt-1">{subtext}</p>}
      </div>
    </div>
  );
}
