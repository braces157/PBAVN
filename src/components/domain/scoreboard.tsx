import { circuitTone } from "@/lib/circuit-tone";

export function leagueTagTone(code: string | null | undefined): string {
  return circuitTone(code).text;
}
