import { useEffect, useMemo, useState } from 'react';
import type { Product, CheckoutData } from '../types';
import {
  luhnCheck,
  detectCardBrand,
  formatCardNumber,
  formatExpiry,
  isValidExpiry,
} from '../cardUtils';
import { useGetDeliveryInfoQuery } from '../store/api';
import { CardBrandLogos } from './CardLogos';
import { CheckoutSteps } from './CheckoutSteps';
import { useI18n } from '../i18n';

interface PaymentModalProps {
  product: Product;
  quantity: number;
  /** Datos ya ingresados (al volver desde el resumen para editarlos). */
  initialData: CheckoutData | null;
  onClose: () => void;
  onContinue: (data: CheckoutData) => void;
}

interface FormState {
  cardNumber: string;
  cardHolder: string;
  expiry: string;
  cvc: string;
  email: string;
  address: string;
  city: string;
  phone: string;
}

const ALL_FIELDS: (keyof FormState)[] = [
  'cardNumber',
  'cardHolder',
  'expiry',
  'cvc',
  'email',
  'address',
  'city',
  'phone',
];

function toFormState(data: CheckoutData | null): FormState {
  return {
    cardNumber: data ? formatCardNumber(data.card.number) : '',
    cardHolder: data?.card.holder ?? '',
    expiry: data?.card.expiry ?? '',
    cvc: data?.card.cvc ?? '',
    email: data?.delivery.email ?? '',
    address: data?.delivery.address ?? '',
    city: data?.delivery.city ?? '',
    phone: data?.delivery.phone ?? '',
  };
}

export function PaymentModal({
  product,
  quantity,
  initialData,
  onClose,
  onContinue,
}: PaymentModalProps) {
  const { t, formatMoney, productText } = useI18n();
  const [form, setForm] = useState<FormState>(() => toFormState(initialData));
  const [touched, setTouched] = useState<Partial<Record<keyof FormState, boolean>>>({});
  const [prefilled, setPrefilled] = useState(Boolean(initialData));

  // Info de envío guardada: servida desde la caché de RTK Query
  const { data: savedInfo } = useGetDeliveryInfoQuery();

  // Precarga los datos de envío guardados en la base de datos (siguen siendo editables)
  useEffect(() => {
    if (!savedInfo || prefilled) return;
    setForm((prev) => ({
      ...prev,
      email: savedInfo.email,
      address: savedInfo.address,
      city: savedInfo.city,
      phone: savedInfo.phone,
    }));
    setPrefilled(true);
  }, [savedInfo, prefilled]);

  const brand = useMemo(() => detectCardBrand(form.cardNumber), [form.cardNumber]);
  const digits = form.cardNumber.replace(/\D/g, '');

  const errors: Partial<Record<keyof FormState, string>> = {};
  if (!luhnCheck(digits)) errors.cardNumber = t.modal.errors.cardNumber;
  else if (detectCardBrand(digits) === 'UNKNOWN')
    errors.cardNumber = t.modal.errors.cardBrand;
  if (!form.cardHolder.trim()) errors.cardHolder = t.modal.errors.cardHolder;
  if (!isValidExpiry(form.expiry)) errors.expiry = t.modal.errors.expiry;
  if (!/^\d{3,4}$/.test(form.cvc)) errors.cvc = t.modal.errors.cvc;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = t.modal.errors.email;
  if (!form.address.trim()) errors.address = t.modal.errors.address;
  if (!form.city.trim()) errors.city = t.modal.errors.city;
  if (!/^[\d\s()+-]{7,20}$/.test(form.phone)) errors.phone = t.modal.errors.phone;

  const isValid = Object.keys(errors).length === 0;

  const setField = (field: keyof FormState, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));
  const markTouched = (field: keyof FormState) =>
    setTouched((prev) => ({ ...prev, [field]: true }));
  const showError = (field: keyof FormState) => touched[field] && errors[field];
  const fieldClass = (field: keyof FormState) => `field ${showError(field) ? 'has-error' : ''}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(Object.fromEntries(ALL_FIELDS.map((f) => [f, true])));
    if (!isValid) return;
    onContinue({
      card: {
        number: digits,
        holder: form.cardHolder.trim(),
        expiry: form.expiry,
        cvc: form.cvc,
      },
      delivery: {
        email: form.email.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        phone: form.phone.trim(),
      },
    });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="modal-title">{t.modal.title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t.common.close}>
            ×
          </button>
        </div>

        <CheckoutSteps current={1} />

        <div className="modal-product">
          {product.imageUrl && <img src={product.imageUrl} alt="" />}
          <div>
            <strong>{productText(product).name}</strong>
            <span>
              {quantity} × {formatMoney(product.price)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <fieldset className="form-section">
            <legend>{t.modal.cardSection}</legend>

            <div className={fieldClass('cardNumber')}>
              <label htmlFor="cardNumber">{t.modal.cardNumber}</label>
              <div className="input-with-logos">
                <input
                  id="cardNumber"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="4242 4242 4242 4242"
                  value={form.cardNumber}
                  onChange={(e) => setField('cardNumber', formatCardNumber(e.target.value))}
                  onBlur={() => markTouched('cardNumber')}
                />
                <CardBrandLogos brand={brand} />
              </div>
              {showError('cardNumber') && <span className="error">{errors.cardNumber}</span>}
            </div>

            <div className={fieldClass('cardHolder')}>
              <label htmlFor="cardHolder">{t.modal.cardHolder}</label>
              <input
                id="cardHolder"
                autoComplete="cc-name"
                placeholder={t.modal.cardHolderPlaceholder}
                value={form.cardHolder}
                onChange={(e) => setField('cardHolder', e.target.value)}
                onBlur={() => markTouched('cardHolder')}
              />
              {showError('cardHolder') && <span className="error">{errors.cardHolder}</span>}
            </div>

            <div className="field-row">
              <div className={fieldClass('expiry')}>
                <label htmlFor="expiry">{t.modal.expiry}</label>
                <input
                  id="expiry"
                  inputMode="numeric"
                  autoComplete="cc-exp"
                  placeholder="MM/YY"
                  value={form.expiry}
                  onChange={(e) => setField('expiry', formatExpiry(e.target.value))}
                  onBlur={() => markTouched('expiry')}
                />
                {showError('expiry') && <span className="error">{errors.expiry}</span>}
              </div>
              <div className={fieldClass('cvc')}>
                <label htmlFor="cvc">{t.modal.cvc}</label>
                <input
                  id="cvc"
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  placeholder="123"
                  maxLength={4}
                  value={form.cvc}
                  onChange={(e) => setField('cvc', e.target.value.replace(/\D/g, ''))}
                  onBlur={() => markTouched('cvc')}
                />
                {showError('cvc') && <span className="error">{errors.cvc}</span>}
              </div>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>{t.modal.deliverySection}</legend>
            {prefilled && !initialData && (
              <p className="prefill-note">
                {t.modal.prefillNote}
              </p>
            )}

            <div className={fieldClass('email')}>
              <label htmlFor="email">{t.modal.email}</label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder={t.modal.emailPlaceholder}
                value={form.email}
                onChange={(e) => setField('email', e.target.value)}
                onBlur={() => markTouched('email')}
              />
              {showError('email') && <span className="error">{errors.email}</span>}
            </div>

            <div className={fieldClass('address')}>
              <label htmlFor="address">{t.modal.address}</label>
              <input
                id="address"
                autoComplete="street-address"
                placeholder="Calle 123 # 45-67"
                value={form.address}
                onChange={(e) => setField('address', e.target.value)}
                onBlur={() => markTouched('address')}
              />
              {showError('address') && <span className="error">{errors.address}</span>}
            </div>

            <div className="field-row">
              <div className={fieldClass('city')}>
                <label htmlFor="city">{t.modal.city}</label>
                <input
                  id="city"
                  autoComplete="address-level2"
                  placeholder={t.modal.cityPlaceholder}
                  value={form.city}
                  onChange={(e) => setField('city', e.target.value)}
                  onBlur={() => markTouched('city')}
                />
                {showError('city') && <span className="error">{errors.city}</span>}
              </div>
              <div className={fieldClass('phone')}>
                <label htmlFor="phone">{t.modal.phone}</label>
                <input
                  id="phone"
                  type="tel"
                  autoComplete="tel"
                  placeholder="300 123 4567"
                  value={form.phone}
                  onChange={(e) => setField('phone', e.target.value)}
                  onBlur={() => markTouched('phone')}
                />
                {showError('phone') && <span className="error">{errors.phone}</span>}
              </div>
            </div>
          </fieldset>

          <button type="submit" className="btn btn-primary btn-block">
            {t.modal.continue}
          </button>
        </form>
      </div>
    </div>
  );
}
