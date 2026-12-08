import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { allBooks, hardcoverBooks } from './fixtures';

export const BOOKS_URL = '*/api/v1/books';

/** Every request the mock server received, for asserting what the app actually sent. */
export const requests: URL[] = [];

/** By default the mock BFF behaves like the real one with healthy upstream data. */
export const server = setupServer(
  http.get(BOOKS_URL, ({ request }) => {
    const url = new URL(request.url);
    return HttpResponse.json(
      url.searchParams.get('type') === 'Hardcover' ? hardcoverBooks : allBooks,
      {
        headers: { 'x-request-id': 'req-ok-1' },
      },
    );
  }),
);

server.events.on('request:start', ({ request }) => {
  requests.push(new URL(request.url));
});
