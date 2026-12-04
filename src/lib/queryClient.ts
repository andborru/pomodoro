/** Delt QueryClient for TanStack Query (serverbasert statistikk). */

import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './api';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (_failureCount, error) => !(error instanceof ApiError) || error.isRetryable,
    },
  },
});
