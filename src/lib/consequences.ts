import type { ConsequenceType, OathType } from "./types";
export const consequences = {
  private: [
    "Private",
    "Just your record",
    "Miss it and your record takes the hit. No money, public wall or confession. Your verifier still sees your proof.",
  ],
  fiat: [
    "Financial",
    "Stake money",
    "Your stake is locked up front. Fail and you lose it.",
  ],
  social_ransom: [
    "Social ransom",
    "Send a confession",
    "Miss the goal? Share your confession and optional photo from My oaths. You confirm the recipient and send.",
  ],
  anti_charity: [
    "Anti-charity",
    "Back an opposing cause",
    "You pledge to support a cause you oppose. No automatic donation.",
  ],
  public_shame: [
    "Public shame",
    "Publish your result",
    "Your outcome appears on the public wall. On failure your excuse can appear too.",
  ],
  dare: [
    "Dare Pact",
    "Write a forfeit",
    "You set the dare. Everyone sees it before joining. Whoever misses owes it, including you.",
  ],
  rematch: [
    "Rematch",
    "Run it back",
    "Miss the goal and you owe your partner a rematch. OATH notifies both of you. You set up the repeat.",
  ],
  squad_duty: [
    "Squad duty",
    "Host the next session",
    "Miss the goal and you organize the next session. OATH notifies the squad. You arrange it.",
  ],
} as const;
export const choices: Record<OathType, (keyof typeof consequences)[]> = {
  solo: ["fiat", "private", "social_ransom", "anti_charity", "public_shame"],
  duo: ["fiat", "dare", "rematch", "public_shame"],
  squad: ["fiat", "dare", "squad_duty", "public_shame"],
  lobby: ["fiat"],
};
export function consequenceLabel(value: ConsequenceType) {
  return (
    consequences[value as keyof typeof consequences]?.[0] ??
    value.replaceAll("_", " ")
  );
}
