import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Career } from '../pages/Career';
import { CareerAnalysisDetail } from '../pages/CareerAnalysisDetail';
import { API_BASE_URL } from '../lib/api';

const fetchMock = vi.fn();
function jsonResponse(body: unknown, status = 200, ok = true): Response {
  return { ok, status, text: async () => JSON.stringify(body) } as Response;
}

const summary = {
  id: 'gap-1', job_description_id: 'jd-1', title: 'Junior Dev', company: 'Acme', created_at: '2026-01-01T10:00:00Z',
  required_skill_count: 2, preferred_skill_count: 1, matched_skill_count: 1, partial_skill_count: 0, missing_skill_count: 2,
};
const detail = {
  ...summary, raw_text: 'Need Python and FastAPI. Nice to have Docker.',
  extracted_required_skills: [{skill_id:'s1',skill_name:'Python',category_name:'Programming Languages',requirement_type:'required',matched_text:'Python',evidence_snippet:'Need Python'}],
  extracted_preferred_skills: [{skill_id:'s3',skill_name:'Docker',category_name:'Development Tools',requirement_type:'preferred',matched_text:'Docker',evidence_snippet:'Nice to have Docker'}],
  unmatched_terms: ['Kubernetes'],
  skill_results: [
    {skill_id:'s1',skill_name:'Python',category_name:'Programming Languages',requirement_type:'required',status:'matched',explanation:'Assessment evidence found.',matched_text:'Python',evidence:[{kind:'assessment',label:'Assessment evidence',detail:'Latest submitted score 100% (3/3).'}],recommended_action:'Keep practicing.'},
    {skill_id:'s2',skill_name:'FastAPI',category_name:'Web Development',requirement_type:'required',status:'missing',explanation:'No evidence found.',matched_text:'FastAPI',evidence:[],recommended_action:'Learn this skill first.'},
  ],
  recommendations: [{priority:1,skill_name:'FastAPI',requirement_type:'required',reason:'Required and missing.',action:'Learn this skill first.'}],
  limitations: ['Deterministic matching only.'],
};

describe('Career gap analysis', () => {
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); document.cookie = 'mtg_csrf_token=test-csrf; path=/'; });
  afterEach(() => { vi.unstubAllGlobals(); });

  it('renders history and submits a job description', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse([summary]))
      .mockResolvedValueOnce(jsonResponse(detail, 201))
      .mockResolvedValueOnce(jsonResponse([summary]));
    render(<MemoryRouter><Career /></MemoryRouter>);
    expect(await screen.findByText('Junior Dev')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Job title (optional)'), { target: { value: 'Junior Dev' } });
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'Need Python and FastAPI. Nice to have Docker.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze gap' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(`${API_BASE_URL}/api/v1/gap-analysis/analyze`, expect.objectContaining({ method: 'POST' })));
  });

  it('shows validation error for short description', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse([]));
    render(<MemoryRouter><Career /></MemoryRouter>);
    await screen.findByText('No gap analyses yet');
    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'short' } });
    fireEvent.click(screen.getByRole('button', { name: 'Analyze gap' }));
    expect(await screen.findByText('Paste a job description (at least 20 characters).')).toBeDefined();
  });

  it('renders analysis detail', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(detail));
    render(<MemoryRouter initialEntries={['/career/gap-1']}><Routes><Route path="/career/:analysisId" element={<CareerAnalysisDetail />} /></Routes></MemoryRouter>);
    expect(await screen.findByText('Junior Dev')).toBeDefined();
    expect(screen.getAllByText('Python').length).toBeGreaterThan(0);
    expect(screen.getAllByText('FastAPI').length).toBeGreaterThan(0);
    expect(screen.getAllByText('matched').length).toBeGreaterThan(0);
    expect(screen.getAllByText('missing').length).toBeGreaterThan(0);
    expect(screen.getByText('Kubernetes')).toBeDefined();
    expect(screen.getByText('Learning priorities')).toBeDefined();
  });
});
