import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Loading } from '../components/ui/Loading';
import { ApiError, api } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { GapAnalysisDetail } from '../types/gapAnalysis';

function message(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

const statusVariant: Record<string, 'matched' | 'partial' | 'missing'> = {
  matched: 'matched',
  partial: 'partial',
  missing: 'missing',
};

export const CareerAnalysisDetail = () => {
  const { analysisId = '' } = useParams();
  const [detail, setDetail] = useState<GapAnalysisDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.get<GapAnalysisDetail>(`/api/v1/gap-analysis/${analysisId}`)
      .then((data) => { if (active) { setDetail(data); setError(''); } })
      .catch((err) => { if (active) setError(message(err, 'Unable to load this analysis.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [analysisId]);

  if (loading) return <Loading>Loading analysis…</Loading>;
  if (error || !detail) {
    return <div><div className="mb-4 bg-red-50 border border-red-100 text-red-800 rounded-md p-4 text-sm">{error || 'Analysis not found.'}</div><Button asChild variant="ghost"><Link to="/career">Back to Career</Link></Button></div>;
  }

  return (
    <div>
      <Link to="/career" className="text-sm text-indigo-600 hover:underline">← Back to career analyses</Link>
      <h1 className="text-2xl font-bold text-slate-900 mt-3">{detail.title || 'Job description analysis'}</h1>
      {detail.company && <p className="text-sm text-slate-600 mt-1">{detail.company}</p>}
      <p className="text-xs text-slate-500 mt-2">Analyzed {formatDateTime(detail.created_at)}</p>

      <div className="grid gap-6 mt-6">
        <Card>
          <h2 className="text-lg font-semibold text-slate-900">Summary</h2>
          <dl className="grid grid-cols-2 sm:grid-cols-5 gap-4 mt-4 text-sm">
            <div><dt className="text-slate-500">Required</dt><dd className="text-slate-900 font-medium">{detail.required_skill_count}</dd></div>
            <div><dt className="text-slate-500">Preferred</dt><dd className="text-slate-900 font-medium">{detail.preferred_skill_count}</dd></div>
            <div><dt className="text-slate-500">Matched</dt><dd className="text-slate-900 font-medium">{detail.matched_skill_count}</dd></div>
            <div><dt className="text-slate-500">Partial</dt><dd className="text-slate-900 font-medium">{detail.partial_skill_count}</dd></div>
            <div><dt className="text-slate-500">Missing</dt><dd className="text-slate-900 font-medium">{detail.missing_skill_count}</dd></div>
          </dl>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-slate-900">Skill gap results</h2>
          <p className="text-sm text-slate-600 mt-1 mb-4">Each skill is classified using your declared skills, assessment evidence, and GitHub repository evidence.</p>
          {detail.skill_results.length === 0 ? <p className="text-sm text-slate-600">No catalogue skills were detected in this job description.</p> : (
            <div className="space-y-3">
              {detail.skill_results.map((r) => (
                <div key={`${r.skill_id}-${r.requirement_type}`} className="border border-slate-200 rounded-md p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-slate-900">{r.skill_name}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{r.requirement_type} {r.category_name ? `• ${r.category_name}` : ''}{r.matched_text ? ` • matched "${r.matched_text}"` : ''}</p>
                    </div>
                    <Badge variant={statusVariant[r.status]}>{r.status}</Badge>
                  </div>
                  <p className="text-sm text-slate-700 mt-2">{r.explanation}</p>
                  {r.evidence.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm text-slate-600">
                      {r.evidence.map((e, i) => <li key={i}><span className="font-medium text-slate-700">{e.label}:</span> {e.detail}</li>)}
                    </ul>
                  )}
                  {r.recommended_action && <p className="text-sm text-indigo-700 mt-2"><span className="font-medium">Next step:</span> {r.recommended_action}</p>}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-slate-900">Learning priorities</h2>
          {detail.recommendations.length === 0 ? <p className="text-sm text-slate-600 mt-2">No recommendations. Add a job description with detectable skills to get priorities.</p> : (
            <ol className="mt-3 space-y-3 list-decimal pl-5">
              {detail.recommendations.map((rec) => (
                <li key={`${rec.priority}-${rec.skill_name}`} className="text-sm text-slate-700">
                  <span className="font-medium text-slate-900">{rec.skill_name}</span> <span className="text-slate-500">({rec.requirement_type})</span>
                  <div>{rec.reason}</div>
                  <div className="text-indigo-700">{rec.action}</div>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <h2 className="text-lg font-semibold text-slate-900">Extracted required skills</h2>
            {detail.extracted_required_skills.length === 0 ? <p className="text-sm text-slate-600 mt-2">None detected.</p> : (
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                {detail.extracted_required_skills.map((s) => <li key={s.skill_id}><span className="font-medium">{s.skill_name}</span>{s.matched_text ? <span className="text-slate-500"> — matched "{s.matched_text}"</span> : null}{s.evidence_snippet ? <div className="text-xs text-slate-500 mt-0.5">Context: {s.evidence_snippet}</div> : null}</li>)}
              </ul>
            )}
          </Card>
          <Card>
            <h2 className="text-lg font-semibold text-slate-900">Extracted preferred skills</h2>
            {detail.extracted_preferred_skills.length === 0 ? <p className="text-sm text-slate-600 mt-2">None detected.</p> : (
              <ul className="mt-3 space-y-2 text-sm text-slate-700">
                {detail.extracted_preferred_skills.map((s) => <li key={s.skill_id}><span className="font-medium">{s.skill_name}</span>{s.matched_text ? <span className="text-slate-500"> — matched "{s.matched_text}"</span> : null}</li>)}
              </ul>
            )}
          </Card>
        </div>

        <Card>
          <h2 className="text-lg font-semibold text-slate-900">Unmatched technical terms</h2>
          <p className="text-sm text-slate-600 mt-1">Terms that looked technical but were not matched to the current skill catalogue (review manually).</p>
          {detail.unmatched_terms.length === 0 ? <p className="text-sm text-slate-600 mt-2">None detected.</p> : <div className="mt-3 flex flex-wrap gap-2">{detail.unmatched_terms.map((t) => <span key={t} className="text-xs px-2 py-1 rounded bg-slate-100 text-slate-700">{t}</span>)}</div>}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-slate-900">Submitted job description</h2>
          <pre className="mt-3 whitespace-pre-wrap text-sm text-slate-700 font-sans">{detail.raw_text}</pre>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-slate-900">Limitations</h2>
          <ul className="mt-3 list-disc pl-5 text-sm text-slate-700 space-y-1">{detail.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
        </Card>
      </div>
    </div>
  );
};
