import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type Facet, listFacets, PROJECTS, withOptions } from '../../domain/facets';
import { possibleParents, subItemsOf } from '../../domain/grid';
import {
  addItem,
  BLANK_ITEM,
  deleteItem,
  duplicateItem,
  type ItemFields,
  problemWith,
  setParent,
  updateItem,
} from '../../domain/itemActions';
import { findLive, newId } from '../../domain/records';
import type { Item, ItemType, Plan } from '../../domain/types';
import { usePlan, useRun } from '../../state/PlanContext';
import { ConfirmButton } from '../common/ConfirmButton';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import { QuickAdd } from '../common/QuickAdd';
import styles from './Editors.module.css';

export interface ItemDraft {
  /** Null for a new item, which isn't in the plan until it is saved. */
  readonly id: string | null;
  readonly fields: ItemFields;
}

interface ItemEditorProps {
  draft: ItemDraft;
  onClose: () => void;
  onOpenItem: (itemId: string) => void;
  onSaved: (item: Item) => void;
}

const TYPE_NAMES: Record<ItemType, string> = { item: 'Item', event: 'Event', milestone: 'Milestone' };

export function ItemEditor({ draft, onClose, onOpenItem, onSaved }: ItemEditorProps) {
  const plan = usePlan();
  const run = useRun();
  /** As it was when the editor opened. */
  const [original] = useState(draft.fields);
  const [fields, setFields] = useState(original);
  const [problem, setProblem] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const { id } = draft;
  const { type } = fields;
  const isMilestone = type === 'milestone';
  const parent = fields.parentId ? findLive(plan, 'items', fields.parentId) : undefined;
  const subItems = id ? subItemsOf(plan, id) : [];
  const facets = listFacets(plan).filter(
    (facet) => facet.options.length > 0 && (!isMilestone || facet.id === PROJECTS),
  );
  const hasProject = facets.some((facet) => facet.id === PROJECTS && selectedIn(fields, facet).length > 0);

  useEffect(() => {
    if (!id) titleRef.current?.focus();
  }, [id]);

  const change = (changes: Partial<ItemFields>) => {
    setFields((now) => ({ ...now, ...changes }));
    setProblem(null);
  };

  /** Saves and returns the item, or says what is wrong and returns undefined. */
  const save = (edited: ItemFields = fields): Item | undefined => {
    const complete = edited.date ? edited : { ...edited, endDate: null };
    const found = problemWith(complete);
    setProblem(found);
    if (found) return undefined;
    const savedId = id ?? newId();
    const next = id ? applyEdits(plan, id, original, complete) : addItem(plan, savedId, complete);
    run(() => next);
    return findLive(next, 'items', savedId);
  };

  const saveAndFinish = (edited?: ItemFields) => {
    const saved = save(edited);
    if (saved) onSaved(saved);
  };

  const saveAndOpen = (itemId: string) => {
    if (save()) onOpenItem(itemId);
  };

  const duplicate = (originalId: string) => {
    if (!save()) return;
    const copyId = newId();
    run((current) => duplicateItem(current, originalId, copyId));
    onOpenItem(copyId);
  };

  const addSubItem = (parentId: string, title: string) =>
    run((current) => {
      const saved = findLive(current, 'items', parentId);
      if (!saved) return current;
      const { labelIds, projectIds } = saved;
      return addItem(current, newId(), { ...BLANK_ITEM, title, parentId, labelIds, projectIds });
    });

  const onTapOutside = () => {
    const isUnchanged = Object.keys(changesBetween(original, fields)).length === 0;
    const isAbandoned = !id && !fields.title.trim();
    if (isUnchanged || isAbandoned) onClose();
    else saveAndFinish();
  };

  const typeName = fields.parentId ? 'Sub-item' : TYPE_NAMES[type];

  return (
    <Dialog
      title={id ? typeName : `New ${typeName.toLowerCase()}`}
      onClose={onClose}
      onTapOutside={onTapOutside}
    >
      <form
        className={styles.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          saveAndFinish();
        }}
      >
        <input
          ref={titleRef}
          className={`${controls.input} ${styles.title}`}
          aria-label="Title"
          placeholder="Title"
          value={fields.title}
          onChange={(event) => change({ title: event.target.value })}
        />

        <div className={styles.columns}>
          <Field label="Date" hint={parent && !fields.date ? `Same day as ${parent.title}` : undefined}>
            <input
              type="date"
              max="2099-12-31"
              className={controls.input}
              value={fields.date ?? ''}
              onChange={(event) => change({ date: event.target.value || null })}
            />
          </Field>
          {!isMilestone && (
            <>
              <Field label="End date">
                <input
                  type="date"
                  max="2099-12-31"
                  className={controls.input}
                  value={fields.endDate ?? ''}
                  onChange={(event) => change({ endDate: event.target.value || null })}
                />
              </Field>
              <Field label="Time">
                <input
                  type="time"
                  className={controls.input}
                  value={fields.time ?? ''}
                  onChange={(event) => change({ time: event.target.value || null })}
                />
              </Field>
            </>
          )}
        </div>

        {facets.map((facet) => (
          <Chips
            key={facet.id}
            facet={facet}
            selectedIds={selectedIn(fields, facet)}
            onChange={(ids) => change(withOptions(fields, facet, ids))}
          />
        ))}

        {isMilestone && (
          <label className={styles.checkbox}>
            <input
              type="checkbox"
              checked={fields.showEverywhere || !hasProject}
              disabled={!hasProject}
              onChange={(event) => change({ showEverywhere: event.target.checked })}
            />
            Show in every view
          </label>
        )}

        <Field label="Description">
          <textarea
            className={controls.input}
            rows={3}
            placeholder="A caption, or a link to Notion"
            value={fields.description}
            onChange={(event) => change({ description: event.target.value })}
          />
        </Field>

        {id && type === 'item' && !fields.parentId && (
          <section className={styles.section} aria-label="Sub-items">
            <h3>Sub-items</h3>
            {subItems.map((subItem) => (
              <button
                key={subItem.id}
                type="button"
                className={controls.button}
                onClick={() => saveAndOpen(subItem.id)}
              >
                {subItem.title}
              </button>
            ))}
            <QuickAdd label="Add a sub-item" onAdd={(title) => addSubItem(id, title)} />
          </section>
        )}

        {id && type === 'item' && subItems.length === 0 && (
          <Field label="Inside">
            <select
              className={controls.input}
              value={fields.parentId ?? ''}
              onChange={(event) => change({ parentId: event.target.value || null })}
            >
              <option value="">None</option>
              {possibleParents(plan, id).map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.title}
                </option>
              ))}
            </select>
          </Field>
        )}
        {id && original.parentId && fields.parentId && (
          <button
            type="button"
            className={`${controls.button} ${styles.start}`}
            onClick={() => saveAndFinish({ ...fields, parentId: null })}
          >
            Make it its own item
          </button>
        )}

        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}

        <footer className={styles.footer}>
          {id && (
            <>
              <ConfirmButton
                className={controls.danger}
                question={subItems.length ? 'Delete it and its sub-items?' : 'Delete it?'}
                onConfirm={() => {
                  run((current) => deleteItem(current, id));
                  onClose();
                }}
              >
                Delete
              </ConfirmButton>
              <button type="button" className={controls.button} onClick={() => duplicate(id)}>
                Duplicate
              </button>
            </>
          )}
          <span className={styles.space} />
          <button type="button" className={controls.button} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={controls.primary}>
            Save
          </button>
        </footer>
      </form>
    </Dialog>
  );
}

interface FieldProps {
  label: string;
  hint?: string | undefined;
  children: ReactNode;
}

function Field({ label, hint, children }: FieldProps) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed in as children
    <label className={styles.field}>
      {label}
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

interface ChipsProps {
  facet: Facet;
  selectedIds: readonly string[];
  onChange: (optionIds: string[]) => void;
}

function Chips({ facet, selectedIds, onChange }: ChipsProps) {
  return (
    <fieldset className={styles.chips}>
      <legend>{facet.name}</legend>
      {facet.options.map(({ id, name, description, colour }) => {
        const isSelected = selectedIds.includes(id);
        return (
          <button
            key={id}
            type="button"
            className={styles.chip}
            data-colour={colour}
            aria-pressed={isSelected}
            title={description || undefined}
            onClick={() =>
              onChange(isSelected ? selectedIds.filter((other) => other !== id) : [...selectedIds, id])
            }
          >
            {name}
          </button>
        );
      })}
    </fieldset>
  );
}

function selectedIn({ labelIds, projectIds }: ItemFields, facet: Facet): string[] {
  const ids = facet.id === PROJECTS ? projectIds : labelIds;
  return facet.options.map((option) => option.id).filter((id) => ids.includes(id));
}

/** Only what she changed, so an edit made elsewhere while the editor was open isn't undone. */
function changesBetween(before: ItemFields, after: ItemFields): Partial<ItemFields> {
  const keys = Object.keys(after) as (keyof ItemFields)[];
  const changed = keys.filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  return Object.fromEntries(changed.map((key) => [key, after[key]]));
}

function applyEdits(plan: Plan, id: string, before: ItemFields, after: ItemFields): Plan {
  const { parentId, ...changes } = changesBetween(before, { ...after, title: after.title.trim() });
  const edited = updateItem(plan, id, changes);
  return parentId === undefined ? edited : setParent(edited, id, parentId);
}
