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
    expect(markup(IconTarget)).toContain('width="16"');
  });

  it('gives Career and Opportunities different glyphs', () => {
    expect(markup(IconTarget)).not.toBe(markup(IconBriefcase));
    // Opportunities must not silently reuse the Career icon (they used to be identical).
    expect(markup(IconBriefcase)).toContain('<rect');
    expect(markup(IconTarget)).toContain('<circle');
  });

  it('draws a real briefcase, not the previously corrupted path', () => {
    const html = markup(IconBriefcase);
    expect(html).toContain('M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16');
    expect(html).not.toContain('l0.25 16.07');
  });

  it('draws the canonical GitHub mark, not the truncated one', () => {
    const html = markup(IconGitHub);
    expect(html).toContain('M15 22v-4a4.8 4.8 0 0 0-1-3.5');
    expect(html).toContain('M9 18c-4.51 2-5-2-7-2');
    expect(html).not.toContain('M9 19c-5 1.5-5-2.5-7-3');
  });

  it('keeps Assessments on a clipboard-check and Roadmap on a map', () => {
    expect(markup(IconAssessments)).toContain('M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2');
    expect(markup(IconRoadmap)).toContain('M14.106 5.553a2 2 0 0 0 1.788 0');
    expect(markup(IconRoadmap)).not.toContain('polygon');
  });
});
