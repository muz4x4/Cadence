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
  const [isAtPlan, setIsAtPlan] = useState(startsAtPlan);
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
  if (isAtPlan) {
    return (
      <Dialog title="Settings" onClose={onClose}>
        <BackButton onBack={() => setIsAtPlan(false)} />
        <PlanAndDrive onRestore={onRestore} onOpenShared={onOpenShared} />
      </Dialog>
    );
  }
  return (
    <Dialog title="Settings" onClose={onClose}>
      <button type="button" className={`${controls.button} ${styles.wide}`} onClick={() => setIsAtPlan(true)}>
        <span className={styles.name}>Plan, Google Drive and backups</span>
        <ChevronRight size={16} />
      </button>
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
