import { LayoutGrid, Pencil, Settings, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { listFacets, PROJECTS, pickFacet } from '../../domain/facets';
import { addProject, type ListName, moveInList } from '../../domain/listActions';
import { byOrder } from '../../domain/order';
import { activeRecords, newId, updateRecord } from '../../domain/records';
import type { SavedView, ViewSettings } from '../../domain/types';
import { useCanEdit, usePlan, useRun } from '../../state/PlanContext';
import { useSyncServices } from '../../state/SyncContext';
import { ColourDot } from '../common/ColourDot';
import controls from '../common/controls.module.css';
import { NameButton } from '../common/NameButton';
import { PLAN_NAMES } from '../common/planNames';
import { RemoveButton } from '../common/RemoveButton';
import { SortableList, SortableRow } from '../common/SortableList';
import { Fold } from './Fold';
import styles from './Menu.module.css';
import { Sidebar } from './Sidebar';

interface MenuProps {
  settings: ViewSettings;
  viewId: string | null;
  /** The group whose dashboard is showing, if any. */
  dashboardGroupId: string | null;
  openFolds: ReadonlySet<string>;
  onToggleFold: (id: string) => void;
  onOpenView: (view: SavedView) => void;
  onShowAll: () => void;
  onShowProject: (projectId: string) => void;
  onOpenDashboard: (groupId: string) => void;
  onEditProject: (projectId: string) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function Menu(props: MenuProps) {
  const { settings, viewId, dashboardGroupId, openFolds, onToggleFold } = props;
  const { onOpenView, onShowAll, onShowProject, onOpenDashboard, onEditProject, onOpenSettings } = props;
  const plan = usePlan();
  const run = useRun();
  const canEdit = useCanEdit();
  const { kind } = useSyncServices();

  const views = activeRecords(plan, 'views').sort(byOrder);
  const starred = views.filter((view) => view.starred);
  const unstarred = views.filter((view) => !view.starred);
  const groups = activeRecords(plan, 'groups').sort(byOrder);
  const projects = pickFacet(listFacets(plan), PROJECTS).options;

  const isGrid = dashboardGroupId === null;
  const { filterIds } = settings;
  const isShownProject = (id: string) =>
    isGrid && viewId === null && filterIds.length === 1 && filterIds[0] === id;

  const fold = (title: string, content: ReactNode) => {
    const id = `menu ${title}`;
    return (
      <Fold title={title} isOpen={openFolds.has(id)} onToggle={() => onToggleFold(id)}>
        {content}
      </Fold>
    );
  };

  const move = (list: ListName, ids: readonly string[]) => (id: string, beforeId: string | null) =>
    run((current) => moveInList(current, list, ids, id, beforeId));

  const viewList = (shown: readonly SavedView[]) => {
    const ids = shown.map((view) => view.id);
    return (
      <SortableList ids={ids} onMove={move('views', ids)}>
        {shown.map((view) => (
          <ViewRow
            key={view.id}
            view={view}
            isCurrent={isGrid && view.id === viewId}
            onOpen={() => onOpenView(view)}
          />
        ))}
      </SortableList>
    );
  };

  const addAndEditProject = (name: string) => {
    const id = newId();
    run((current) => addProject(current, id, name));
    onEditProject(id);
  };

  const groupIds = groups.map((group) => group.id);
  const projectIds = projects.map((project) => project.id);

  return (
    <Sidebar title="Cadence" side="left" onClose={props.onClose}>
      <button
        type="button"
        className={styles.link}
        aria-current={isGrid && viewId === null && !filterIds.length}
        onClick={onShowAll}
      >
        <LayoutGrid size={16} />
        Workspace
      </button>

      <div>
        {starred.length > 0 && fold('Starred', viewList(starred))}
        {unstarred.length > 0 && fold('Saved views', viewList(unstarred))}

        {fold(
          'Groups',
          <SortableList ids={groupIds} onMove={move('groups', groupIds)}>
            {groups.map(({ id, name }) => (
              <SortableRow key={id} id={id} name={name} isCurrent={id === dashboardGroupId}>
                <button
                  type="button"
                  className={styles.link}
                  aria-current={id === dashboardGroupId}
                  onClick={() => onOpenDashboard(id)}
                >
                  {name}
                </button>
              </SortableRow>
            ))}
          </SortableList>,
        )}

        {fold(
          'Projects',
          <>
            <SortableList ids={projectIds} onMove={move('projects', projectIds)}>
              {projects.map(({ id, name, colour }) => (
                <SortableRow
                  key={id}
                  id={id}
                  name={name}
                  isCurrent={isShownProject(id)}
                  actions={
                    canEdit && (
                      <span className={styles.actions}>
                        <button
                          type="button"
                          className={controls.iconButton}
                          aria-label={`Edit ${name}`}
                          onClick={() => onEditProject(id)}
                        >
                          <Pencil size={15} />
                        </button>
                        <RemoveButton target={{ collection: 'projects', id }} name={name} />
                      </span>
                    )
                  }
                >
                  <button
                    type="button"
                    className={styles.link}
                    aria-current={isShownProject(id)}
                    onClick={() => onShowProject(id)}
                  >
                    <ColourDot colour={colour} />
                    {name}
                  </button>
                </SortableRow>
              ))}
            </SortableList>
            <NameButton className={styles.add} prompt="Name the project" onAdd={addAndEditProject}>
              New project…
            </NameButton>
          </>,
        )}
      </div>

      <footer className={styles.footer}>
        <button type="button" className={styles.link} onClick={onOpenSettings}>
          <Settings size={16} />
          Settings
        </button>
        <p>
          v{__APP_VERSION__} · {PLAN_NAMES[kind]}
        </p>
      </footer>
    </Sidebar>
  );
}

interface ViewRowProps {
  view: SavedView;
  isCurrent: boolean;
  onOpen: () => void;
}

function ViewRow({ view, isCurrent, onOpen }: ViewRowProps) {
  const run = useRun();
  const canEdit = useCanEdit();
  const { id, name, starred } = view;
  return (
    <SortableRow
      id={id}
      name={name}
      isCurrent={isCurrent}
      actions={
        canEdit && (
          <span className={styles.actions}>
            <button
              type="button"
              className={controls.iconButton}
              aria-label={`Star ${name}`}
              aria-pressed={starred}
              onClick={() => run((plan) => updateRecord(plan, 'views', id, { starred: !starred }))}
            >
              <Star size={15} fill={starred ? 'currentColor' : 'none'} />
            </button>
            <RemoveButton target={{ collection: 'views', id }} name={name} />
          </span>
        )
      }
    >
      <button type="button" className={styles.link} aria-current={isCurrent} onClick={onOpen}>
        {name}
      </button>
    </SortableRow>
  );
}
