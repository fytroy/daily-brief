import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Columns2,
  Eye,
  EyeOff,
  GripVertical,
  Maximize2,
  Minimize2,
  RectangleHorizontal,
  RotateCcw,
} from 'lucide-react';
import type { CardId, CardLayoutItem } from '../types';
import { CARD_LABELS } from '../utils/storage';

interface EditableStackListProps {
  layout: CardLayoutItem[];
  activeProfileLabel: string;
  editMode: boolean;
  onMoveCard: (fromId: CardId, toIndexInVisible: number) => void;
  onStepCard: (id: CardId, direction: -1 | 1) => void;
  onToggleCompact: (id: CardId) => void;
  onToggleSpan: (id: CardId) => void;
  onToggleVisible: (id: CardId) => void;
  onResetLayout: () => void;
  onDoneEditing: () => void;
  renderCard: (item: CardLayoutItem) => ReactNode;
}

interface DragSession {
  pointerId: number;
  cardId: CardId;
  sourceIndex: number;
  startClientY: number;
  startScrollY: number;
  lastClientY: number;
  dropIndex: number;
  itemEl: HTMLElement;
  handleEl: HTMLElement;
}

export function EditableStackList({
  layout,
  activeProfileLabel,
  editMode,
  onMoveCard,
  onStepCard,
  onToggleCompact,
  onToggleSpan,
  onToggleVisible,
  onResetLayout,
  onDoneEditing,
  renderCard,
}: EditableStackListProps) {
  const containerRef = useRef<HTMLElement>(null);
  const itemRefs = useRef<Map<CardId, HTMLDivElement>>(new Map());
  const pendingRectsRef = useRef<Map<CardId, DOMRect> | null>(null);
  const focusReturnRef = useRef<{ cardId: CardId; dir: -1 | 1 } | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const announceTimerRef = useRef<number | null>(null);

  const [draggingId, setDraggingId] = useState<CardId | null>(null);
  const [statusMessage, setStatusMessage] = useState('');

  const visibleItems = layout.filter((c) => c.visible);
  const hiddenItems = layout.filter((c) => !c.visible);

  const announce = useCallback((message: string) => {
    setStatusMessage('');
    if (announceTimerRef.current !== null) {
      window.clearTimeout(announceTimerRef.current);
    }
    announceTimerRef.current = window.setTimeout(() => {
      setStatusMessage(message);
    }, 120);
  }, []);

  useEffect(() => {
    return () => {
      if (announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current);
      }
      document.documentElement.classList.remove('is-dragging-stack');
    };
  }, []);

  const captureRects = useCallback(() => {
    const rects = new Map<CardId, DOMRect>();
    for (const item of visibleItems) {
      const el = itemRefs.current.get(item.id);
      if (el) {
        el.getAnimations().forEach((anim) => anim.finish());
        rects.set(item.id, el.getBoundingClientRect());
      }
    }
    pendingRectsRef.current = rects;
  }, [visibleItems]);

  // FLIP animate after DOM order changes (respects prefers-reduced-motion)
  useLayoutEffect(() => {
    const prevRects = pendingRectsRef.current;
    if (!prevRects) return;
    pendingRectsRef.current = null;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!prefersReduced) {
      for (const item of visibleItems) {
        const el = itemRefs.current.get(item.id);
        const oldRect = prevRects.get(item.id);
        if (!el || !oldRect) continue;
        const newRect = el.getBoundingClientRect();
        const dx = oldRect.left - newRect.left;
        const dy = oldRect.top - newRect.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          el.animate(
            [
              { translate: `${dx}px ${dy}px` },
              { translate: '0px 0px' },
            ],
            {
              duration: 240,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            }
          );
        }
      }
    }

    // Restore focus cleanly after Move Up / Move Down button activation
    const focusInfo = focusReturnRef.current;
    if (focusInfo) {
      focusReturnRef.current = null;
      const el = itemRefs.current.get(focusInfo.cardId);
      if (el) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        const primaryBtn = el.querySelector<HTMLButtonElement>(
          `button[data-move-dir="${focusInfo.dir}"]`
        );
        const altBtn = el.querySelector<HTMLButtonElement>(
          `button[data-move-dir="${focusInfo.dir === -1 ? 1 : -1}"]`
        );
        const target = primaryBtn && !primaryBtn.disabled ? primaryBtn : altBtn;
        target?.focus({ preventScroll: true });
      }
    }
  }, [visibleItems]);

  const clearDropMarker = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    container.removeAttribute('data-drop');
    container.style.removeProperty('--drop-x');
    container.style.removeProperty('--drop-y');
    container.style.removeProperty('--drop-w');
    container.style.removeProperty('--drop-h');
  }, []);

  const updateDropSpot = useCallback(
    (clientY: number) => {
      const session = dragRef.current;
      const container = containerRef.current;
      if (!session || !container) return;

      const containerRect = container.getBoundingClientRect();
      const clampedY = Math.max(containerRect.top, Math.min(clientY, containerRect.bottom));
      // Convert pointer viewport Y to container offset coordinate space
      const pointerInContainer = clampedY - containerRect.top - container.clientTop + container.scrollTop;

      const siblings = visibleItems
        .map((c) => ({ id: c.id, el: itemRefs.current.get(c.id) }))
        .filter((s): s is { id: CardId; el: HTMLDivElement } => Boolean(s.el));

      let dropIndex = siblings.length;
      for (let i = 0; i < siblings.length; i++) {
        const el = siblings[i].el;
        const midpoint = el.offsetTop + el.offsetHeight / 2;
        if (pointerInContainer < midpoint) {
          dropIndex = i;
          break;
        }
      }

      session.dropIndex = dropIndex;

      // Skip no-op drop marker when hovering the item's own slot
      const isNoOp = dropIndex === session.sourceIndex || dropIndex === session.sourceIndex + 1;
      if (isNoOp) {
        clearDropMarker();
        return;
      }

      let markerY = containerRect.top;
      if (dropIndex === 0 && siblings[0]) {
        markerY = siblings[0].el.getBoundingClientRect().top - 6;
      } else if (dropIndex >= siblings.length && siblings[siblings.length - 1]) {
        markerY = siblings[siblings.length - 1].el.getBoundingClientRect().bottom + 6;
      } else {
        const prevRect = siblings[dropIndex - 1].el.getBoundingClientRect();
        const nextRect = siblings[dropIndex].el.getBoundingClientRect();
        markerY = (prevRect.bottom + nextRect.top) / 2;
      }

      container.setAttribute('data-drop', 'true');
      container.style.setProperty('--drop-x', `${containerRect.left + 8}px`);
      container.style.setProperty('--drop-y', `${markerY}px`);
      container.style.setProperty('--drop-w', `${containerRect.width - 16}px`);
      container.style.setProperty('--drop-h', '3px');
    },
    [visibleItems, clearDropMarker]
  );

  const endDrag = useCallback(
    (commit: boolean) => {
      const session = dragRef.current;
      if (!session) return;
      dragRef.current = null;

      const { itemEl, cardId, sourceIndex, dropIndex } = session;
      const releasedRect = itemEl.getBoundingClientRect();

      itemEl.style.removeProperty('translate');
      document.documentElement.classList.remove('is-dragging-stack');
      clearDropMarker();
      setDraggingId(null);

      if (!commit) {
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const homeRect = itemEl.getBoundingClientRect();
        if (!prefersReduced) {
          const dx = releasedRect.left - homeRect.left;
          const dy = releasedRect.top - homeRect.top;
          itemEl.animate(
            [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }],
            { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
          );
        }
        announce(`Cancelled moving ${CARD_LABELS[cardId]}.`);
        return;
      }

      const targetIndex = dropIndex > sourceIndex ? dropIndex - 1 : dropIndex;
      if (targetIndex !== sourceIndex) {
        // Capture current rects (using released position for the dragged card) for FLIP
        const rects = new Map<CardId, DOMRect>();
        for (const item of visibleItems) {
          const el = itemRefs.current.get(item.id);
          if (!el) continue;
          el.getAnimations().forEach((anim) => anim.finish());
          rects.set(item.id, item.id === cardId ? releasedRect : el.getBoundingClientRect());
        }
        pendingRectsRef.current = rects;
        onMoveCard(cardId, targetIndex);
        announce(`Moved ${CARD_LABELS[cardId]} to position ${targetIndex + 1} of ${visibleItems.length}.`);
      } else {
        const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const homeRect = itemEl.getBoundingClientRect();
        if (!prefersReduced) {
          const dy = releasedRect.top - homeRect.top;
          if (Math.abs(dy) > 1) {
            itemEl.animate(
              [{ translate: `0px ${dy}px` }, { translate: '0px 0px' }],
              { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
            );
          }
        }
      }
    },
    [announce, clearDropMarker, onMoveCard, visibleItems]
  );

  // Escape cancels an active drag; scroll adjusts lifted item translation
  useEffect(() => {
    if (!draggingId) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        endDrag(false);
      }
    };

    const onScroll = () => {
      const session = dragRef.current;
      if (!session) return;
      const deltaY = session.lastClientY - session.startClientY + (window.scrollY - session.startScrollY);
      session.itemEl.style.translate = `0px ${deltaY}px`;
      updateDropSpot(session.lastClientY);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [draggingId, endDrag, updateDropSpot]);

  function handlePointerDown(
    e: ReactPointerEvent<HTMLButtonElement>,
    cardId: CardId,
    index: number
  ) {
    if (e.button !== 0 || dragRef.current) return;
    const itemEl = itemRefs.current.get(cardId);
    if (!itemEl) return;

    const handleEl = e.currentTarget;
    handleEl.setPointerCapture(e.pointerId);

    dragRef.current = {
      pointerId: e.pointerId,
      cardId,
      sourceIndex: index,
      startClientY: e.clientY,
      startScrollY: window.scrollY,
      lastClientY: e.clientY,
      dropIndex: index,
      itemEl,
      handleEl,
    };

    document.documentElement.classList.add('is-dragging-stack');
    setDraggingId(cardId);
    updateDropSpot(e.clientY);
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLButtonElement>) {
    const session = dragRef.current;
    if (!session || e.pointerId !== session.pointerId) return;

    session.lastClientY = e.clientY;
    const deltaY = e.clientY - session.startClientY + (window.scrollY - session.startScrollY);
    session.itemEl.style.translate = `0px ${deltaY}px`;
    updateDropSpot(e.clientY);

    // Gentle viewport edge auto-scroll during drag
    const edge = 76;
    if (e.clientY < edge) {
      window.scrollBy(0, -Math.min(14, (edge - e.clientY) * 0.25));
    } else if (e.clientY > window.innerHeight - edge) {
      window.scrollBy(0, Math.min(14, (e.clientY - (window.innerHeight - edge)) * 0.25));
    }
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLButtonElement>) {
    const session = dragRef.current;
    if (!session || e.pointerId !== session.pointerId) return;
    endDrag(true);
  }

  function handlePointerCancel(e: ReactPointerEvent<HTMLButtonElement>) {
    const session = dragRef.current;
    if (!session || e.pointerId !== session.pointerId) return;
    endDrag(false);
  }

  function handleLostCapture(e: ReactPointerEvent<HTMLButtonElement>) {
    const session = dragRef.current;
    if (!session || e.pointerId !== session.pointerId) return;
    endDrag(false);
  }

  function handleStep(cardId: CardId, index: number, dir: -1 | 1) {
    const nextIndex = index + dir;
    if (nextIndex < 0 || nextIndex >= visibleItems.length) return;
    captureRects();
    focusReturnRef.current = { cardId, dir };
    onStepCard(cardId, dir);
    announce(
      `Moved ${CARD_LABELS[cardId]} ${dir === -1 ? 'up' : 'down'} to position ${nextIndex + 1} of ${visibleItems.length}.`
    );
  }

  return (
    <>
      <p role="status" className="visually-hidden">
        {statusMessage}
      </p>

      {editMode && (
        <div className="edit-banner" role="region" aria-label="Layout editor controls">
          <div className="edit-banner-copy">
            <strong>Edit {activeProfileLabel} Stack</strong>
            <span>Drag handles, resize Wide/1⁄2, or hide cards for this profile.</span>
          </div>
          <div className="edit-banner-actions">
            <button
              type="button"
              className="pill-btn pill-btn--sm"
              onClick={() => {
                captureRects();
                onResetLayout();
                announce('Reset layout to default order.');
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              className="pill-btn pill-btn--sm pill-btn--accent"
              onClick={onDoneEditing}
            >
              Done
            </button>
          </div>
        </div>
      )}

      <main
        ref={containerRef}
        className={`brief-grid ${editMode ? 'is-editing' : ''}`}
        aria-label="Daily briefing stacks"
      >
        {visibleItems.map((item, idx) => {
          const isDragging = draggingId === item.id;
          return (
            <div
              key={item.id}
              ref={(node) => {
                if (node) itemRefs.current.set(item.id, node);
                else itemRefs.current.delete(item.id);
              }}
              className={`stack-slot stack-slot--${item.span} ${editMode ? 'is-editable' : ''} ${isDragging ? 'is-dragging' : ''}`}
            >
              {editMode && (
                <div className="stack-edit-bar">
                  <button
                    type="button"
                    className="drag-handle"
                    aria-label={`Drag to reorder ${CARD_LABELS[item.id]}`}
                    onPointerDown={(e) => handlePointerDown(e, item.id, idx)}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerCancel}
                    onLostPointerCapture={handleLostCapture}
                  >
                    <GripVertical size={15} aria-hidden="true" />
                    <span className="stack-edit-name">{CARD_LABELS[item.id]}</span>
                  </button>

                  <div className="stack-edit-controls">
                    <button
                      type="button"
                      className="edit-chip-btn"
                      onClick={() => onToggleSpan(item.id)}
                      aria-pressed={item.span === 'half'}
                      title={item.span === 'half' ? 'Switch to full width' : 'Switch to half-width Bento tile'}
                    >
                      {item.span === 'half' ? (
                        <>
                          <Columns2 size={12} aria-hidden="true" />
                          <span>1/2</span>
                        </>
                      ) : (
                        <>
                          <RectangleHorizontal size={12} aria-hidden="true" />
                          <span>Wide</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className="edit-chip-btn"
                      onClick={() => onToggleCompact(item.id)}
                      aria-pressed={item.compact}
                      title={item.compact ? 'Switch to expanded view' : 'Switch to compact view'}
                    >
                      {item.compact ? (
                        <>
                          <Maximize2 size={12} aria-hidden="true" />
                          <span>Compact</span>
                        </>
                      ) : (
                        <>
                          <Minimize2 size={12} aria-hidden="true" />
                          <span>Full</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className="edit-icon-btn"
                      data-move-dir="-1"
                      disabled={idx === 0}
                      onClick={() => handleStep(item.id, idx, -1)}
                      aria-label={`Move ${CARD_LABELS[item.id]} up`}
                      title="Move up"
                    >
                      <ArrowUp size={14} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className="edit-icon-btn"
                      data-move-dir="1"
                      disabled={idx === visibleItems.length - 1}
                      onClick={() => handleStep(item.id, idx, 1)}
                      aria-label={`Move ${CARD_LABELS[item.id]} down`}
                      title="Move down"
                    >
                      <ArrowDown size={14} aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      className="edit-icon-btn"
                      disabled={visibleItems.length <= 1}
                      onClick={() => {
                        onToggleVisible(item.id);
                        announce(`Hidden ${CARD_LABELS[item.id]}.`);
                      }}
                      aria-label={`Hide ${CARD_LABELS[item.id]}`}
                      title="Hide stack"
                    >
                      <EyeOff size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              <div className="stack-card-content">{renderCard(item)}</div>
            </div>
          );
        })}
      </main>

      {editMode && hiddenItems.length > 0 && (
        <section className="hidden-tray glass-card" aria-label="Hidden stacks">
          <div className="hidden-tray-title">Hidden Stacks</div>
          <div className="hidden-tray-chips">
            {hiddenItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className="pill-btn pill-btn--sm"
                onClick={() => {
                  onToggleVisible(item.id);
                  announce(`Restored ${CARD_LABELS[item.id]}.`);
                }}
              >
                <Eye size={13} aria-hidden="true" />
                <span>Show {CARD_LABELS[item.id]}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
