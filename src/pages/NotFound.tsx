import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { usePageMeta } from '../lib/seo';

export default function NotFound() {
  usePageMeta({ title: 'Page Not Found', noindex: true });
  return (
    <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
      <div className="empty-state surface">
        <Compass size={44} strokeWidth={1.1} aria-hidden="true" />
        <p className="eyebrow">404 — Lost in the void</p>
        <h1 className="display">This orbit does not exist.</h1>
        <p className="muted" style={{ maxWidth: '46ch' }}>
          The page you are looking for has drifted beyond the aura. The collection, however, is
          exactly where you left it.
        </p>
        <div className="row mt-2">
          <Link to="/" className="btn btn-ghost">
            Return home
          </Link>
          <Link to="/shop" className="btn btn-primary">
            Shop the collection
          </Link>
        </div>
      </div>
    </div>
  );
}
