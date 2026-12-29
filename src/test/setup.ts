import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// Isolate unit tests from developer .env.local (which may set VITE_USE_MOCKS=false).
beforeEach(() => {
  vi.stubEnv('VITE_USE_MOCKS', 'true');
  if (typeof window !== 'undefined') {
    window.history.replaceState(null, '', '/');
  }
});

afterEach(() => {
  cleanup();
});
