import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import App from '../App';

// App-shell routing smoke tests. The portal home (#/) is excluded here:
// it needs WebGL, which jsdom does not provide (covered by Playwright in CI).
describe('App routes', () => {
  it('renders the classic editorial homepage at #/classic', async () => {
    window.location.hash = '#/classic';
    render(<App />);
    expect(await screen.findByText('Discover your aura. Define your presence.', { exact: true })).toBeInTheDocument();
  }, 15000);

  it('renders Story (not the portal) for #/story#philosophy — M26 router regression', async () => {
    window.location.hash = '#/story#philosophy';
    const { container } = render(<App />);
    const h1 = await screen.findByRole('heading', { level: 1 });
    expect(h1.textContent).toContain('presence');
    expect(container.querySelector('.portal-canvas')).toBeNull();
  }, 15000);

  it('renders the Shop at #/shop', async () => {
    window.location.hash = '#/shop';
    render(<App />);
    expect(await screen.findByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.getByText('16')).toBeInTheDocument();
  }, 15000);
});
