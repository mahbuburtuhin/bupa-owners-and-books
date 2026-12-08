import { screen, waitFor, within } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { allBooks, hardcoverBooks, upstreamUnavailable } from './test/fixtures';
import { renderWithQueryClient } from './test/render';
import { BOOKS_URL, requests, server } from './test/server';

const problemJson = (body: object, status: number) =>
  HttpResponse.json(body, { status, headers: { 'content-type': 'application/problem+json' } });

/** Titles per category, in display order. */
function shownTitles() {
  return screen.getAllByRole('region').map((region) =>
    within(region)
      .queryAllByRole('listitem')
      .map((item) => item.textContent),
  );
}

function headings() {
  return screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
}

describe('App', () => {
  it('has a banner with the page title, a main region and both actions', () => {
    renderWithQueryClient(<App />);
    expect(screen.getByRole('banner')).toHaveTextContent('Owners and Books');
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Get Books' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hardcover only' })).toBeInTheDocument();
  });

  it('asks the user to choose a view and makes no request until they do', async () => {
    renderWithQueryClient(<App />);
    expect(screen.getByRole('status')).toHaveTextContent('Select Get Books to see the list.');
    await delay(20);
    expect(requests).toHaveLength(0);
  });

  it('shows every book, grouped and sorted, when Get Books is clicked', async () => {
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));

    expect(await screen.findByRole('heading', { name: 'Books owned by Adults' })).toBeVisible();
    expect(headings()).toEqual(['Books owned by Adults', 'Books owned by Children']);
    expect(shownTitles()).toEqual(allBooks.categories.map((category) => category.books));
    expect(requests.map((url) => url.search)).toEqual(['']);
  });

  it('shows a loading message while the books are on their way', async () => {
    server.use(
      http.get(BOOKS_URL, async () => {
        await delay(50);
        return HttpResponse.json(allBooks);
      }),
    );
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));

    expect(screen.getByRole('status')).toHaveTextContent('Loading books…');
    expect(await screen.findByRole('heading', { name: 'Books owned by Adults' })).toBeVisible();
  });

  it('shows only hardcover books, with hardcover headings, when Hardcover only is clicked', async () => {
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Hardcover only' }));

    expect(
      await screen.findByRole('heading', { name: 'Hardcover Books owned by Adults' }),
    ).toBeVisible();
    expect(headings()).toEqual([
      'Hardcover Books owned by Adults',
      'Hardcover Books owned by Children',
    ]);
    expect(shownTitles()).toEqual(hardcoverBooks.categories.map((category) => category.books));
    expect(requests.map((url) => url.searchParams.get('type'))).toEqual(['Hardcover']);
  });

  it('goes back to every book when Get Books is clicked after Hardcover only', async () => {
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    await screen.findByRole('heading', { name: 'Books owned by Adults' });
    await user.click(screen.getByRole('button', { name: 'Hardcover only' }));
    await screen.findByRole('heading', { name: 'Hardcover Books owned by Adults' });

    await user.click(screen.getByRole('button', { name: 'Get Books' }));

    expect(await screen.findByRole('heading', { name: 'Books owned by Adults' })).toBeVisible();
    expect(shownTitles()).toEqual(allBooks.categories.map((category) => category.books));
    // The all-books response was still fresh, so it came from the cache.
    expect(requests).toHaveLength(2);
  });

  it('fetches again when the view already shown is chosen again', async () => {
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Get Books' }));
    await screen.findByRole('heading', { name: 'Books owned by Adults' });

    await user.click(screen.getByRole('button', { name: 'Get Books' }));

    await waitFor(() => expect(requests).toHaveLength(2));
  });

  it('announces what is shown to screen readers', async () => {
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Hardcover only' }));
    await screen.findByRole('heading', { name: 'Hardcover Books owned by Adults' });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Hardcover books: 4 owned by adults, 2 owned by children.',
    );
  });

  it('says so when a category has no books', async () => {
    server.use(
      http.get(BOOKS_URL, () =>
        HttpResponse.json({
          ...hardcoverBooks,
          categories: [
            hardcoverBooks.categories[0],
            { key: 'children', label: 'Children', books: [] },
          ],
        }),
      ),
    );
    const { user } = renderWithQueryClient(<App />);
    await user.click(screen.getByRole('button', { name: 'Hardcover only' }));

    const children = await screen.findByRole('region', {
      name: 'Hardcover Books owned by Children',
    });
    expect(within(children).getByText('No books found.')).toBeVisible();
    expect(within(children).queryByRole('list')).not.toBeInTheDocument();
  });

  describe('when something goes wrong', () => {
    it('explains a server error with its reference, after retrying once, and recovers', async () => {
      server.use(http.get(BOOKS_URL, () => problemJson(upstreamUnavailable, 502)));
      const { user } = renderWithQueryClient(<App />);
      await user.click(screen.getByRole('button', { name: 'Get Books' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('We couldn’t load the books');
      expect(alert).toHaveTextContent('Book data is temporarily unavailable. Please try again.');
      expect(alert).toHaveTextContent('Reference: req-502-abc');
      expect(requests).toHaveLength(2);

      server.resetHandlers();
      await user.click(within(alert).getByRole('button', { name: 'Try again' }));

      expect(await screen.findByRole('heading', { name: 'Books owned by Adults' })).toBeVisible();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('does not retry a client error such as rate limiting', async () => {
      server.use(
        http.get(BOOKS_URL, () =>
          problemJson({ type: 'about:blank', title: 'Too Many Requests', status: 429 }, 429),
        ),
      );
      const { user } = renderWithQueryClient(<App />);
      await user.click(screen.getByRole('button', { name: 'Get Books' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Too Many Requests. Please try again.',
      );
      expect(requests).toHaveLength(1);
    });

    it('explains a network failure, after retrying once', async () => {
      server.use(http.get(BOOKS_URL, () => HttpResponse.error()));
      const { user } = renderWithQueryClient(<App />);
      await user.click(screen.getByRole('button', { name: 'Get Books' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'We couldn’t reach the server. Check your connection and try again.',
      );
      expect(requests).toHaveLength(2);
    });

    it('refuses a response that breaks the contract, without retrying', async () => {
      server.use(
        http.get(BOOKS_URL, () =>
          HttpResponse.json({ adults: ['Hamlet'] }, { headers: { 'x-request-id': 'req-bad-1' } }),
        ),
      );
      const { user } = renderWithQueryClient(<App />);
      await user.click(screen.getByRole('button', { name: 'Get Books' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('The server sent an unexpected response.');
      expect(alert).toHaveTextContent('Reference: req-bad-1');
      expect(screen.queryByRole('region')).not.toBeInTheDocument();
      expect(requests).toHaveLength(1);
    });

    it('keeps showing the last list if refreshing it fails', async () => {
      const { user } = renderWithQueryClient(<App />);
      await user.click(screen.getByRole('button', { name: 'Get Books' }));
      await screen.findByRole('heading', { name: 'Books owned by Adults' });

      server.use(http.get(BOOKS_URL, () => problemJson(upstreamUnavailable, 502)));
      await user.click(screen.getByRole('button', { name: 'Get Books' }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('We couldn’t refresh the books');
      expect(alert).toHaveTextContent('Showing the last list we loaded.');
      expect(shownTitles()).toEqual(allBooks.categories.map((category) => category.books));

      server.resetHandlers();
      await user.click(within(alert).getByRole('button', { name: 'Try again' }));
      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    });
  });
});
