import { useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Reveal } from './Reveal';

export function Newsletter() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = email.trim();
    if (!v) return setError('Please enter your email address.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return setError('That email doesn’t look right — mind checking it?');
    setError('');
    setDone(true);
  };

  return (
    <section className="newsletter" aria-labelledby="newsletter-title">
      <div className="newsletter__inner">
        <Reveal>
          <p className="eyebrow eyebrow--light">The Inner Circle</p>
          <h2 id="newsletter-title">
            First access.
            <br />
            <span className="serif">Zero noise.</span>
          </h2>
          <p className="newsletter__copy">
            Drops, restocks and early access to new pieces — once a month, never more.
          </p>
        </Reveal>

        {done ? (
          <div className="newsletter__done" role="status">
            <CheckCircle2 size={26} />
            <div>
              <strong>Thank you for your interest.</strong>
              <p>
                The Inner Circle list isn’t connected yet — this preview can’t subscribe{' '}
                {email.trim()} or email you. It opens with the live store.
              </p>
            </div>
          </div>
        ) : (
          <Reveal delay={0.1}>
            <form className="newsletter__form" onSubmit={submit} noValidate>
              <label htmlFor="newsletter-email" className="sr-only">
                Email address
              </label>
              <input
                id="newsletter-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your@email.com"
                autoComplete="email"
                aria-invalid={!!error}
                aria-describedby={error ? 'newsletter-error' : undefined}
              />
              <button type="submit" className="btn btn--bone">
                Join the Circle <ArrowRight size={16} />
              </button>
            </form>
            {error ? (
              <p id="newsletter-error" className="form-error form-error--light" role="alert">
                {error}
              </p>
            ) : (
              <p className="newsletter__fine">One email a month. Unsubscribe anytime. No spam, ever.</p>
            )}
          </Reveal>
        )}
      </div>
    </section>
  );
}
