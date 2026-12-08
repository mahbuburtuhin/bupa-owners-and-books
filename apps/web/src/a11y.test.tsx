import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { upstreamUnavailable } from './test/fixtures';
import { renderWithQueryClient } from './test/render';
import { BOOKS_URL, server } from './test/server';

const fail502 = () =>
  HttpResponse.json(upstreamUnavailable, {
    status: 502,
    headers: { 'content-type': 'application/problem+json' },
  });

describe('keyboard', () => {
  it('lets a keyboard user retry after an error, and moves focus to the results', async () => {
    server.use(http.get(BOOKS_URL, fail502));
    const { user } = renderWithQueryClient(<App />);
    screen.getByRole('button', { name: 'Get Books' }).focus();
    await user.keyboard('{Enter}');
    const alert = await screen.findByRole('alert');

    server.resetHandlers();
    await user.tab({ shift: true });
    expect(within(alert).getByRole('button', { name: 'Try again' })).toHaveFocus();
    await user.keyboard('{Enter}');

    await screen.findByRole('heading', { name: 'Books owned by Adults' });
    // The focused "Try again" button has gone; focus must not fall back to <body>.
    await waitFor(() => expect(screen.getByRole('group', { name: 'Books' })).toHaveFocus());
  });
  it('also moves focus to the results when retrying a failed refresh returns the same data', async () => {
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    await screen.findByRole('heading', { name: 'Books owned by Adults' });
    server.use(http.get(BOOKS_URL, fail502));
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    const alert = await screen.findByRole('alert');

    server.resetHandlers();
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByRole('group', { name: 'Books' })).toHaveFocus();
  });
});
