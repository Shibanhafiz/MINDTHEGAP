import type { ResultQuestion } from '../../types/assessments';

export const ResultQuestionCard = ({
  question,
  index,
}: {
  question: ResultQuestion;
  index: number;
}) => (
  <div className="mtg-card">
    <div className="flex items-start justify-between gap-4 mb-4">
      <p className="min-w-0 break-words font-medium text-ink">
        <span className="text-accent mr-2">Question {index}</span>
        {question.question_text}
      </p>
      <span
        className={`shrink-0 inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium ${
          question.is_correct
            ? 'bg-success-light text-success'
            : 'bg-error-light text-error'
        }`}
      >
        {question.is_correct ? 'Correct' : 'Incorrect'}
      </span>
    </div>

    <ul className="space-y-2 text-sm">
      {question.options.map((option) => {
        const correct = option.is_correct;
        const selected = option.is_selected;
        const container = correct
          ? 'border-success bg-success-light'
          : selected
            ? 'border-error bg-error-light'
            : 'border-border';
        return (
          <li
            key={option.id}
            className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${container}`}
          >
            <span className="min-w-0 break-words text-ink">{option.option_text}</span>
            <span className="shrink-0 text-xs font-medium">
              {correct && (
                <span className="text-success">
                  {selected ? 'Your answer — correct' : 'Correct answer'}
                </span>
              )}
              {!correct && selected && (
                <span className="text-error">Your answer</span>
              )}
            </span>
          </li>
        );
      })}
    </ul>

    {question.selected_option_id === null && (
      <p className="mt-3 text-xs text-muted">You did not answer this question.</p>
    )}

    <div className="mt-4 rounded-lg bg-surface-secondary border border-border-light p-3">
      <p className="text-xs font-semibold tracking-wide text-muted mb-1">
        Explanation
      </p>
      <p className="text-sm text-ink-muted">{question.explanation}</p>
    </div>
  </div>
);
