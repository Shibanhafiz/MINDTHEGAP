import type { LanguageStat } from '../../types/github';

interface Props {
  languages: LanguageStat[];
}

export function LanguageBreakdown({ languages }: Props) {
  if (languages.length === 0) {
    return <p className="text-sm text-slate-600">No language data available.</p>;
  }

  return (
    <div className="space-y-3">
      {languages.map((lang) => (
        <div key={lang.language_name}>
          <div className="flex items-center justify-between text-sm mb-1">
            <span className="text-slate-800 font-medium">{lang.language_name}</span>
            <span className="text-slate-500">
              {lang.percentage.toFixed(2)}% ({lang.bytes_count.toLocaleString()} bytes)
            </span>
          </div>
          <div className="h-2 rounded bg-slate-100" aria-hidden="true">
            <div
              className="h-2 rounded bg-indigo-600"
              style={{ width: `${Math.min(100, Math.max(0, lang.percentage))}%` }}
            />
          </div>
        </div>
      ))}
      <p className="text-xs text-slate-500 mt-2">
        Percentages reflect repository file bytes reported by GitHub, not proficiency.
      </p>
    </div>
  );
}
