import { useEffect, useState } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { currentToasts, subscribeToasts, type ToastItem } from '../lib/toast';

export default function ToastStack() {
  const [current, setCurrent] = useState<ToastItem[]>(currentToasts);

  useEffect(() => subscribeToasts(setCurrent), []);

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {current.map((item) => (
        <div key={item.id} className="toast">
          {item.kind === 'ok' ? (
            <CheckCircle2 size={18} color="var(--ok)" aria-hidden="true" />
          ) : (
            <Info size={18} color="var(--aura-soft)" aria-hidden="true" />
          )}
          <span>{item.message}</span>
        </div>
      ))}
    </div>
  );
}
