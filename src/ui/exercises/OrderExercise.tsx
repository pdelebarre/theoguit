import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Exercise } from '../../content/types';
import { OptionContent } from './PromptView';
import type { ExerciseProps } from './ChoiceExercise';

type Order = Extract<Exercise, { type: 'order' }>;

export function OrderExercise({ exercise, onChange, revealed }: ExerciseProps<Order>) {
  const { t } = useTranslation();
  const [order, setOrder] = useState<number[]>([]);
  const update = (next: number[]) => {
    setOrder(next);
    onChange(next.length === exercise.items.length ? { type: 'order', order: next } : null);
  };
  const remaining = exercise.items.map((_, i) => i).filter((i) => !order.includes(i));
  const item = (i: number) => exercise.items[i];

  return (
    <div className="order">
      <p className="order__label">{t('lesson.yourAnswer')}</p>
      <div className="order__row order__row--answer" data-testid="order-answer">
        {order.map((i) => (
          <button key={i} type="button" className="option" disabled={revealed} onClick={() => update(order.filter((j) => j !== i))}>
            {item(i) && <OptionContent option={item(i)!} />}
          </button>
        ))}
      </div>
      <div className="order__row" data-testid="order-pool">
        {remaining.map((i) => (
          <button key={i} type="button" className="option" disabled={revealed} onClick={() => update([...order, i])}>
            {item(i) && <OptionContent option={item(i)!} />}
          </button>
        ))}
      </div>
      {revealed && (
        <>
          <p className="order__label">{t('lesson.correctAnswer')}</p>
          <div className="order__row order__row--correct" data-testid="order-correct">
            {exercise.correctOrder.map((i) => (
              <span key={i} className="option" data-correct="true">
                {item(i) && <OptionContent option={item(i)!} />}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
