import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App layout', () => {
  it('has a banner with the page title, and a main region', () => {
    render(<App />);
    expect(screen.getByRole('banner')).toHaveTextContent('Owners and Books');
    expect(screen.getByRole('heading', { level: 1, name: 'Owners and Books' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('shows the adults category before the children category, then the actions', () => {
    render(<App />);
    expect(
      screen.getAllByRole('region').map((region) => region.getAttribute('aria-labelledby')),
    ).toHaveLength(2);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Books owned by Adults',
      'Books owned by Children',
    ]);
    expect(screen.getByRole('button', { name: 'Get Books' })).toBeInTheDocument();
  });

  it('keeps the static preview unchanged when the actions are used (wired up in Step 10)', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Hardcover only' }));
    fireEvent.click(screen.getByRole('button', { name: 'Get Books' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(10);
  });
});
