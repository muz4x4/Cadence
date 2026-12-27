import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { findLive } from '../../domain/records';
import type { Plan } from '../../domain/types';
import { useCanEdit, usePlan } from '../../state/PlanContext';
import { useSyncServices } from '../../state/SyncContext';
import { ConfirmButton } from '../common/ConfirmButton';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import { leaveBox } from '../common/leaveBox';
import { PlanAndDrive } from '../sync/PlanAndDrive';
import { ArchivedList } from './ArchivedList';
import { BackButton } from './BackButton';
import { DashboardSettings } from './DashboardSettings';
import { GroupList } from './GroupList';
import { GroupPage } from './GroupPage';
import { Help } from './Help';
import styles from './Settings.module.css';

interface SettingsDialogProps {
  /** Whether to open straight at the plan, Google Drive and backups. */
  startsAtPlan: boolean;
  onReset: () => void;
  onRestore: (plan: Plan) => void;
  onOpenShared: () => void;
  onClose: () => void;
}

/** The things she sets up once and seldom changes. Each change is saved as it is made. */
export function SettingsDialog(props: SettingsDialogProps) {
  const { startsAtPlan, onReset, onRestore, onOpenShared, onClose } = props;
  const plan = usePlan();
  const canEdit = useCanEdit();
  const { kind } = useSyncServices();
  const [page, setPage] = useState<'all' | 'plan' | 'help'>(startsAtPlan ? 'plan' : 'all');
  const [groupId, setGroupId] = useState<string | null>(null);
  const group = groupId && findLive(plan, 'groups', groupId);

  if (group) {
    return (
      <Dialog title="Settings" onClose={onClose}>
        <GroupPage
          group={group}
          onBack={() => {
            leaveBox();
            setGroupId(null);
          }}
        />
      </Dialog>
    );
  }
  if (page !== 'all') {
    return (
      <Dialog title={page === 'help' ? 'Help' : 'Settings'} onClose={onClose}>
        <BackButton onBack={() => setPage('all')} />
        {page === 'help' ? <Help /> : <PlanAndDrive onRestore={onRestore} onOpenShared={onOpenShared} />}
      </Dialog>
    );
  }
  const pageButton = (name: string, opens: 'plan' | 'help') => (
    <button type="button" className={`${controls.button} ${styles.wide}`} onClick={() => setPage(opens)}>
      <span className={styles.name}>{name}</span>
      <ChevronRight size={16} />
    </button>
  );
  return (
    <Dialog title="Settings" onClose={onClose}>
      {pageButton('Plan, Google Drive and backups', 'plan')}
      {pageButton('Help', 'help')}
      {!canEdit && <p>This plan is view only, so there is nothing else to change here.</p>}
      {canEdit && (
        <>
          <GroupList onOpen={setGroupId} />
          <DashboardSettings />
          <ArchivedList />
        </>
      )}
      {kind === 'demo' && (
        <section className={styles.section}>
          <h3>Sample data</h3>
          <ConfirmButton
            className={`${controls.danger} ${controls.start}`}
            question="Replace everything?"
            onConfirm={onReset}
          >
            Reset sample data
          </ConfirmButton>
        </section>
      )}
    </Dialog>
  );
}
