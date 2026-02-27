import { useState, useCallback } from 'preact/hooks';

interface UseDragSortOptions<T> {
  /** Extract unique ID from an item */
  getId: (item: T) => string;
  /** Called with the reordered array after a successful drop */
  onReorder: (items: T[]) => void;
}

interface DragSortState {
  /** ID of the item currently being dragged */
  draggedId: string | null;
  /** ID of the item currently being hovered over */
  overId: string | null;
  /** Whether the drop target is above or below center */
  dropPosition: 'before' | 'after' | null;
}

interface DragHandlers {
  draggable: true;
  onDragStart: (e: DragEvent) => void;
  onDragOver: (e: DragEvent) => void;
  onDragLeave: (e: DragEvent) => void;
  onDrop: (e: DragEvent) => void;
  onDragEnd: (e: DragEvent) => void;
}

interface UseDragSortReturn<T> {
  /** Current drag state for rendering feedback */
  dragState: DragSortState;
  /** Get drag handler props for a specific item */
  getDragProps: (item: T) => DragHandlers;
  /** Check if an item is being dragged */
  isDragging: (item: T) => boolean;
  /** Check if an item is the current drop target */
  isOver: (item: T) => boolean;
  /** Get the drop position for a specific item ('before' | 'after' | null) */
  getDropPosition: (item: T) => 'before' | 'after' | null;
  /** Perform the reorder given the full items array */
  performReorder: (items: T[]) => void;
}

export function useDragSort<T>(options: UseDragSortOptions<T>): UseDragSortReturn<T> {
  const { getId, onReorder } = options;

  const [dragState, setDragState] = useState<DragSortState>({
    draggedId: null,
    overId: null,
    dropPosition: null,
  });

  const performReorder = useCallback((items: T[]) => {
    const { draggedId, overId, dropPosition } = dragState;
    if (!draggedId || !overId || draggedId === overId || !dropPosition) return;

    const draggedIndex = items.findIndex(item => getId(item) === draggedId);
    const targetIndex = items.findIndex(item => getId(item) === overId);
    if (draggedIndex === -1 || targetIndex === -1) return;

    const newItems = [...items];
    const [draggedItem] = newItems.splice(draggedIndex, 1);
    if (!draggedItem) return;

    // Recalculate target position after removal
    const insertIndex = items.findIndex(item => getId(item) === overId);
    const adjustedIndex = draggedIndex < insertIndex ? insertIndex - 1 : insertIndex;
    const finalIndex = dropPosition === 'after' ? adjustedIndex + 1 : adjustedIndex;

    newItems.splice(finalIndex, 0, draggedItem);
    onReorder(newItems);
  }, [dragState, getId, onReorder]);

  const getDragProps = useCallback((item: T): DragHandlers => {
    const id = getId(item);

    return {
      draggable: true,

      onDragStart: (e: DragEvent) => {
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', id);
        }
        setDragState(prev => ({ ...prev, draggedId: id }));
      },

      onDragOver: (e: DragEvent) => {
        e.preventDefault();
        if (e.dataTransfer) {
          e.dataTransfer.dropEffect = 'move';
        }

        // Calculate drop position based on mouse Y relative to element center
        const target = e.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        const position: 'before' | 'after' = e.clientY < midY ? 'before' : 'after';

        setDragState(prev => {
          if (prev.overId === id && prev.dropPosition === position) return prev;
          return { ...prev, overId: id, dropPosition: position };
        });
      },

      onDragLeave: (e: DragEvent) => {
        // Only clear if leaving the element entirely (not entering a child)
        const relatedTarget = e.relatedTarget as Node | null;
        const currentTarget = e.currentTarget as HTMLElement;
        if (relatedTarget && currentTarget.contains(relatedTarget)) return;

        setDragState(prev => {
          if (prev.overId !== id) return prev;
          return { ...prev, overId: null, dropPosition: null };
        });
      },

      onDrop: (e: DragEvent) => {
        e.preventDefault();
        // The actual reorder is triggered by the consumer calling performReorder
        // after this event, since they hold the items array
      },

      onDragEnd: () => {
        setDragState({ draggedId: null, overId: null, dropPosition: null });
      },
    };
  }, [getId]);

  const isDragging = useCallback((item: T) => {
    return dragState.draggedId === getId(item);
  }, [dragState.draggedId, getId]);

  const isOver = useCallback((item: T) => {
    return dragState.overId === getId(item) && dragState.draggedId !== getId(item);
  }, [dragState.overId, dragState.draggedId, getId]);

  const getDropPosition = useCallback((item: T): 'before' | 'after' | null => {
    const id = getId(item);
    if (dragState.overId === id && dragState.draggedId !== id) {
      return dragState.dropPosition;
    }
    return null;
  }, [dragState.overId, dragState.draggedId, dragState.dropPosition, getId]);

  return {
    dragState,
    getDragProps,
    isDragging,
    isOver,
    getDropPosition,
    performReorder,
  };
}
