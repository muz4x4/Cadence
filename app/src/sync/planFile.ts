import type { OwnPlanKind, Plan, PlanKind } from '../domain/types';
import { isObject } from '../storage/checks';
import { readPlan } from '../storage/planStorage';

/** How a plan is written in a file: the synced one in Drive as plain text, and backups compressed. */

const toText = (kind: PlanKind, plan: Plan): string => JSON.stringify({ app: 'cadence', kind, plan });

export const writePlanFile = (kind: OwnPlanKind, plan: Plan): Blob =>
  new Blob([toText(kind, plan)], { type: 'application/json' });

/** A backup, about a tenth of the size. A copy of someone else's plan is marked as shared. */
export async function writeBackupFile(kind: PlanKind, plan: Plan): Promise<Blob> {
  const compressed = new Blob([toText(kind, plan)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Blob([await new Response(compressed).arrayBuffer()], { type: 'application/gzip' });
}

/** Null if it isn't a whole plan of one of these kinds, or a newer version of the app wrote it. */
export async function readPlanFile(content: Blob, kinds: readonly PlanKind[]): Promise<Plan | null> {
  try {
    const file: unknown = JSON.parse(await (await decompressed(content)).text());
    if (!isObject(file) || file.app !== 'cadence' || !kinds.some((kind) => kind === file.kind)) return null;
    return readPlan(file.plan);
  } catch {
    return null;
  }
}

/** Backups from before version 0.5.0 aren't compressed, and nor is one that a phone has unpacked. */
async function decompressed(content: Blob): Promise<Blob> {
  const [first, second] = new Uint8Array(await content.slice(0, 2).arrayBuffer());
  if (first !== 0x1f || second !== 0x8b) return content;
  return new Response(content.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
}
