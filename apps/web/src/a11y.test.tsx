import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { axeViolations } from './test/axe';
import { hardcoverBooks, upstreamUnavailable } from './test/fixtures';
import { renderWithQueryClient } from './test/render';
import { BOOKS_URL, server } from './test/server';

const fail502 = () =>
  HttpResponse.json(upstreamUnavailable, {
    status: 502,
    headers: { 'content-type': 'application/problem+json' },
  });

describe('accessibility (axe)', () => {
  it('has no violations before anything is requested', async () => {
    renderWithQueryClient(<App />);
    expect(await axeViolations()).toEqual([]);
  });

  it('has no violations while loading', async () => {
    server.use(
      http.get(BOOKS_URL, async () => {
        await delay('infinite');
        return HttpResponse.json({});
      }),
    );
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    await screen.findByText('Loading books…');
    expect(await axeViolations()).toEqual([]);
  });

  it.each([
    ['all books', 'Get Books', 'Books owned by Adults'],
    ['hardcover books', 'Hardcover only', 'Hardcover Books owned by Adults'],
  ])('has no violations when showing %s', async (_case, button, heading) => {
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: button }));
    await screen.findByRole('heading', { name: heading });
    expect(await axeViolations()).toEqual([]);
  });

  it('has no violations with an empty category', async () => {
    server.use(
      http.get(BOOKS_URL, () =>
        HttpResponse.json({
          ...hardcoverBooks,
          categories: hardcoverBooks.categories.map((category) => ({ ...category, books: [] })),
        }),
      ),
    );
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Hardcover only' }));
    await screen.findAllByText('No books found.');
    expect(await axeViolations()).toEqual([]);
  });

  it('has no violations when loading fails', async () => {
    server.use(http.get(BOOKS_URL, fail502));
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    await screen.findByRole('alert');
    expect(await axeViolations()).toEqual([]);
  });

  it('has no violations when a refresh fails while books are shown', async () => {
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    await screen.findByRole('heading', { name: 'Books owned by Adults' });
    server.use(http.get(BOOKS_URL, fail502));
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    await screen.findByRole('alert');
    expect(await axeViolations()).toEqual([]);
  });
});

describe('page structure', () => {
  it('has one banner, one main landmark and one level-1 heading, with no skipped levels', async () => {
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    await screen.findByRole('heading', { name: 'Books owned by Adults' });

    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getAllByRole('main')).toHaveLength(1);
    const levels = screen
      .getAllByRole('heading')
      .map((heading) => Number(heading.tagName.slice(1)));
    expect(levels).toEqual([1, 2, 2]);
  });

  it('announces content politely and a failed load assertively', async () => {
    const { user, unmount } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    await screen.findByRole('heading', { name: 'Books owned by Adults' });
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    unmount();

    server.use(http.get(BOOKS_URL, fail502));
    const second = renderWithQueryClient(<App />);
    await second.user.click(screen.getByRole('button', { name: 'Get Books' }));
    expect(await screen.findAllByRole('alert')).toHaveLength(1);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('keyboard', () => {
  it('reaches the actions in order and activates them with Enter and Space', async () => {
    const { user } = renderWithQueryClient(<App />);

    await user.tab();
    expect(screen.getByRole('button', { name: 'Get Books' })).toHaveFocus();
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { name: 'Books owned by Adults' });

    await user.tab();
    expect(screen.getByRole('button', { name: 'Hardcover only' })).toHaveFocus();
    await user.keyboard(' ');
    await screen.findByRole('heading', { name: 'Hardcover Books owned by Adults' });
  });

  it('keeps focus on the pressed button when the results change', async () => {
    const { user } = renderWithQueryClient(<App />);
    const hardcoverOnly = screen.getByRole('button', { name: 'Hardcover only' });
    hardcoverOnly.focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('heading', { name: 'Hardcover Books owned by Adults' });
    expect(hardcoverOnly).toHaveFocus();
  });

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
