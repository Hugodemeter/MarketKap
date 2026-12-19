import type { User } from "./auth";

/**
 * Rôle conseiller : les adresses listées dans ADVISOR_EMAILS (séparées par des virgules)
 * peuvent publier et clôturer des calls. En local sans configuration, tout le monde l'est, pour tester.
 */
export function isAdvisor(user: User | null): boolean {
  if (!user) return false;
  const list = (process.env.ADVISOR_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!list.length) return process.env.NODE_ENV !== "production" && !process.env.VERCEL;
  return list.includes(user.email.toLowerCase());
}
