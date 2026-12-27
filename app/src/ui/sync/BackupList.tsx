import { type ReactNode, useEffect, useState } from 'react';
import { liveRecords } from '../../domain/records';
import type { Plan } from '../../domain/types';
import type { Backups } from '../../sync/services';
import { signIn } from '../../sync/services';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import settings from '../settings/Settings.module.css';
import { formatMoment } from './formatMoment';

interface BackupListProps {
  backups: Backups;
  onRestore: (plan: Plan) => void;
}

/** A backup she can look into before restoring it. */
interface Choice {
  readonly id: string;
  readonly name: string;
  readonly note?: string;
  readonly read: () => Promise<Plan | null>;
}

export function BackupList({ backups, onRestore }: BackupListProps) {
  const { onDevice, inDrive } = backups;
  const [chosen, setChosen] = useState<Choice | null>(null);

  const listOnDevice = async (): Promise<Choice[]> =>
    (await onDevice.list()).map((backup) => ({
      id: backup.id,
      name: formatMoment(backup.takenAt),
      ...(backup.isBeforeReplacing && { note: 'before a restore or reset' }),
      read: async () => onDevice.read(backup),
    }));
  const listInDrive = async (): Promise<Choice[]> =>
    (await inDrive.list()).map((backup) => ({
      id: backup.id,
      name: formatMoment(backup.takenAt),
      read: () => inDrive.read(backup),
    }));

  return (
    <section className={settings.section}>
      <h3>Backups</h3>
      <p>Taken by themselves as you work, and thinned out as they get older.</p>
      <Choices title="On this device" load={listOnDevice} onChoose={setChosen} />
      {signIn.getToken() && <Choices title="In Google Drive" load={listInDrive} onChoose={setChosen} />}
      {chosen && <Preview choice={chosen} onRestore={onRestore} onClose={() => setChosen(null)} />}
    </section>
  );
}

interface ChoicesProps {
  title: string;
  load: () => Promise<Choice[]>;
  onChoose: (choice: Choice) => void;
}

function Choices({ title, load, onChoose }: ChoicesProps) {
  const choices = useLoaded(load);
  let content: ReactNode;
  if (choices === 'loading') content = <p>Looking…</p>;
  else if (choices === 'failed') content = <p>These couldn’t be listed. Close this and try again.</p>;
  else if (!choices.length) content = <p>None yet.</p>;
  else {
    content = (
      <ul>
        {choices.map((choice) => (
          <li key={choice.id} className={settings.archived}>
            <span className={settings.name}>
              {choice.name} {choice.note && <small>{choice.note}</small>}
            </span>
            <button
              type="button"
              className={controls.button}
              aria-label={`Restore ${choice.name}`}
              onClick={() => onChoose(choice)}
            >
              Restore…
            </button>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <section aria-label={title}>
      <h4>{title}</h4>
      {content}
    </section>
  );
}

interface PreviewProps {
  choice: Choice;
  onRestore: (plan: Plan) => void;
  onClose: () => void;
}

/** Shows what is in a backup before it replaces anything. */
function Preview({ choice, onRestore, onClose }: PreviewProps) {
  const plan = useLoaded(choice.read);
  const isReady = plan !== null && typeof plan === 'object';
  return (
    <Dialog title={`Backup from ${choice.name}`} onClose={onClose}>
      {plan === 'loading' && <p>Opening it…</p>}
      {plan === 'failed' && <p>It couldn’t be opened. Check that you’re online, then try again.</p>}
      {plan === null && <p>This backup is damaged, so it can’t be used. Nothing has changed. Try another.</p>}
      {isReady && (
        <>
          <p>
            <strong>{describe(plan)}</strong>
          </p>
          <p>
            It replaces everything in the plan that is open now, on all your devices. That plan is backed up
            first.
          </p>
        </>
      )}
      <footer className={controls.footer}>
        <button type="button" className={controls.button} onClick={onClose}>
          Cancel
        </button>
        {isReady && (
          <button type="button" className={controls.primary} onClick={() => onRestore(plan)}>
            Restore this backup
          </button>
        )}
      </footer>
    </Dialog>
  );
}

function describe(plan: Plan): string {
  const count = (collection: 'items' | 'projects', name: string) => {
    const { length } = liveRecords(plan, collection);
    return `${length} ${name}${length === 1 ? '' : 's'}`;
  };
  return `It holds ${count('items', 'item')} and ${count('projects', 'project')}.`;
}

/** Loads something once, when it first appears. */
function useLoaded<T>(load: () => Promise<T>): T | 'loading' | 'failed' {
  const [result, setResult] = useState<T | 'loading' | 'failed'>('loading');
  // biome-ignore lint/correctness/useExhaustiveDependencies: the list is as it was when it was opened
  useEffect(() => {
    let isGone = false;
    load().then(
      (value) => !isGone && setResult(value),
      () => !isGone && setResult('failed'),
    );
    return () => {
      isGone = true;
    };
  }, []);
  return result;
}
