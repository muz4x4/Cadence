import { type ReactNode, useRef, useState } from 'react';
import { liveRecords } from '../../domain/records';
import type { OwnPlanKind, Plan } from '../../domain/types';
import type { DeviceBackups } from '../../sync/deviceBackups';
import type { Backups } from '../../sync/services';
import { readBackupFile, signIn } from '../../sync/services';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import { useLoaded } from '../common/useLoaded';
import settings from '../settings/Settings.module.css';
import { BackUpNow } from './BackUpNow';
import { formatMoment } from './formatMoment';

interface BackupListProps {
  /** The plan they would go in. */
  kind: OwnPlanKind;
  backups: Backups;
  /** The plan that is open. Missing if it couldn't be read, so there is nothing to back up. */
  plan?: Plan;
  onRestore: (plan: Plan) => void;
}

/** A backup she can look into before restoring it. */
interface Choice {
  readonly id: string;
  readonly name: string;
  readonly note?: string;
  readonly read: () => Promise<Plan | null>;
}

const BY_HAND = 'backed up by you';

export function BackupList({ kind, backups, plan, onRestore }: BackupListProps) {
  const { onDevice, inDrive } = backups;
  const [chosen, setChosen] = useState<Choice | null>(null);
  /** Goes up after each backup she takes, so that the lists show it. */
  const [version, setVersion] = useState(0);

  const listOnDevice = async (device: DeviceBackups): Promise<Choice[]> =>
    (await device.list()).map((backup) => ({
      id: backup.id,
      name: formatMoment(backup.takenAt),
      ...(backup.isBeforeReplacing && { note: 'before a restore or reset' }),
      ...(backup.isByHand && { note: BY_HAND }),
      read: async () => device.read(backup),
    }));
  const listInDrive = async (): Promise<Choice[]> =>
    (await inDrive.list()).map((backup) => ({
      id: backup.id,
      name: formatMoment(backup.takenAt),
      ...(backup.isByHand && { note: BY_HAND }),
      read: () => inDrive.read(backup),
    }));

  return (
    <section className={settings.section}>
      <h3>Backups</h3>
      {plan && onDevice && (
        <BackUpNow
          plan={plan}
          onDevice={onDevice}
          inDrive={inDrive}
          onDone={() => setVersion((current) => current + 1)}
        />
      )}
      <p>
        Also taken by themselves as you work, and thinned out as they get older. The last 20 that you take
        yourself are kept.
      </p>
      {onDevice && (
        <Choices
          title="On this device"
          load={() => listOnDevice(onDevice)}
          version={version}
          onChoose={setChosen}
        />
      )}
      {signIn.getToken() && (
        <Choices title="In Google Drive" load={listInDrive} version={version} onChoose={setChosen} />
      )}
      <FileButton
        onChoose={(file) =>
          setChosen({ id: file.name, name: file.name, read: () => readBackupFile(kind, file) })
        }
      />
      {chosen && <Preview choice={chosen} onRestore={onRestore} onClose={() => setChosen(null)} />}
    </section>
  );
}

/** For a backup that was sent to her, or downloaded from Google Drive. */
function FileButton({ onChoose }: { onChoose: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className={`${controls.button} ${controls.start}`}
        onClick={() => input.current?.click()}
      >
        Restore from a file…
      </button>
      <input
        ref={input}
        type="file"
        hidden
        aria-label="Backup file"
        onChange={({ target }) => {
          const [file] = target.files ?? [];
          // So that choosing the same file again counts as a change.
          target.value = '';
          if (file) onChoose(file);
        }}
      />
    </>
  );
}

interface ChoicesProps {
  title: string;
  load: () => Promise<Choice[]>;
  version: number;
  onChoose: (choice: Choice) => void;
}

function Choices({ title, load, version, onChoose }: ChoicesProps) {
  const choices = useLoaded(load, version);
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
      {plan === null && (
        <p>This is damaged, or isn’t a backup of this plan. Nothing has changed. Try another.</p>
      )}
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
