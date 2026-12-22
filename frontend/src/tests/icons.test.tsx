import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  IconAssessments,
  IconBriefcase,
  IconGitHub,
  IconRoadmap,
  IconTarget,
} from '../components/ui/icons';

const markup = (Icon: typeof IconTarget, size?: number) => {
  const { container, unmount } = render(<Icon size={size} />);
  const svg = container.querySelector('svg');
  const html = svg?.outerHTML ?? '';
  unmount();
  return html;
};

describe('shared navigation icons', () => {
  it('are decorative and drawn on the 24x24 grid', () => {
    for (const Icon of [IconAssessments, IconTarget, IconBriefcase, IconRoadmap, IconGitHub]) {
      const html = markup(Icon);
      expect(html).toContain('aria-hidden="true"');
      expect(html).toContain('viewBox="0 0 24 24"');
      expect(html).toContain('stroke="currentColor"');
    }
  });

  it('renders at the requested size', () => {
    expect(markup(IconTarget, 20)).toContain('width="20"');
    expect(markup(IconTarget)).toContain('width="18"');
  });

  it('gives Career and Opportunities different glyphs', () => {
    expect(markup(IconTarget)).not.toBe(markup(IconBriefcase));
    // Opportunities must not silently reuse the Career icon (they used to be identical).
    expect(markup(IconBriefcase)).toContain('M3 7h18v12');
    expect(markup(IconTarget)).toContain('<circle');
  });

  it('draws a real briefcase, not the previously corrupted path', () => {
    const html = markup(IconBriefcase);
    expect(html).toContain('M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2');
    expect(html).not.toContain('l0.25 16.07');
  });

  it('draws the canonical GitHub mark, not the truncated one', () => {
    const html = markup(IconGitHub);
    expect(html).toContain('M9 19c-4 1-4-2-6-2');
    expect(html).toContain('15 2.2a12.8 12.8 0 0 0-6 0');
    expect(html).not.toContain('M9 19c-5 1.5-5-2.5-7-3');
  });

  it('keeps Assessments on a clipboard-check and Roadmap on a map', () => {
    expect(markup(IconAssessments)).toContain('M9 11l2 2 4-4');
    expect(markup(IconAssessments)).toContain('M7 3h7l5 5v11');
    expect(markup(IconRoadmap)).toContain('M4 5h6v6H4z');
    expect(markup(IconRoadmap)).not.toContain('polygon');
  });
});
