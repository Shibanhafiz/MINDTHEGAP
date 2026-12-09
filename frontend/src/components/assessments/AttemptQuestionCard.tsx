import type { AttemptQuestion } from '../../types/assessments';

interface AttemptQuestionCardProps {
  question: AttemptQuestion;
  index: number;
  selectedOptionId?: string;
  saving: boolean;
  saved: boolean;
  disabled: boolean;
  onSelect: (questionId: string, optionId: string) => void;
}

export function AttemptQuestionCard({
  question,
  index,
  selectedOptionId,
  saving,
  saved,
  disabled,
  onSelect,
}: AttemptQuestionCardProps) {
  return (
    <fieldset className="bg-white border border-slate-200 rounded-md p-6 shadow-sm">
      <legend className="sr-only">Question {index}</legend>
      <div className="flex items-start justify-between gap-4 mb-4">
        <p className="font-medium text-slate-900">
          <span className="text-indigo-600 mr-2">Question {index}</span>
          {question.question_text}
        </p>
        <span
          className="shrink-0 text-xs text-slate-500"
          aria-live="polite"
        >
          {saving ? 'Saving…' : saved ? 'Saved' : ''}
        </span>
      </div>

      <div className="space-y-2">
        {question.options.map((option) => {
          const checked = selectedOptionId === option.id;
          return (
            <label
              key={option.id}
              className={`flex items-start gap-3 rounded-md border p-3 text-sm cursor-pointer transition-colors ${
                checked
                  ? 'border-indigo-300 bg-indigo-50'
                  : 'border-slate-200 hover:bg-slate-50'
              } ${disabled ? 'opacity-70 cursor-not-allowed' : ''}`}
            >
              <input
                type="radio"
                name={`question-${question.id}`}
                value={option.id}
                checked={checked}
                disabled={disabled}
                onChange={() => onSelect(question.id, option.id)}
                className="mt-0.5 h-4 w-4 text-indigo-600 border-slate-300 focus:ring-indigo-500"
              />
              <span className="text-slate-800">{option.option_text}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
