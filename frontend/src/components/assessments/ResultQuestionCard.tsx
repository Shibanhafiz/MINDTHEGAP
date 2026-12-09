import type { ResultQuestion } from '../../types/assessments';

export const ResultQuestionCard = ({
  question,
  index,
}: {
  question: ResultQuestion;
  index: number;
}) => (
  <div className="bg-white border border-slate-200 rounded-md p-6 shadow-sm">
    <div className="flex items-start justify-between gap-4 mb-4">
      <p className="font-medium text-slate-900">
        <span className="text-indigo-600 mr-2">Question {index}</span>
        {question.question_text}
      </p>
      <span
        className={`shrink-0 inline-flex items-center px-2.5 py-0.5 rounded text-xs font-medium ${
          question.is_correct
            ? 'bg-green-100 text-green-700'
            : 'bg-red-100 text-red-700'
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
          ? 'border-green-300 bg-green-50'
          : selected
            ? 'border-red-300 bg-red-50'
            : 'border-slate-200';
        return (
          <li
            key={option.id}
            className={`flex items-start justify-between gap-3 rounded-md border p-3 ${container}`}
          >
            <span className="text-slate-800">{option.option_text}</span>
            <span className="shrink-0 text-xs font-medium">
              {correct && (
                <span className="text-green-700">
                  {selected ? 'Your answer — correct' : 'Correct answer'}
                </span>
              )}
              {!correct && selected && (
                <span className="text-red-700">Your answer</span>
              )}
            </span>
          </li>
        );
      })}
    </ul>

    {question.selected_option_id === null && (
      <p className="mt-3 text-xs text-slate-500">You did not answer this question.</p>
    )}

    <div className="mt-4 rounded-md bg-slate-50 border border-slate-100 p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-1">
        Explanation
      </p>
      <p className="text-sm text-slate-700">{question.explanation}</p>
    </div>
  </div>
);
