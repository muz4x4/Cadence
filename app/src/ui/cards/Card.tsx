import { useDraggable, useDroppable } from '@dnd-kit/core';
import { CalendarDays, ChevronRight } from 'lucide-react';
import { formatDayMonth, formatTime, formatWeekday } from '../../domain/dates';
import { optionsOf, PROJECTS } from '../../domain/facets';
import { subItemsOf } from '../../domain/grid';
import type { Item } from '../../domain/types';
import styles from './Card.module.css';
import { useCardSettings } from './CardContext';
import type { DragSource, DropTarget } from './dragTypes';

/** A card that can be dragged. Sub-items can be dropped on it. */
export function Card({ item, cell }: { item: Item; cell: DragSource['cell'] }) {
  const source: DragSource = { itemId: item.id, isSubItem: false, cell };
  const id = `${item.id} ${cell?.rowId} ${cell?.column}`;
  const drag = useDraggable({ id, data: source });
  const target: DropTarget = { kind: 'card', itemId: item.id };
  const drop = useDroppable({ id: `card ${id}`, data: target, disabled: item.type !== 'item' });

  return (
    <div
      ref={(node) => {
        drag.setNodeRef(node);
        drop.setNodeRef(node);
      }}
      {...drag.listeners}
      className={drag.isDragging ? styles.lifted : undefined}
    >
      <CardFace item={item} idPrefix={id} />
    </div>
  );
}

/** How a card looks, without the dragging. Also drawn under her finger during a drag. */
export function CardFace({ item, idPrefix }: { item: Item; idPrefix: string }) {
  const { plan, facets, colourFacet, cardFields, unfoldedIds, onToggleFold, onOpen } = useCardSettings();
  const [colourOption] = optionsOf(item, colourFacet);
  const subItems = subItemsOf(plan, item.id);
  const unfolded = unfoldedIds.has(item.id);

  const isEvent = item.type === 'event';
  const labels = facets.filter((facet) => facet.id !== PROJECTS).flatMap((facet) => optionsOf(item, facet));
  const projects = facets.filter((facet) => facet.id === PROJECTS).flatMap((facet) => optionsOf(item, facet));

  return (
    <article
      className={styles.card}
      data-type={item.type}
      data-colour={colourOption?.colour}
      title={colourOption?.name}
    >
      <button type="button" className={styles.title} onClick={() => onOpen(item.id)}>
        {isEvent && <CalendarDays size={14} aria-label="Event" />}
        <span>{item.title}</span>
      </button>
      {item.date && (isEvent || cardFields.includes('date')) && <p className={styles.date}>{when(item)}</p>}
      {cardFields.includes('description') && item.description && (
        <p className={styles.description}>{item.description}</p>
      )}
      {cardFields.includes('projects') && projects.length > 0 && (
        <p className={styles.description}>{projects.map((project) => project.name).join(', ')}</p>
      )}
      {cardFields.includes('labels') && labels.length > 0 && (
        <ul className={styles.labels}>
          {labels.map((label) => (
            <li key={label.id} data-colour={label.colour}>
              {label.name}
            </li>
          ))}
        </ul>
      )}
      {subItems.length > 0 && (
        <button
          type="button"
          className={styles.fold}
          aria-expanded={unfolded}
          onClick={() => onToggleFold(item.id)}
        >
          <ChevronRight size={14} />
          {subItems.length} inside
        </button>
      )}
      {unfolded && subItems.map((sub) => <SubCard key={sub.id} item={sub} idPrefix={idPrefix} />)}
    </article>
  );
}

function SubCard({ item, idPrefix }: { item: Item; idPrefix: string }) {
  const { colourFacet, onOpen } = useCardSettings();
  const source: DragSource = { itemId: item.id, isSubItem: true, cell: null };
  const drag = useDraggable({ id: `${idPrefix} ${item.id}`, data: source });
  return (
    <div
      ref={drag.setNodeRef}
      {...drag.listeners}
      className={styles.subCard}
      data-lifted={drag.isDragging}
      data-colour={optionsOf(item, colourFacet)[0]?.colour}
    >
      <button type="button" className={styles.title} onClick={() => onOpen(item.id)}>
        <span>{item.title}</span>
      </button>
    </div>
  );
}

/** 'Thu 11 Feb', 'Fri 12 Feb – Sun 14 Feb' or 'Sat 13 Feb, 6 pm'. */
function when({ date, endDate, time }: Item): string {
  if (!date) return '';
  const day = `${formatWeekday(date)} ${formatDayMonth(date)}`;
  const end = endDate && endDate !== date ? ` – ${formatWeekday(endDate)} ${formatDayMonth(endDate)}` : '';
  return day + end + (time ? `, ${formatTime(time)}` : '');
}
