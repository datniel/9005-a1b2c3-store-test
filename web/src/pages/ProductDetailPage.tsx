import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { CheckoutData, Transaction } from '../types';
import { useGetProductQuery, useGetProductsQuery } from '../store/api';
import { useI18n } from '../i18n';
import { PaymentModal } from '../components/PaymentModal';
import { SummaryBackdrop } from '../components/SummaryBackdrop';

type Step = 'idle' | 'form' | 'summary';

interface LocationState {
  lastTransaction?: Transaction;
}

/**
 * Detalle de producto. En "/" muestra el producto destacado (el primero);
 * en "/productos/:id" el producto indicado.
 */
export default function ProductDetailPage() {
  const params = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { t, formatMoney, productText } = useI18n();
  const { data: products } = useGetProductsQuery(undefined, { skip: Boolean(params.id) });

  const productId = params.id ? Number(params.id) : products?.[0]?.id;
  const {
    data: product,
    isLoading,
    isError,
    refetch,
  } = useGetProductQuery(productId ?? 0, { skip: !productId });

  const [quantity, setQuantity] = useState(1);
  const [step, setStep] = useState<Step>('idle');
  const [checkoutData, setCheckoutData] = useState<CheckoutData | null>(null);
  const lastTransaction = (location.state as LocationState | null)?.lastTransaction ?? null;

  // Reinicia el flujo al cambiar de producto
  useEffect(() => {
    setQuantity(1);
    setStep('idle');
    setCheckoutData(null);
  }, [productId]);

  const handleFinish = useCallback(
    (transaction?: Transaction) => {
      setStep('idle');
      setCheckoutData(null); // los datos de la tarjeta solo viven en memoria durante el pago
      setQuantity(1);
      // El stock ya se refrescó: el pago invalida el tag 'Product' en RTK Query
      navigate(location.pathname, {
        replace: true,
        state: transaction ? { lastTransaction: transaction } : null,
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigate, location.pathname]
  );

  if (isLoading || (!params.id && !products)) {
    return <div className="page-status">{t.product.loading}</div>;
  }
  if (isError || !product) {
    return (
      <div className="page-status">
        <p>{isError ? t.product.loadError : t.product.notFound}</p>
        <div className="status-actions">
          {isError && (
            <button className="btn btn-ghost" onClick={() => refetch()}>
              {t.common.retry}
            </button>
          )}
          <Link className="btn btn-primary" to="/productos">
            {t.product.seeProducts}
          </Link>
        </div>
      </div>
    );
  }

  const { name, description } = productText(product);
  const outOfStock = product.stock <= 0;
  const lowStock = !outOfStock && product.stock <= 3;
  const showBanner = lastTransaction && lastTransaction.productId === product.id;
  const approved = lastTransaction?.status === 'APPROVED';

  return (
    <>
      {params.id && (
        <nav className="breadcrumb" aria-label={t.product.breadcrumb}>
          <Link to="/productos">{t.nav.more}</Link>
          <span aria-hidden="true">/</span>
          <span>{name}</span>
        </nav>
      )}

      {showBanner && (
        <div className={`banner ${approved ? 'banner-ok' : 'banner-fail'}`} role="status">
          <span>
            {approved ? t.product.bannerApproved : t.product.bannerFailed} ·{' '}
            {t.product.transaction}{' '}
            <strong className="mono">{lastTransaction.reference}</strong> ·{' '}
            {formatMoney(lastTransaction.total)}
          </span>
          <button
            className="icon-btn"
            aria-label={t.common.close}
            onClick={() => navigate(location.pathname, { replace: true, state: null })}
          >
            ×
          </button>
        </div>
      )}

      <article className="product-detail">
        <div className="product-media">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt={name} />
          ) : (
            <div className="img-placeholder" aria-hidden="true" />
          )}
        </div>

        <div className="product-info">
          {!params.id && <span className="eyebrow">{t.product.featured}</span>}
          <h1>{name}</h1>
          <p className="product-price">{formatMoney(product.price)}</p>
          <p className="product-description">{description}</p>

          <p className={`stock-pill ${outOfStock ? 'out' : lowStock ? 'low' : ''}`}>
            <span className="dot" aria-hidden="true" />
            {outOfStock ? t.product.outOfStock : t.product.available(product.stock)}
          </p>

          {!outOfStock && (
            <div className="quantity-row">
              <label htmlFor="quantity">{t.product.quantity}</label>
              <select
                id="quantity"
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
              >
                {Array.from({ length: Math.min(product.stock, 10) }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            className="btn btn-primary btn-lg"
            disabled={outOfStock}
            onClick={() => setStep('form')}
          >
            <CardIcon /> {t.product.payWithCard}
          </button>
          <p className="secure-note">{t.product.secureNote}</p>
        </div>
      </article>

      {!params.id && (
        <Link className="more-link" to="/productos">
          {t.product.seeMore}
        </Link>
      )}

      {step === 'form' && (
        <PaymentModal
          product={product}
          quantity={quantity}
          initialData={checkoutData}
          onClose={() => setStep('idle')}
          onContinue={(data) => {
            setCheckoutData(data);
            setStep('summary');
          }}
        />
      )}

      {step === 'summary' && checkoutData && (
        <SummaryBackdrop
          product={product}
          quantity={quantity}
          data={checkoutData}
          onEdit={() => setStep('form')}
          onClose={() => setStep('idle')}
          onFinish={handleFinish}
        />
      )}
    </>
  );
}

function CardIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <line x1="2" y1="10" x2="22" y2="10" />
    </svg>
  );
}
