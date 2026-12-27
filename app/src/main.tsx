import { StrictMode } from 'react';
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

createRoot(container).render(<StrictMode>{start()}</StrictMode>);

function start() {
  const loaded = loadPlan();
  if (loaded.status === 'unreadable') return <UnreadablePlan />;

  const store = new PlanStore(loaded.status === 'loaded' ? loaded.plan : samplePlan(today()), savePlan);
  onPlanSavedElsewhere(() => {
    const latest = loadPlan();
    if (latest.status === 'loaded') store.replace(latest.plan);
  });
  return (
    <PlanProvider store={store}>
      <App />
    </PlanProvider>
  );
}
