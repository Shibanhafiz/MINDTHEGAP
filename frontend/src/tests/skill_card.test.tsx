import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SkillCard } from '../components/skills/SkillCard';
import type { UserSkill } from '../types/skills';

function skill(evidenceUrl: string | null): UserSkill {
  return {
    id: 'u1',
    skill_id: 's1',
    skill_name: 'Python',
    category_name: 'Programming Languages',
    proficiency_level: 'beginner',
    acquisition_source: 'self_learning',
    years_of_experience: 2,
    evidence_url: evidenceUrl,
    notes: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  } as UserSkill;
}

function renderCard(evidenceUrl: string | null) {
  return render(
    <MemoryRouter>
      <SkillCard skill={skill(evidenceUrl)} onEdit={vi.fn()} onDelete={vi.fn()} />
    </MemoryRouter>,
  );
}

describe('SkillCard evidence URL safety', () => {
  it('renders an https link for a valid URL', () => {
    renderCard('https://example.com/evidence');
    const link = screen.getByRole('link', { name: /view evidence/i });
    expect(link.getAttribute('href')).toBe('https://example.com/evidence');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('does not render a javascript: URL as a link', () => {
    renderCard('javascript:alert(1)');
    expect(screen.queryByRole('link', { name: /view evidence/i })).toBeNull();
    expect(screen.queryByText(/view evidence/i)).toBeNull();
  });

  it('does not render a data: or other scheme URL as a link', () => {
    renderCard('data:text/html,<script>alert(1)</script>');
    expect(screen.queryByRole('link', { name: /view evidence/i })).toBeNull();
  });
});
