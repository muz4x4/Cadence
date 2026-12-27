import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { today } from './domain/dates';
import { asUntouched } from './domain/records';
import type { Plan, PlanKind } from './domain/types';
import { samplePlan, starterPlan } from './sample/samplePlan';
import { PlanProvider } from './state/PlanContext';
import { PlanStore } from './state/planStore';
import { SyncProvider } from './state/SyncContext';
import { loadPlanKind } from './storage/planKind';
import { loadPlan, onPlanSavedElsewhere, savePlan } from './storage/planStorage';
import { createBackups, createSync, signIn } from './sync/services';
import { startSync } from './sync/startSync';
import { App } from './ui/App';
import { UnreadablePlan } from './ui/UnreadablePlan';
import './ui/theme.css';

const container = document.getElementById('root');
if (!container) throw new Error('The page has no root element');

const root = createRoot(container);
const show = (screen: ReactNode) => root.render(<StrictMode>{screen}</StrictMode>);

/** What a plan holds before anything has been done to it on any device. */
const firstPlan = (kind: PlanKind): Plan =>
  asUntouched(kind === 'demo' ? samplePlan(today()) : starterPlan());

signIn.finish();
const kind = loadPlanKind();
const backups = createBackups(kind);

const loaded = loadPlan(kind);
if (loaded.status === 'unreadable') {
  show(<UnreadablePlan kind={kind} backups={backups} />);
} else {
  const plan = loaded.status === 'loaded' ? loaded.plan : firstPlan(kind);
  const store = new PlanStore(plan, (changed) => savePlan(kind, changed), kind !== 'shared');
  const sync = createSync(kind, store);
  show(
    <PlanProvider store={store}>
      <SyncProvider services={{ kind, sync, backups }}>
        <App />
      </SyncProvider>
    </PlanProvider>,
  );
  startSync(store, sync, backups);
  window.addEventListener('pageshow', ({ persisted }) => {
    // The Back button can bring back this page as it was, unaware of anything saved since.
    if (persisted) window.location.reload();
  });
  onPlanSavedElsewhere(kind, () => {
    const latest = loadPlan(kind);
    if (latest.status === 'loaded') store.receive(latest.plan);
    // Starting again ends any sync under way, so nothing can save over a plan it doesn't understand.
    if (latest.status === 'unreadable') window.location.reload();
  });
}

// Keeps a copy of the app itself, so that it opens without the internet.
if (import.meta.env.PROD) navigator.serviceWorker?.register('./sw.js');
