const CURSES = [
  "fuck","shit","ass","bitch","bastard","damn","crap","piss","dick","cock",
  "cunt","pussy","whore","slut","faggot","fag","nigger","nigga","retard",
  "asshole","motherfucker","motherfucking","bullshit","jackass","dumbass",
  "dipshit","shithead","fucker","fucking","fucked","fuckin","wtf","stfu",
  "kys","prick","wanker","twat","arse","arsehole","bollocks","tosser",
  "bellend","spastic","nob","knob","cumshot","jizz","blowjob","handjob",
];

const ESCAPED = CURSES.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const PATTERN = new RegExp(`\\b(${ESCAPED.join("|")})\\b`, "gi");

export function censor(text: string): string {
  return text.replace(PATTERN, match => {
    if (match.length <= 2) return match[0] + "*";
    return match[0] + "*".repeat(match.length - 2) + match[match.length - 1];
  });
}

export function hasProfanity(text: string): boolean {
  return PATTERN.test(text.toLowerCase());
}
