import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BookCategory, categoryHeading } from './BookCategory';

describe('categoryHeading', () => {
  it.each([
    ['Adults', false, 'Books owned by Adults'],
    ['Children', false, 'Books owned by Children'],
    ['Adults', true, 'Hardcover Books owned by Adults'],
    ['Children', true, 'Hardcover Books owned by Children'],
  ])('labels %s (hardcover only: %s) as "%s"', (label, hardcoverOnly, expected) => {
    expect(categoryHeading(label, hardcoverOnly)).toBe(expected);
  });
});

describe('BookCategory', () => {
  const category = { key: 'adults', label: 'Adults', books: ['Emma', 'Persuasion'] } as const;

  it('renders a region named by its heading, with the titles in order', () => {
    render(
      <BookCategory category={{ ...category, books: [...category.books] }} hardcoverOnly={false} />,
    );

    const region = screen.getByRole('region', { name: 'Books owned by Adults' });
    expect(within(region).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Books owned by Adults',
    );
    expect(
      within(region)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Emma', 'Persuasion']);
  });

  it('uses the hardcover heading when filtered', () => {
    render(<BookCategory category={{ ...category, books: [] }} hardcoverOnly />);
    expect(
      screen.getByRole('region', { name: 'Hardcover Books owned by Adults' }),
    ).toBeInTheDocument();
  });

  it('gives each category a unique heading id', () => {
    render(
      <>
        <BookCategory category={{ ...category, books: [] }} hardcoverOnly={false} />
        <BookCategory
          category={{ key: 'children', label: 'Children', books: [] }}
          hardcoverOnly={false}
        />
      </>,
    );
    const ids = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.id);
    expect(new Set(ids).size).toBe(2);
  });

  it('says so when there are no books, instead of showing an empty list', () => {
    render(<BookCategory category={{ ...category, books: [] }} hardcoverOnly />);
    const region = screen.getByRole('region', { name: 'Hardcover Books owned by Adults' });
    expect(within(region).getByText('No books found.')).toBeVisible();
    expect(within(region).queryByRole('list')).not.toBeInTheDocument();
  });
});
