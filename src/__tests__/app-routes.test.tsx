import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';

// App-shell routing smoke tests. The world homepage (#/) needs WebGL,
// which jsdom does not provide — it renders the no-WebGL fallback
// (covered by Playwright in CI); here we assert routing, not the 3D scene.
describe('App routes', () => {
  it('renders the world homepage at the root hash', async () => {
    window.location.hash = '#/';
    const { container } = render(<App />);
    // jsdom has no WebGL → the world renders its composed fallback
    // (the tagline also appears in DestinationEditorial, so scope the
    // query to the fallback line rather than matching bare text).
    expect(
      await screen.findByText('Discover your aura. Define your presence.', {
        exact: true,
        selector: '.world-fallback__line',
      }),
    ).toBeInTheDocument();
    expect(container.querySelector('.world-fallback')).not.toBeNull();
  }, 15000);

  it('renders Story (not the world) for #/story#philosophy — M26 router regression', async () => {
    window.location.hash = '#/story#philosophy';
    const { container } = render(<App />);
    const h1 = await screen.findByRole('heading', { level: 1 });
    expect(h1.textContent).toContain('presence');
    expect(container.querySelector('.world-canvas')).toBeNull();
  }, 15000);

  it('renders the Shop at #/shop', async () => {
    window.location.hash = '#/shop';
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByText('16')).toBeInTheDocument();
  }, 15000);
});
