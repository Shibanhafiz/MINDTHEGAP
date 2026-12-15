import { Badge } from '../ui/Badge';
import type { TechnologyEvidence } from '../../types/github';

const labels: Record<string, string> = {
  strong: 'Strong evidence',
  moderate: 'Moderate evidence',
  limited: 'Limited evidence',
};

interface Props {
  item: TechnologyEvidence;
}

export function TechnologyEvidenceCard({ item }: Props) {
  return (
    <div className="border border-border rounded-lg p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium text-ink">{item.technology_name}</p>
          {item.skill_name && (
            <p className="text-xs text-muted mt-0.5">
              Mapped skill: {item.skill_name}
            </p>
          )}
        </div>
        <Badge variant={item.confidence_level}>{labels[item.confidence_level]}</Badge>
      </div>
      <p className="text-sm text-muted mt-2">
        <span className="font-medium text-ink-muted">Source:</span> {item.detection_source}
      </p>
      {item.evidence_description && (
        <p className="text-sm text-muted mt-1">{item.evidence_description}</p>
      )}
    </div>
  );
}
