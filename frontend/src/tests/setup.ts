import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach } from 'vitest';
import { resetAuthInitialization } from '../context/authStore';

beforeEach(() => {
  document.cookie = 'mtg_csrf_token=test-csrf; path=/';
  resetAuthInitialization();
});

afterEach(() => {
  cleanup();
  document.cookie = 'mtg_csrf_token=; max-age=0; path=/';
});
