export interface ToastItem {
  id: number;
  message: string;
  kind: 'ok' | 'info';
}

let nextId = 1;
const listeners = new Set<(items: ToastItem[]) => void>();
let items: ToastItem[] = [];

function emit() {
  listeners.forEach((fn) => fn([...items]));
}

/** Queue a transient toast. Safe to call from any event handler. */
export function pushToast(message: string, kind: 'ok' | 'info' = 'ok'): void {
  const item: ToastItem = { id: nextId++, message, kind };
  items = [...items, item];
  emit();
  window.setTimeout(() => {
    items = items.filter((i) => i.id !== item.id);
    emit();
  }, 3600);
}

export function subscribeToasts(fn: (items: ToastItem[]) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function currentToasts(): ToastItem[] {
  return items;
}
