import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Plan, SavedView, ViewSettings } from '../domain/types';
import { defaultView, withoutDeleted } from '../domain/views';
import { type DeviceState, loadDeviceState, type Panel, saveDeviceState } from '../storage/deviceStorage';

export type { Panel };

/** Below this width the panels lie over the grid, so only one opens at a time. Sidebar.module.css agrees. */
const NARROW = '(max-width: 999px)';

/** What this device is looking at: the view's settings, and which sidebars are open. */
export function useViewState(plan: Plan) {
  const [state, setState] = useState<DeviceState>(
    () => loadDeviceState() ?? { settings: defaultView(plan), viewId: null, openPanels: firstPanels() },
  );
  useEffect(() => saveDeviceState(state), [state]);

  const settings = useMemo(() => withoutDeleted(plan, state.settings), [plan, state.settings]);

  const changeSettings = useCallback(
    (changes: Partial<ViewSettings>) =>
      setState((now) => ({ ...now, settings: { ...now.settings, ...changes } })),
    [],
  );

  const openView = useCallback(
    ({ id, settings }: Pick<SavedView, 'id' | 'settings'>) =>
      setState((now) => ({ ...now, settings, viewId: id })),
    [],
  );

  /** Leaves any saved view, keeping the rows, colours and scale in use. */
  const showOnly = useCallback(
    (filterIds: readonly string[]) =>
      setState((now) => ({ ...now, viewId: null, settings: { ...now.settings, filterIds } })),
    [],
  );

  const togglePanel = useCallback(
    (panel: Panel) =>
      setState((now) => {
        const others = now.openPanels.filter((open) => open !== panel);
        if (others.length < now.openPanels.length) return { ...now, openPanels: others };
        return { ...now, openPanels: isNarrow() ? [panel] : [...others, panel] };
      }),
    [],
  );

  /** On a narrow screen, uncovers the grid once she has chosen something. */
  const uncoverGrid = useCallback(() => {
    if (isNarrow()) setState((now) => ({ ...now, openPanels: [] }));
  }, []);

  return { ...state, settings, changeSettings, openView, showOnly, togglePanel, uncoverGrid };
}

const isNarrow = () => window.matchMedia(NARROW).matches;

function firstPanels(): Panel[] {
  if (isNarrow()) return [];
  return window.innerWidth < 1300 ? ['menu'] : ['menu', 'filters', 'inbox'];
}
