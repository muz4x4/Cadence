import { LayoutGrid, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { listFacets, PROJECTS, pickFacet } from '../../domain/facets';
import { nextColour } from '../../domain/labelActions';
import { createRecord, deleteRecord, liveRecords, newId, updateRecord } from '../../domain/records';
import type { SavedView, ViewSettings } from '../../domain/types';
import { usePlan, useRun } from '../../state/PlanContext';
import { ColourDot } from '../common/ColourDot';
import { ConfirmButton } from '../common/ConfirmButton';
import controls from '../common/controls.module.css';
import { Fold } from './Fold';
import styles from './Menu.module.css';
import { NameButton } from './NameButton';
import { Sidebar } from './Sidebar';

interface MenuProps {
  settings: ViewSettings;
  viewId: string | null;
  onOpenView: (view: SavedView) => void;
  onShowAll: () => void;
  onShowProject: (projectId: string) => void;
  onEditGroup: (groupId: string) => void;
  onEditProject: (projectId: string) => void;
  onReset: () => void;
  onClose: () => void;
}

export function Menu(props: MenuProps) {
  const { settings, viewId, onOpenView, onShowAll, onShowProject, onEditGroup, onEditProject } = props;
  const plan = usePlan();
  const run = useRun();

  const views = liveRecords(plan, 'views').sort((a, b) => a.name.localeCompare(b.name));
  const projects = pickFacet(listFacets(plan), PROJECTS).options;
  const archived = liveRecords(plan, 'projects').filter((project) => project.archived);

  const addGroup = (name: string) => {
    const id = newId();
    run((current) => createRecord(current, 'groups', id, { name }));
    onEditGroup(id);
  };

  const addProject = (name: string) => {
    const id = newId();
    const fields = { name, colour: nextColour(projects), start: null, end: null, archived: false };
    run((current) => createRecord(current, 'projects', id, fields));
    onEditProject(id);
  };

  const viewList = (starred: boolean) => {
    const shown = views.filter((view) => view.starred === starred);
    if (!shown.length) return null;
    return (
      <Section title={starred ? 'Starred' : 'Saved views'}>
        {shown.map((view) => (
          <ViewRow
            key={view.id}
            view={view}
            isCurrent={view.id === viewId}
            onOpen={() => onOpenView(view)}
            onToggleStar={() =>
              run((current) => updateRecord(current, 'views', view.id, { starred: !starred }))
            }
            onDelete={() => run((current) => deleteRecord(current, 'views', view.id))}
          />
        ))}
      </Section>
    );
  };

  return (
    <Sidebar title="Cadence" side="left" onClose={props.onClose}>
      <button
        type="button"
        className={styles.link}
        aria-current={viewId === null && !settings.filterIds.length}
        onClick={onShowAll}
      >
        <LayoutGrid size={16} />
        Workspace
      </button>

      {viewList(true)}
      {viewList(false)}

      <Section title="Groups">
        {liveRecords(plan, 'groups').map((group) => (
          <li key={group.id}>
            <button type="button" className={styles.link} onClick={() => onEditGroup(group.id)}>
              {group.name}
            </button>
          </li>
        ))}
        <li>
          <NameButton className={styles.add} prompt="Name the group" onAdd={addGroup}>
            <Plus size={16} />
            New group
          </NameButton>
        </li>
      </Section>

      <Section title="Projects">
        {projects.map((project) => (
          <li key={project.id} className={styles.row}>
            <button type="button" className={styles.link} onClick={() => onShowProject(project.id)}>
              <ColourDot colour={project.colour} />
              {project.name}
            </button>
            <button
              type="button"
              className={controls.iconButton}
              aria-label={`Edit ${project.name}`}
              onClick={() => onEditProject(project.id)}
            >
              <Pencil size={15} />
            </button>
          </li>
        ))}
        <li>
          <NameButton className={styles.add} prompt="Name the project" onAdd={addProject}>
            <Plus size={16} />
            New project
          </NameButton>
        </li>
        {archived.length > 0 && (
          <li>
            <Fold title="Archived">
              {archived.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  className={styles.link}
                  onClick={() => onEditProject(project.id)}
                >
                  {project.name}
                </button>
              ))}
            </Fold>
          </li>
        )}
      </Section>

      <footer className={styles.footer}>
        <Fold title="Settings">
          <ConfirmButton className={controls.danger} question="Replace everything?" onConfirm={props.onReset}>
            Reset sample data
          </ConfirmButton>
        </Fold>
        <p>v{__APP_VERSION__} · Sample data only for now</p>
      </footer>
    </Sidebar>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className={styles.heading}>{title}</h3>
      <ul>{children}</ul>
    </section>
  );
}

interface ViewRowProps {
  view: SavedView;
  isCurrent: boolean;
  onOpen: () => void;
  onToggleStar: () => void;
  onDelete: () => void;
}

function ViewRow({ view, isCurrent, onOpen, onToggleStar, onDelete }: ViewRowProps) {
  return (
    <li className={styles.row}>
      <button type="button" className={styles.link} aria-current={isCurrent} onClick={onOpen}>
        {view.name}
      </button>
      <button
        type="button"
        className={controls.iconButton}
        aria-label={`Star ${view.name}`}
        aria-pressed={view.starred}
        onClick={onToggleStar}
      >
        <Star size={15} fill={view.starred ? 'currentColor' : 'none'} />
      </button>
      <ConfirmButton
        className={controls.iconButton}
        question="Delete?"
        label={`Delete ${view.name}`}
        onConfirm={onDelete}
      >
        <Trash2 size={15} />
      </ConfirmButton>
    </li>
  );
}
