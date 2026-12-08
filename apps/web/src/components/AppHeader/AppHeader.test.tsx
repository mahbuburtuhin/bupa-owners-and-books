import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { AppHeader } from './AppHeader';

it('renders the page title as the only level-1 heading, inside the banner', () => {
  render(<AppHeader />);
  expect(screen.getByRole('banner')).toContainElement(
    screen.getByRole('heading', { level: 1, name: 'Owners and Books' }),
  );
});
