import { useDraggable } from '@dnd-kit/core';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { type FacetOption, optionsOf, PROJECTS } from '../../domain/facets';
import { subItemsOf } from '../../domain/grid';
import { canHoldSubItems } from '../../domain/itemActions';
import type { Item } from '../../domain/types';
import { describeDays, describeWhen } from '../../domain/when';
import { useCanEdit } from '../../state/PlanContext';
import styles from './Card.module.css';
import { useCardSettings } from './CardContext';
import { useDragState } from './DragContext';
import type { CellRef, DragSource } from './dragTypes';
import { cardMark, dropZone, subItemMark } from './dropZones';

/** Whether a dragged card would land beside this one. */
export type InsertMark = 'before' | 'after' | undefined;

/** Which card in a list shows the mark, given where the drop would go. Undefined means not here. */
export function insertMark(
  items: readonly Item[],
  index: number,
  beforeId: string | null | undefined,
): InsertMark {
  if (items[index]?.id === beforeId) return 'before';
  return beforeId === null && index === items.length - 1 ? 'after' : undefined;
}

/** How a card is drawn when it runs across several columns. */
interface BarShape {
  /** The last column it touches. */
  readonly to: number;
  /** Whether it runs past the left or right of what is on the screen. */
  readonly comesFromBefore: boolean;
  readonly goesOnAfter: boolean;
}

interface CardProps {
  item: Item;
  /** The cell it is in, or the first one for a bar. Null in the inbox. */
  cell: CellRef | null;
  bar?: BarShape;
  mark?: InsertMark;
}

/** A card that can be dragged, stretched from either end, and given sub-items. */
export function Card({ item, cell, bar, mark }: CardProps) {
  const id = `${item.id} ${cell?.rowId} ${bar ? 'bar' : cell?.column}`;
  const source: DragSource = { kind: 'item', itemId: item.id, cell, isBar: bar !== undefined };
  const { setNodeRef, listeners, isDragging } = useDraggable({ id, data: source, disabled: !useCanEdit() });
  const { target } = useDragState();
  const zone = dropZone({ kind: 'card', itemId: item.id, canHoldSubItems: canHoldSubItems(item) });

  return (
    <div
      ref={(node) => {
        setNodeRef(node);
        zone(node);
      }}
      {...listeners}
      {...cardMark(item.id)}
      className={styles.holder}
      data-lifted={isDragging}
      data-insert={mark}
      data-filling={target?.kind === 'inside' && target.parentId === item.id}
    >
      <CardFace item={item} idPrefix={id} bar={bar} />
      {cell && (
        <>
          <Edge id={id} itemId={item.id} edge="start" cell={cell} />
          <Edge id={id} itemId={item.id} edge="end" cell={{ ...cell, column: bar?.to ?? cell.column }} />
        </>
      )}
    </div>
  );
}

interface EdgeProps {
  id: string;
  itemId: string;
  edge: 'start' | 'end';
  cell: CellRef;
}

/** One end of a card. Dragging it makes the item longer or shorter, and tapping it opens the item. */
function Edge({ id, itemId, edge, cell }: EdgeProps) {
  const source: DragSource = { kind: 'edge', itemId, edge, cell };
  const { setNodeRef, listeners } = useDraggable({
    id: `${id} ${edge}`,
    data: source,
    disabled: !useCanEdit(),
  });
  const { onOpen } = useCardSettings();
  return (
    <button
      ref={setNodeRef}
      {...listeners}
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      className={styles.edge}
      data-edge={edge}
      onClick={() => onOpen(itemId)}
    />
  );
}

interface CardFaceProps {
  item: Item;
  idPrefix: string;
  bar?: BarShape | undefined;
}

/** How a card looks, without the dragging. Also drawn under her finger during a drag. */
export function CardFace({ item, idPrefix, bar }: CardFaceProps) {
  const settings = useCardSettings();
  const { plan, facets, colourFacet, cardFields, unfoldedIds, onToggleFold, onOpen } = settings;
  const [colourOption] = optionsOf(item, colourFacet);
  const subItems = subItemsOf(plan, item.id);
  const isUnfolded = unfoldedIds.has(item.id);

  const isEvent = item.type === 'event';
  const labels = facets.filter((facet) => facet.id !== PROJECTS).flatMap((facet) => optionsOf(item, facet));
  const projects = facets.filter((facet) => facet.id === PROJECTS).flatMap((facet) => optionsOf(item, facet));
  const showsWhen = isEvent || cardFields.includes('date');

  return (
    <article
      className={styles.card}
      data-type={item.type}
      data-colour={colourOption?.colour}
      data-bar={bar !== undefined}
      title={colourOption?.name}
    >
      <button type="button" className={styles.open} aria-label={item.title} onClick={() => onOpen(item.id)} />
      <div className={styles.content}>
        <p className={styles.title}>
          {bar?.comesFromBefore && <ChevronLeft size={15} aria-label="Started earlier" />}
          {isEvent && <CalendarDays size={14} aria-label="Event" />}
          <span>{item.title}</span>
        </p>
        {(showsWhen || settings.showDays) && item.date && (
          <p className={styles.small}>{showsWhen ? describeWhen(item) : describeDays(item)}</p>
        )}
        {cardFields.includes('description') && item.description && (
          <p className={styles.small}>{item.description}</p>
        )}
        {cardFields.includes('projects') && projects.length > 0 && (
          <p className={styles.small}>{projects.map((project) => project.name).join(', ')}</p>
        )}
        {cardFields.includes('labels') && <LabelTags labels={labels} />}
        {subItems.length > 0 && (
          <button
            type="button"
            className={styles.fold}
            aria-expanded={isUnfolded}
            onClick={() => onToggleFold(item.id)}
          >
            <ChevronRight size={14} />
            {subItems.length} sub-item{subItems.length === 1 ? '' : 's'}
          </button>
        )}
        {isUnfolded && <SubItems parentId={item.id} items={subItems} idPrefix={idPrefix} />}
      </div>
      {bar?.goesOnAfter && <ChevronRight className={styles.goesOn} size={15} aria-label="Goes on later" />}
    </article>
  );
}

function LabelTags({ labels }: { labels: readonly FacetOption[] }) {
  if (!labels.length) return null;
  return (
    <ul className={styles.labels}>
      {labels.map((label) => (
        <li key={label.id} data-colour={label.colour}>
          {label.name}
        </li>
      ))}
    </ul>
  );
}

function SubItems({ parentId, items, idPrefix }: { parentId: string; items: Item[]; idPrefix: string }) {
  const { target } = useDragState();
  const beforeId = target?.kind === 'inside' && target.parentId === parentId ? target.beforeId : undefined;
  return items.map((item, index) => (
    <SubCard key={item.id} item={item} idPrefix={idPrefix} mark={insertMark(items, index, beforeId)} />
  ));
}

interface SubCardProps {
  item: Item;
  idPrefix: string;
  mark: InsertMark;
}

function SubCard({ item, idPrefix, mark }: SubCardProps) {
  const { colourFacet, onOpen } = useCardSettings();
  const source: DragSource = { kind: 'sub-item', itemId: item.id };
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: `${idPrefix} ${item.id}`,
    data: source,
    disabled: !useCanEdit(),
  });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...subItemMark(item.id)}
      className={styles.subCard}
      data-lifted={isDragging}
      data-insert={mark}
      data-colour={optionsOf(item, colourFacet)[0]?.colour}
    >
      <button type="button" className={styles.subTitle} onClick={() => onOpen(item.id)}>
        {item.title}
      </button>
    </div>
  );
}
