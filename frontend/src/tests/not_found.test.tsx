import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { NotFound } from '../pages/NotFound';

describe('404 page', () => {
  it('renders an accessible heading and a working home link', () => {
    render(
      <MemoryRouter>
        <NotFound />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: /page not found/i, level: 1 })).toBeDefined();
    const home = screen.getByRole('link', { name: /go back home/i });
    expect(home.getAttribute('href')).toBe('/');
  });
});
