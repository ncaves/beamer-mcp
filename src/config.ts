export function envFlag(name: string): boolean {
  const v = (process.env[name] ?? "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

export const BASE_URL = process.env.BEAMER_API_BASE_URL || undefined;
