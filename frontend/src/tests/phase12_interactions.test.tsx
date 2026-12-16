import { fireEvent, render, screen, act } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import { ExpandableSearch } from '../components/ui/ExpandableSearch';
import { Toggle } from '../components/ui/Toggle';
import { HoldToConfirmButton } from '../components/ui/HoldToConfirmButton';
import { BottomNav } from '../components/layout/BottomNav';
import { Opportunities } from '../pages/Opportunities';
import { api } from '../lib/api';

vi.mock('../lib/api', async () => {
  const actual = await vi.importActual<typeof import('../lib/api')>('../lib/api');
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } };
});

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1', role: 'student', full_name: 'Test User' } }),
}));

describe('ExpandableSearch', () => {
  it('expands on click, focuses input, and collapses on Escape when empty', async () => {
    const onChange = vi.fn();
    render(<ExpandableSearch label="Search" value="" onChange={onChange} />);
    const openBtn = screen.getByRole('button', { name: /open search/i });
    fireEvent.click(openBtn);
    const input = await screen.findByLabelText('Search');
    expect(input).toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.getByRole('button', { name: /open search/i })).toBeInTheDocument();
  });

  it('shows clear button and clears value', () => {
    const onChange = vi.fn();
    render(<ExpandableSearch label="Search" value="python" onChange={onChange} defaultOpen />);
    const clear = screen.getByRole('button', { name: /clear search/i });
    fireEvent.click(clear);
    expect(onChange).toHaveBeenCalledWith('');
  });
});

describe('Toggle', () => {
  it('toggles state and exposes switch semantics', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Toggle checked={false} onChange={onChange} label="Active" />);
    const sw = screen.getByRole('switch', { name: 'Active' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(sw);
    expect(onChange).toHaveBeenCalledWith(true);
    rerender(<Toggle checked={true} onChange={onChange} label="Active" />);
    expect(screen.getByRole('switch', { name: 'Active' })).toHaveAttribute('aria-checked', 'true');
  });

  it('supports keyboard activation', () => {
    const onChange = vi.fn();
    render(<Toggle checked={false} onChange={onChange} label="Published" />);
    const sw = screen.getByRole('switch', { name: 'Published' });
    fireEvent.keyDown(sw, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('HoldToConfirmButton', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('fires once after holding completes', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(<HoldToConfirmButton label="Hold to delete" onConfirm={onConfirm} durationMs={300} />);
    const btn = screen.getByRole('button', { name: 'Hold to delete' });
    fireEvent.pointerDown(btn, { pointerId: 1, button: 0 });
    await act(async () => { vi.advanceTimersByTime(350); });
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('cancels when released before completion', async () => {
    const onConfirm = vi.fn();
    render(<HoldToConfirmButton label="Hold to delete" onConfirm={onConfirm} durationMs={500} />);
    const btn = screen.getByRole('button', { name: 'Hold to delete' });
    fireEvent.pointerDown(btn, { pointerId: 1, button: 0 });
    await act(async () => { vi.advanceTimersByTime(100); });
    fireEvent.pointerUp(btn, { pointerId: 1 });
    await act(async () => { vi.advanceTimersByTime(500); });
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe('BottomNav more menu', () => {
  it('opens and closes with Escape returning focus', () => {
    render(<MemoryRouter initialEntries={['/dashboard']}><BottomNav /></MemoryRouter>);
    const more = screen.getByRole('button', { name: /more navigation/i });
    fireEvent.click(more);
    expect(screen.getByRole('button', { name: /more navigation/i })).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByRole('button', { name: /more navigation/i })).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(more);
  });
});

describe('Opportunities expanding card', () => {
  it('toggles inline preview without removing details link', async () => {
    (api.get as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [{
        id: 'o1', title: 'Intern Dev', company: 'Acme', description: 'Build things', opportunity_type: 'internship',
        experience_level: 'entry', location: 'Remote', skills_required: ['React'], preferred_skills: ['TS'],
        application_url: null, application_deadline: null, is_published: true, is_active: true,
        created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
      }],
      total: 1,
    });
    render(<MemoryRouter><Opportunities /></MemoryRouter>);
    expect(await screen.findByText('Intern Dev')).toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: /quick preview/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: /hide preview/i })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Build things')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view details/i })).toHaveAttribute('href', '/opportunities/o1');
  });
});
