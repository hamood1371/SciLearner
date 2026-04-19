import { createContext, useContext, useEffect, useState, ReactNode } from "react";

export interface Accent {
  key: string;
  label: string;
  hex: string;
  dark: string;
  light: string;
}

export const ACCENTS: Accent[] = [
  { key: "blue",    label: "Blue",   hex: "#4a90e2", dark: "214 85% 60%", light: "214 80% 48%" },
  { key: "pink",    label: "Pink",   hex: "#ff0576", dark: "333 100% 51%", light: "333 90% 42%" },
  { key: "violet",  label: "Purple", hex: "#8b5cf6", dark: "258 88% 66%", light: "258 78% 54%" },
  { key: "emerald", label: "Green",  hex: "#10b981", dark: "160 84% 42%", light: "160 84% 33%" },
  { key: "orange",  label: "Orange", hex: "#f97316", dark: "25 95% 56%",  light: "25 90% 44%" },
  { key: "red",     label: "Red",    hex: "#ef4444", dark: "0 84% 60%",   light: "0 84% 50%"  },
];

interface AccentContextValue {
  accent: Accent;
  setAccent: (key: string) => void;
}

const AccentContext = createContext<AccentContextValue>({
  accent: ACCENTS[0],
  setAccent: () => {},
});

const MODE_SELECTORS = [
  ".mode-last_standing",
  ".mode-confidence",
  ".mode-duel",
  ".mode-saboteur",
];

function applyAccent(accent: Accent, theme: string) {
  const val = theme === "dark" ? accent.dark : accent.light;

  // Apply on <html> for all pages that don't have a mode override
  document.documentElement.style.setProperty("--primary", val);
  document.documentElement.style.setProperty("--ring", val);

  // Game-mode CSS classes redefine --primary on a child <div>, shadowing the
  // <html> inline style. Injecting a rule with higher specificity
  // (html body .mode-*  →  0,1,2,0  >  .mode-*  →  0,1,0,0) overrides them
  // while keeping each mode's --secondary branding colour intact.
  let styleEl = document.getElementById("sciquest-accent-modes") as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement("style");
    styleEl.id = "sciquest-accent-modes";
    document.head.appendChild(styleEl);
  }
  const selector = MODE_SELECTORS.map(s => `html body ${s}`).join(", ");
  styleEl.textContent = `${selector} {
  --primary: ${val};
  --ring: ${val};
  --primary-foreground: 0 0% 100%;
}`;
}

export function AccentProvider({ children }: { children: ReactNode }) {
  const [accentKey, setAccentKey] = useState<string>(() => {
    try { return localStorage.getItem("sciquest_accent") || "blue"; } catch { return "blue"; }
  });

  const accent = ACCENTS.find(a => a.key === accentKey) ?? ACCENTS[0];

  useEffect(() => {
    const getTheme = () => document.documentElement.classList.contains("dark") ? "dark" : "light";

    applyAccent(accent, getTheme());

    const observer = new MutationObserver(() => applyAccent(accent, getTheme()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [accent]);

  const setAccent = (key: string) => {
    setAccentKey(key);
    localStorage.setItem("sciquest_accent", key);
  };

  return (
    <AccentContext.Provider value={{ accent, setAccent }}>
      {children}
    </AccentContext.Provider>
  );
}

export function useAccent() {
  return useContext(AccentContext);
}
