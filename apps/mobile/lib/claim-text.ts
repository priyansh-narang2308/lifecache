import type { Claim, Source } from '@lifecache/engine';

/** How a claim reads in the UI. App sessions read like the brief: "Opened PowerPoint · 13 min". */
export function claimText(claim: Claim, source?: Source): string {
  if (source === 'usage' && claim.statement.startsWith('Used ')) {
    const app = claim.statement.slice('Used '.length);
    const minutes = claim.end ? Math.max(1, Math.round((claim.end - claim.at) / 60_000)) : 0;
    return minutes ? `Opened ${app} · ${minutes} min` : `Opened ${app}`;
  }
  return claim.statement;
}
