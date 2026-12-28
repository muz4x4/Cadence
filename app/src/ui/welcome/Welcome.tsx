import { useState } from 'react';
import { switchPlan } from '../../sync/choosePlan';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import { OwnRiskLine } from '../common/OwnRiskLine';
import { installStepsHere } from './installSteps';
import styles from './Welcome.module.css';

/** One screen, for someone new. Behind it is the demo, so closing it any way leaves them there. */
export function Welcome() {
  const [isOpen, setIsOpen] = useState(true);
  const [steps] = useState(installStepsHere);
  if (!isOpen) return null;
  const close = () => setIsOpen(false);
  return (
    <Dialog title="Welcome to Cadence" onClose={close}>
      <div className={styles.text}>
        <p>Plan posts, emails, events and projects for every campus on one timeline.</p>
        {steps.length > 0 && (
          <section>
            <h3>Do this first</h3>
            <ol>
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            <p>The browser and the icon keep separate plans, so always open Cadence the same way.</p>
          </section>
        )}
        <section>
          <h3>Your data</h3>
          <p>
            Your plan stays on this device. If you connect your own Google Drive, a copy is kept there too,
            for backups and your other devices. Nobody else can see it unless you share it.
          </p>
          <p>
            <b>Already use Cadence on another device?</b> Start your own plan here, then press <b>Connect</b>{' '}
            to bring it over.
          </p>
        </section>
      </div>
      <footer className={controls.footer}>
        <button type="button" className={controls.button} onClick={close}>
          See the demo first
        </button>
        <button type="button" className={controls.primary} onClick={() => switchPlan('real')}>
          Start my own plan
        </button>
      </footer>
      <OwnRiskLine />
    </Dialog>
  );
}
