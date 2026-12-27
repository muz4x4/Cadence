import { type ReactNode, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { today } from './domain/dates';
import { samplePlan } from './sample/samplePlan';
import { PlanProvider } from './state/PlanContext';
import { PlanStore } from './state/planStore';
import { loadPlan, onPlanSavedElsewhere, savePlan } from './storage/planStorage';
import { App } from './ui/App';
import { UnreadablePlan } from './ui/UnreadablePlan';
import './ui/theme.css';

const container = document.getElementById('root');
if (!container) throw new Error('The page has no root element');

const root = createRoot(container);
const show = (screen: ReactNode) => root.render(<StrictMode>{screen}</StrictMode>);

const loaded = loadPlan();
if (loaded.status === 'unreadable') {
  show(<UnreadablePlan />);
} else {
  const store = new PlanStore(loaded.status === 'loaded' ? loaded.plan : samplePlan(today()), savePlan);
  show(
    <PlanProvider store={store}>
      <App />
    </PlanProvider>,
  );
  onPlanSavedElsewhere(() => {
    const latest = loadPlan();
    if (latest.status === 'loaded') store.receive(latest.plan);
    // With the app gone from the page, nothing can save over a plan it doesn't understand.
    if (latest.status === 'unreadable') show(<UnreadablePlan />);
  });
}
