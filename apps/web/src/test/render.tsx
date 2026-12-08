import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { createQueryClient } from '../api/queryClient';

/** Renders with a fresh query client (no shared cache between tests) and instant retries. */
export function renderWithQueryClient(ui: ReactElement) {
  const queryClient = createQueryClient({ retryDelay: 0 });
  const user = userEvent.setup();
  return {
    user,
    queryClient,
    ...render(<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>),
  };
}
