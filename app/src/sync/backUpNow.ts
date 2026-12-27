import type { Plan } from '../domain/types';
import type { Account } from './planSync';

/** Somewhere that a backup can be kept. */
interface Place {
  takeByHand(plan: Plan): Promise<void>;
}

/** What came of a backup that she asked for. */
export interface BackUpOutcome {
  readonly onDevice: 'saved' | 'failed';
  readonly inDrive: 'saved' | 'failed' | 'signed out';
}

/** Backs up in both places at once. Trouble with one never stops the other. */
export async function backUpNow(
  plan: Plan,
  { onDevice, inDrive }: { readonly onDevice: Place; readonly inDrive: Place },
  account: Pick<Account, 'getToken' | 'confirm'>,
): Promise<BackUpOutcome> {
  const backUpInDrive = async () => {
    // Syncing may not have checked yet that this is her usual account.
    await account.confirm();
    await inDrive.takeByHand(plan);
  };
  const [device, drive] = await Promise.all([
    outcomeOf(onDevice.takeByHand(plan)),
    account.getToken() ? outcomeOf(backUpInDrive()) : ('signed out' as const),
  ]);
  return { onDevice: device, inDrive: drive };
}

async function outcomeOf(saving: Promise<void>): Promise<'saved' | 'failed'> {
  try {
    await saving;
    return 'saved';
  } catch (error) {
    console.warn(error);
    return 'failed';
  }
}
