import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, LogOut, Mail, UserRound } from 'lucide-react';
import { loadSupabase } from '../lib/supabase';
import { env } from '../lib/env';
import { useAuth } from '../store/auth';
import { isValidEmail } from '../lib/validation';
import { pushToast } from '../lib/toast';
import Reveal from '../components/Reveal';
import { usePageMeta } from '../lib/seo';

export default function Account() {
  usePageMeta({ title: 'Account', noindex: true });
  const user = useAuth((s) => s.user);
  const signOut = useAuth((s) => s.signOut);
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');


  const sendMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = await loadSupabase();
    if (!supabase) return;
    if (!isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    setError('');
    setSending(true);
    const { error: authError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${window.location.origin}/account` },
    });
    setSending(false);
    if (authError) {
      setError(authError.message);
      return;
    }
    setSent(true);
    pushToast('Magic link sent. Check your inbox.', 'ok');
  };

  if (!env.supabaseConfigured) {
    return (
      <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
        <div className="empty-state surface" style={{ maxWidth: '640px', marginInline: 'auto' }}>
          <AlertTriangle size={40} color="var(--gold)" aria-hidden="true" />
          <p className="eyebrow">Accounts</p>
          <h1 className="display">Demo mode</h1>
          <p className="muted" style={{ maxWidth: '48ch' }}>
            Accounts require Supabase. Until it is configured, you can shop as a guest — your cart
            and demo orders are stored safely in this browser.
          </p>
          <div className="row mt-2">
            <Link to="/shop" className="btn btn-primary">
              Continue as guest
            </Link>
            <Link to="/orders" className="btn btn-ghost">
              View demo orders
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (user) {
    return (
      <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
        <Reveal>
          <p className="eyebrow">Account</p>
          <h1 className="display h-section mt-1 mb-4">Welcome back</h1>
          <div className="surface" style={{ padding: '1.8rem', maxWidth: '560px' }}>
            <p className="row" style={{ margin: '0 0 1.4rem' }}>
              <UserRound size={18} color="var(--aura-soft)" aria-hidden="true" />
              <span>{user.email}</span>
            </p>
            <div className="stack">
              <Link to="/orders" className="btn btn-ghost btn-block">
                View order history
              </Link>
              <Link to="/shop" className="btn btn-primary btn-block">
                Shop the collection
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-block"
                onClick={() => void signOut()}
              >
                <LogOut size={15} aria-hidden="true" /> Sign out
              </button>
            </div>
          </div>
        </Reveal>
      </div>
    );
  }

  return (
    <div className="wrap section" style={{ paddingTop: 'calc(var(--header-h) + 3rem)' }}>
      <Reveal>
        <p className="eyebrow">Account</p>
        <h1 className="display h-section mt-1 mb-4">Sign in</h1>
        <div className="surface" style={{ padding: '1.8rem', maxWidth: '560px' }}>
          {sent ? (
            <div className="stack">
              <p className="notice notice--ok" role="status">
                <Mail size={18} aria-hidden="true" />
                Magic link sent to <strong>{email}</strong>. Click it to sign in — it expires in
                one hour.
              </p>
              <button type="button" className="btn btn-ghost" onClick={() => setSent(false)}>
                Use a different email
              </button>
            </div>
          ) : (
            <form onSubmit={sendMagicLink} noValidate className="stack">
              <p className="muted" style={{ margin: 0 }}>
                Passwordless sign-in. We will email you a one-tap magic link.
              </p>
              <div className="field">
                <label htmlFor="account-email">Email address</label>
                <input
                  id="account-email"
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@aura.world"
                  aria-invalid={error ? 'true' : undefined}
                  aria-describedby={error ? 'account-error' : undefined}
                />
                {error && (
                  <p id="account-error" className="field-error" role="alert">
                    {error}
                  </p>
                )}
              </div>
              <button type="submit" className="btn btn-aura btn-block" disabled={sending}>
                {sending ? 'Sending…' : 'Email me a sign-in link'}
              </button>
              <p className="muted" style={{ fontSize: '0.82rem', margin: 0 }}>
                You can also shop as a guest —{' '}
                <Link to="/shop" style={{ color: 'var(--aura-soft)' }}>
                  browse the collection
                </Link>
                .
              </p>
            </form>
          )}
        </div>
      </Reveal>
    </div>
  );
}
