import { useEffect, useState } from 'react';
import type { Product, CheckoutData, Transaction, TransactionStatus } from '../types';
import { detectCardBrand } from '../cardUtils';
import {
  useGetFeesQuery,
  useCreateTransactionMutation,
  usePayTransactionMutation,
} from '../store/api';
import { useI18n } from '../i18n';
import type { Dictionary } from '../i18n/translations';
import { CheckoutSteps } from './CheckoutSteps';
import { VisaLogo, MasterCardLogo } from './CardLogos';

const REDIRECT_SECONDS = 6;

type Phase =
  | { kind: 'summary' }
  | { kind: 'creating' }
  | { kind: 'paying'; transaction: Transaction }
  | { kind: 'result'; transaction: Transaction; stock: number };

interface SummaryBackdropProps {
  product: Product;
  quantity: number;
  data: CheckoutData;
  onEdit: () => void;
  onClose: () => void;
  /** Se llama al terminar: el padre cierra el flujo y vuelve a la página del producto. */
  onFinish: (transaction: Transaction) => void;
}

/** Traduce el error HTTP del backend a un mensaje en el idioma activo. */
function errorMessage(err: unknown, t: Dictionary): string {
  const status = (err as { status?: number })?.status;
  switch (status) {
    case 400:
      return t.summary.errors.validation;
    case 404:
      return t.summary.errors.notFound;
    case 409: {
      const message = String((err as { data?: { error?: string } })?.data?.error ?? '');
      return message.startsWith('Insufficient stock')
        ? t.summary.errors.stock
        : t.summary.errors.alreadyProcessed;
    }
    default:
      return t.summary.errors.generic;
  }
}

export function SummaryBackdrop({
  product,
  quantity,
  data,
  onEdit,
  onClose,
  onFinish,
}: SummaryBackdropProps) {
  const { t, formatMoney, productText } = useI18n();
  const { data: fees, isLoading: feesLoading, isError: feesError } = useGetFeesQuery();
  const [createTransaction] = useCreateTransactionMutation();
  const [payTransaction] = usePayTransactionMutation();
  const [phase, setPhase] = useState<Phase>({ kind: 'summary' });
  const [error, setError] = useState<unknown>(null);
  const [countdown, setCountdown] = useState(REDIRECT_SECONDS);

  const busy = phase.kind === 'creating' || phase.kind === 'paying';
  const productAmount = product.price * quantity;
  const total = fees ? productAmount + fees.baseFee + fees.deliveryFee : productAmount;
  const brand = detectCardBrand(data.card.number);
  const { name } = productText(product);

  // Redirección automática a la página del producto tras mostrar el resultado
  useEffect(() => {
    if (phase.kind !== 'result') return;
    if (countdown <= 0) {
      onFinish(phase.transaction);
      return;
    }
    const timer = setTimeout(() => setCountdown((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [phase, countdown, onFinish]);

  const handlePay = async () => {
    if (busy) return;
    setError(null);
    setPhase({ kind: 'creating' });
    try {
      // 1. Transacción PENDING en el backend → número de transacción
      const transaction = await createTransaction({
        productId: product.id,
        quantity,
        card: data.card,
        customer: { email: data.delivery.email },
        delivery: {
          address: data.delivery.address,
          city: data.delivery.city,
          phone: data.delivery.phone,
        },
      }).unwrap();
      setPhase({ kind: 'paying', transaction });

      // 2. Pago con Wompi; el backend actualiza la transacción, asigna la entrega y el stock
      const result = await payTransaction({ id: transaction.id, card: data.card }).unwrap();
      setCountdown(REDIRECT_SECONDS);
      setPhase({ kind: 'result', transaction: result.transaction, stock: result.product.stock });
    } catch (err) {
      // Se guarda el error crudo para que el mensaje cambie si se cambia de idioma
      setError(err ?? true);
      setPhase({ kind: 'summary' });
    }
  };

  const closeIfIdle = () => {
    if (phase.kind === 'summary') onClose();
  };

  return (
    <div className="sheet-backdrop" onClick={closeIfIdle}>
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" aria-hidden="true" />
        <div className="modal-header">
          <h2 id="sheet-title">
            {phase.kind === 'result' ? t.summary.resultTitle : t.summary.title}
          </h2>
          {phase.kind === 'summary' && (
            <button className="icon-btn" onClick={onClose} aria-label={t.common.close}>
              ×
            </button>
          )}
        </div>

        <CheckoutSteps current={phase.kind === 'result' ? 3 : 2} />

        {phase.kind === 'result' ? (
          <ResultView
            phase={phase}
            productName={name}
            countdown={countdown}
            onFinish={() => onFinish(phase.transaction)}
          />
        ) : (
          <>
            <div className="modal-product">
              {product.imageUrl && <img src={product.imageUrl} alt="" />}
              <div>
                <strong>{name}</strong>
                <span>
                  {t.summary.units(quantity)} × {formatMoney(product.price)}
                </span>
              </div>
            </div>

            <dl className="summary-lines">
              <div>
                <dt>{t.summary.product}</dt>
                <dd>{formatMoney(productAmount)}</dd>
              </div>
              <div>
                <dt>{t.summary.baseFee}</dt>
                <dd>{fees ? formatMoney(fees.baseFee) : '—'}</dd>
              </div>
              <div>
                <dt>{t.summary.deliveryFee}</dt>
                <dd>{fees ? formatMoney(fees.deliveryFee) : '—'}</dd>
              </div>
              <div className="summary-total">
                <dt>{t.summary.total}</dt>
                <dd>{fees ? formatMoney(total) : '—'}</dd>
              </div>
            </dl>

            <div className="summary-meta">
              <div>
                <span className="meta-label">{t.summary.card}</span>
                <span className="meta-value card-inline">
                  {brand === 'VISA' ? <VisaLogo /> : <MasterCardLogo />}
                  •••• {data.card.number.slice(-4)}
                </span>
              </div>
              <div>
                <span className="meta-label">{t.summary.shipTo}</span>
                <span className="meta-value">
                  {data.delivery.address}, {data.delivery.city}
                </span>
              </div>
            </div>

            {feesError && <div className="server-error">{t.summary.feesError}</div>}
            {error != null && <div className="server-error">{errorMessage(error, t)}</div>}

            {busy && (
              <div className="processing" role="status">
                <span className="spinner" aria-hidden="true" />
                {phase.kind === 'creating'
                  ? t.summary.creating
                  : t.summary.paying(phase.transaction.reference)}
              </div>
            )}

            <div className="sheet-actions">
              <button className="btn btn-ghost" onClick={onEdit} disabled={busy}>
                {t.summary.edit}
              </button>
              <button
                className="btn btn-success"
                onClick={handlePay}
                disabled={busy || feesLoading || !fees}
              >
                {busy ? t.summary.processing : t.summary.pay(fees ? formatMoney(total) : '')}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function ResultView({
  phase,
  productName,
  countdown,
  onFinish,
}: {
  phase: Extract<Phase, { kind: 'result' }>;
  productName: string;
  countdown: number;
  onFinish: () => void;
}) {
  const { t, formatMoney } = useI18n();
  const { transaction, stock } = phase;
  const status: TransactionStatus = transaction.status in t.result.titles ? transaction.status : 'ERROR';
  const ok = status === 'APPROVED';

  return (
    <div className={`result result-${ok ? 'ok' : 'fail'}`} role="status">
      <div className="result-icon" aria-hidden="true">
        {ok ? '✓' : '✕'}
      </div>
      <h3>{t.result.titles[status]}</h3>
      <p className="result-sub">
        {status === 'APPROVED'
          ? t.result.approved(
              productName,
              `${transaction.deliveryAddress}, ${transaction.deliveryCity}`
            )
          : t.result.failed[status]}
      </p>

      <dl className="summary-lines compact">
        <div>
          <dt>{t.result.transaction}</dt>
          <dd className="mono">{transaction.reference}</dd>
        </div>
        <div>
          <dt>{t.result.status}</dt>
          <dd>
            <span className={`badge badge-${ok ? 'ok' : 'fail'}`}>{transaction.status}</span>
          </dd>
        </div>
        <div>
          <dt>{t.result.card}</dt>
          <dd>
            {transaction.cardBrand} •••• {transaction.cardLastFour}
          </dd>
        </div>
        <div className="summary-total">
          <dt>{t.result.total}</dt>
          <dd>{formatMoney(transaction.total)}</dd>
        </div>
      </dl>

      <p className="stock-note">{t.result.stock(stock)}</p>

      <button className="btn btn-primary btn-block" onClick={onFinish}>
        {t.result.back(countdown)}
      </button>
    </div>
  );
}
