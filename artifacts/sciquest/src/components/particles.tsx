export function ParticlesBackground() {
  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden" aria-hidden>
      <div className="absolute -top-56 -left-32 w-[680px] h-[680px] rounded-full bg-primary/[0.09] dark:bg-primary/[0.13] blur-[160px]" />
      <div className="absolute -bottom-56 -right-32 w-[580px] h-[580px] rounded-full bg-secondary/[0.07] dark:bg-secondary/[0.10] blur-[160px]" />
    </div>
  );
}
