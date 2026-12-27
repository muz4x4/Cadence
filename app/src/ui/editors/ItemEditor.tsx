import { useEffect, useRef, useState } from 'react';
import { FIRST_DATE, LAST_DATE } from '../../domain/dates';
import { listFacets, optionsOf, PROJECTS } from '../../domain/facets';
import { possibleParents, subItemsOf } from '../../domain/grid';
import {
  addItem,
  addSubItem,
  changesBetween,
  deleteItem,
  duplicateItem,
  editItem,
  type ItemFields,
  problemWith,
} from '../../domain/itemActions';
import { findLive, newId } from '../../domain/records';
import type { Plan } from '../../domain/types';
import { usePlan, useRun } from '../../state/PlanContext';
import { ConfirmButton } from '../common/ConfirmButton';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import { ITEM_TYPE_NAMES } from '../common/itemTypes';
import { QuickAdd } from '../common/QuickAdd';
import { Chips } from './Chips';
import styles from './Editors.module.css';
import { Field } from './Field';

export interface ItemDraft {
  /** Null for a new item, which isn't in the plan until it is saved. */
  readonly id: string | null;
  readonly fields: ItemFields;
}

interface ItemEditorProps {
  draft: ItemDraft;
  onClose: () => void;
  onOpenItem: (itemId: string) => void;
  onSaved: (plan: Plan, itemId: string) => void;
}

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
  const hasProject = facets.some((facet) => facet.id === PROJECTS && optionsOf(fields, facet).length > 0);

  useEffect(() => {
    if (!id) titleRef.current?.focus();
  }, [id]);

  const change = (changes: Partial<ItemFields>) => {
    setFields((now) => ({ ...now, ...changes }));
    setProblem(null);
  };

  /** Saves and returns the resulting plan, or says what is wrong and returns undefined. */
  const save = (edited: ItemFields = fields): { plan: Plan; itemId: string } | undefined => {
    const found = problemWith(edited);
    setProblem(found);
    if (found) return undefined;
    const itemId = id ?? newId();
    const saved = run((current) =>
      id ? editItem(current, id, original, edited) : addItem(current, itemId, edited),
    );
    return { plan: saved, itemId };
  };

  const saveAndFinish = (edited?: ItemFields) => {
    const saved = save(edited);
    if (saved) onSaved(saved.plan, saved.itemId);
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

  const onTapOutside = () => {
    const isUnchanged = Object.keys(changesBetween(original, fields)).length === 0;
    if (isUnchanged) onClose();
    else saveAndFinish();
  };

  const typeName = fields.parentId ? 'Sub-item' : ITEM_TYPE_NAMES[type];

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
              min={FIRST_DATE}
              max={LAST_DATE}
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
                  min={FIRST_DATE}
                  max={LAST_DATE}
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
          <Chips key={facet.id} facet={facet} fields={fields} onChange={change} />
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
                className={`${controls.button} ${styles.subItem}`}
                onClick={() => saveAndOpen(subItem.id)}
              >
                {subItem.title}
              </button>
            ))}
            <QuickAdd
              label="Add a sub-item"
              onAdd={(title) => run((current) => addSubItem(current, newId(), id, title))}
            />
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
