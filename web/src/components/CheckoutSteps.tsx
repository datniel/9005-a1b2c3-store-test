import { useI18n } from '../i18n';

/** Indicador de progreso del checkout (1: datos, 2: resumen, 3: resultado). */
export function CheckoutSteps({ current }: { current: 1 | 2 | 3 }) {
  const { t } = useI18n();
  return (
    <ol className="steps" aria-label={t.steps.aria}>
      {t.steps.labels.map((label, i) => {
        const step = i + 1;
        const state = step < current ? 'done' : step === current ? 'current' : 'todo';
        return (
          <li key={step} className={`step ${state}`} aria-current={state === 'current' ? 'step' : undefined}>
            <span className="step-dot">{state === 'done' ? '✓' : step}</span>
            <span className="step-label">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}
