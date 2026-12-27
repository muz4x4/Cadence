import { useEffect, useRef, useState } from 'react';
import { listFacets, optionsOf, PROJECTS } from '../../domain/facets';
import {
  addItem,
  canHoldSubItems,
  changesBetween,
  duplicateItem,
  editItem,
  type ItemFields,
  makeOwnItem,
  problemWith,
} from '../../domain/itemActions';
import { findLive, newId } from '../../domain/records';
import type { Plan } from '../../domain/types';
import { useCanEdit, usePlan, useRun } from '../../state/PlanContext';
import controls from '../common/controls.module.css';
import { Dialog } from '../common/Dialog';
import { Field } from '../common/Field';
import { ITEM_TYPE_NAMES } from '../common/itemTypes';
import { RemoveButton } from '../common/RemoveButton';
import styles from './Editors.module.css';
import { LabelPicker } from './LabelPicker';
import { SubItemList } from './SubItemList';
import { WhenFields } from './WhenFields';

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
  const canEdit = useCanEdit();
  /** As it was when the editor opened. */
  const [original] = useState(draft.fields);
  const [fields, setFields] = useState(original);
  const [problem, setProblem] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const { id } = draft;
  const { type } = fields;
  const isMilestone = type === 'milestone';
  const parent = fields.parentId ? findLive(plan, 'items', fields.parentId) : undefined;
  const facets = listFacets(plan).filter((facet) => !isMilestone || facet.id === PROJECTS);
  const hasProject = facets.some((facet) => facet.id === PROJECTS && optionsOf(fields, facet).length > 0);

  useEffect(() => {
    if (!id) titleRef.current?.focus();
  }, [id]);

  const change = (changes: Partial<ItemFields>) => {
    setFields((now) => ({ ...now, ...changes }));
    setProblem(null);
  };

  /** Saves and returns the resulting plan, or says what is wrong and returns undefined. */
  const save = (): { plan: Plan; itemId: string } | undefined => {
    const found = problemWith(fields);
    setProblem(found);
    if (found) return undefined;
    const itemId = id ?? newId();
    const saved = run((current) =>
      id ? editItem(current, id, original, fields) : addItem(current, itemId, fields),
    );
    return { plan: saved, itemId };
  };

  const saveAndFinish = () => {
    const saved = save();
    if (saved) onSaved(saved.plan, saved.itemId);
  };

  const saveAndOpen = (itemId: string) => {
    if (!canEdit || save()) onOpenItem(itemId);
  };

  const saveAsOwnItem = (subItemId: string) => {
    if (save())
      onSaved(
        run((current) => makeOwnItem(current, subItemId)),
        subItemId,
      );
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
        <fieldset className={styles.fields} disabled={!canEdit} aria-label="Details">
          <input
            ref={titleRef}
            className={`${controls.input} ${styles.title}`}
            aria-label="Title"
            placeholder="Title"
            value={fields.title}
            onChange={(event) => change({ title: event.target.value })}
          />

          <WhenFields fields={fields} parentTitle={parent?.title} onChange={change} />

          <LabelPicker facets={facets} value={fields} onChange={change} />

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
        </fieldset>

        {id && canHoldSubItems(fields) && <SubItemList parentId={id} onOpen={saveAndOpen} />}

        {canEdit && id && fields.parentId && (
          <button
            type="button"
            className={`${controls.button} ${controls.start}`}
            onClick={() => saveAsOwnItem(id)}
          >
            Make it its own item
          </button>
        )}

        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}

        {canEdit && (
          <footer className={styles.footer}>
            {id && (
              <>
                <RemoveButton
                  target={{ collection: 'items', id }}
                  name={original.title}
                  text="Remove"
                  onRemoved={onClose}
                />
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
        )}
      </form>
    </Dialog>
  );
}
