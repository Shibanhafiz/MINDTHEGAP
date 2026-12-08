import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Landing } from '../pages/Landing';

describe('Landing page', () => {
  it('renders the heading', () => {
    render(
      <MemoryRouter>
        <Landing />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Understand your skills/i)).toBeDefined();
  });

  it('renders the Get started link', () => {
    render(
      <MemoryRouter>
        <Landing />
      </MemoryRouter>,
    );
    expect(screen.getAllByText(/Get started/i).length).toBeGreaterThan(0);
  });
});
