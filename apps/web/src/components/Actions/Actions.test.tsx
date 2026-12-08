import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Actions } from './Actions';

describe('Actions', () => {
  it('offers both actions as buttons, primary action first', () => {
    render(<Actions onGetBooks={vi.fn()} onHardcoverOnly={vi.fn()} />);
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Get Books',
      'Hardcover only',
    ]);
  });

  it('calls the matching handler when each action is used', () => {
    const onGetBooks = vi.fn();
    const onHardcoverOnly = vi.fn();
    render(<Actions onGetBooks={onGetBooks} onHardcoverOnly={onHardcoverOnly} />);

    fireEvent.click(screen.getByRole('button', { name: 'Hardcover only' }));
    expect(onHardcoverOnly).toHaveBeenCalledTimes(1);
    expect(onGetBooks).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Get Books' }));
    expect(onGetBooks).toHaveBeenCalledTimes(1);
  });

  it('never submits a form', () => {
    render(<Actions onGetBooks={vi.fn()} onHardcoverOnly={vi.fn()} />);
    for (const button of screen.getAllByRole('button')) {
      expect(button).toHaveAttribute('type', 'button');
    }
  });
});
