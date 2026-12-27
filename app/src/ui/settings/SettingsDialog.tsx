import { useState } from 'react';
import { findLive } from '../../domain/records';
import { usePlan } from '../../state/PlanContext';
import { ConfirmButton } from '../common/ConfirmButton';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import { leaveBox } from '../common/leaveBox';
import { ArchivedList } from './ArchivedList';
import { DashboardSettings } from './DashboardSettings';
import { GroupList } from './GroupList';
import { GroupPage } from './GroupPage';
import styles from './Settings.module.css';

/** The things she sets up once and seldom changes. Each change is saved as it is made. */
export function SettingsDialog({ onReset, onClose }: { onReset: () => void; onClose: () => void }) {
  const plan = usePlan();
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
  return (
    <Dialog title="Settings" onClose={onClose}>
      <GroupList onOpen={setGroupId} />
      <DashboardSettings />
      <ArchivedList />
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
    </Dialog>
  );
}
