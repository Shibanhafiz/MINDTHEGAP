import type { LanguageStat } from '../../types/github';

const percentFormat = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const bytesFormat = new Intl.NumberFormat();

interface Props {
  languages: LanguageStat[];
}

export function LanguageBreakdown({ languages }: Props) {
  if (languages.length === 0) {
    return <p className="text-sm text-muted">No language data available.</p>;
  }

  return (
    <div className="space-y-3">
      {languages.map((lang) => (
        <div key={lang.language_name}>
          <div className="flex items-center justify-between text-sm mb-1">
            <span className="text-ink font-medium">{lang.language_name}</span>
            <span className="text-muted">
              {percentFormat.format(lang.percentage)}% ({bytesFormat.format(lang.bytes_count)} bytes)
            </span>
          </div>
          <div className="h-2 rounded bg-surface-secondary" aria-hidden="true">
            <div
              className="h-2 rounded bg-accent"
              style={{ width: `${Math.min(100, Math.max(0, lang.percentage))}%` }}
            />
          </div>
        </div>
      ))}
      <p className="text-xs text-muted mt-2">
        Percentages reflect repository file bytes reported by GitHub, not proficiency.
      </p>
    </div>
  );
}
