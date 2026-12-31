import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { Sidebar } from '../components/layout/Sidebar';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1', full_name: 'Tester', email: 't@example.com', role: 'student' }, logout: vi.fn() }),
}));

describe('Sidebar', () => {
  it('shows exactly one Resume navigation item with the correct route', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Sidebar />
      </MemoryRouter>,
    );

    const resumeLinks = screen.getAllByRole('link', { name: /^Resume$/i });
    expect(resumeLinks).toHaveLength(1);
    expect(resumeLinks[0].getAttribute('href')).toBe('/resume');
    expect(screen.queryByRole('link', { name: /Resume Analysis/i })).toBeNull();
  });
});
