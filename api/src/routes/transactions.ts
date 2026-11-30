import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { sequelize } from '../db';
import { fees } from '../config';
import { Product } from '../models/Product';
import { Transaction, TransactionStatus } from '../models/Transaction';
import { Delivery } from '../models/Delivery';
import { luhnCheck, detectCardBrand, isValidExpiry } from '../cardUtils';
import { processPayment, CardInput, WompiPaymentResult } from '../services/wompi';
import { upsertDeliveryInfo, validateDeliveryInfo } from './deliveryInfo';

const router = Router();

interface CreateTransactionBody {
  productId: number;
  quantity: number;
  card: CardInput;
  customer: { email: string };
  delivery: { address: string; city: string; phone: string };
}

class HttpError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

function normalizeCard(card: Partial<CardInput> | undefined): CardInput {
  return {
    number: (card?.number || '').replace(/\D/g, ''),
    holder: (card?.holder || '').trim(),
    expiry: (card?.expiry || '').trim(),
    cvc: (card?.cvc || '').trim(),
  };
}

function validateCard(card: CardInput): string[] {
  const errors: string[] = [];
  if (!luhnCheck(card.number)) errors.push('Invalid card number');
  else if (detectCardBrand(card.number) === 'UNKNOWN') {
    errors.push('Only VISA and MasterCard are accepted');
  }
  if (!card.holder) errors.push('Card holder is required');
  if (!isValidExpiry(card.expiry)) errors.push('Invalid or expired card (MM/YY)');
  if (!/^\d{3,4}$/.test(card.cvc)) errors.push('Invalid CVC');
  return errors;
}

function serializeTransaction(tx: Transaction) {
  return {
    id: tx.id,
    reference: tx.reference,
    status: tx.status,
    statusMessage: tx.statusMessage,
    productId: tx.productId,
    quantity: tx.quantity,
    productAmount: tx.productAmount,
    baseFee: tx.baseFee,
    deliveryFee: tx.deliveryFee,
    total: tx.total,
    cardBrand: tx.cardBrand,
    cardLastFour: tx.cardLastFour,
    customerEmail: tx.customerEmail,
    deliveryAddress: tx.deliveryAddress,
    deliveryCity: tx.deliveryCity,
    createdAt: tx.createdAt,
    updatedAt: tx.updatedAt,
  };
}

function handleError(res: Response, error: unknown, context: string) {
  const statusCode = error instanceof HttpError ? error.statusCode : 500;
  if (statusCode === 500) console.error(`${context}:`, error);
  res.status(statusCode).json({
    error: statusCode === 500 ? 'Internal server error' : (error as Error).message,
  });
}

// POST /api/transactions — create a transaction in PENDING and return its number
router.post('/', async (req: Request, res: Response) => {
  try {
    const body = (req.body || {}) as CreateTransactionBody;
    const quantity = Number(body.quantity) || 0;
    const card = normalizeCard(body.card);
    const email = body.customer?.email || '';
    const delivery = body.delivery || ({} as CreateTransactionBody['delivery']);

    const errors: string[] = [];
    if (!body.productId) errors.push('productId is required');
    if (!Number.isInteger(quantity) || quantity < 1) errors.push('quantity must be at least 1');
    errors.push(...validateCard(card));
    errors.push(...validateDeliveryInfo({ email, ...delivery }));
    if (errors.length > 0) {
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }

    const product = await Product.findByPk(body.productId);
    if (!product) throw new HttpError(404, 'Product not found');
    if (product.stock < quantity) {
      throw new HttpError(409, `Insufficient stock: only ${product.stock} unit(s) available`);
    }

    const productAmount = product.price * quantity;
    const tx = await Transaction.create({
      reference: `TX-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      status: 'PENDING',
      productId: product.id,
      quantity,
      productAmount,
      baseFee: fees.baseFee,
      deliveryFee: fees.deliveryFee,
      total: productAmount + fees.baseFee + fees.deliveryFee,
      cardBrand: detectCardBrand(card.number),
      cardLastFour: card.number.slice(-4),
      cardHolder: card.holder,
      customerEmail: email.trim().toLowerCase(),
      deliveryAddress: delivery.address.trim(),
      deliveryCity: delivery.city.trim(),
      deliveryPhone: delivery.phone.trim(),
    });

    res.status(201).json(serializeTransaction(tx));
  } catch (error) {
    handleError(res, error, 'Create transaction error');
  }
});

// POST /api/transactions/:id/pay — pay with Wompi, update the transaction,
// assign the delivery and update the product stock
router.post('/:id/pay', async (req: Request, res: Response) => {
  try {
    const tx = await Transaction.findByPk(req.params.id);
    if (!tx) throw new HttpError(404, 'Transaction not found');
    if (tx.status !== 'PENDING') throw new HttpError(409, `Transaction already ${tx.status}`);

    const card = normalizeCard(req.body?.card);
    const cardErrors = validateCard(card);
    if (cardErrors.length > 0) {
      return res.status(400).json({ error: 'Validation failed', details: cardErrors });
    }
    if (card.number.slice(-4) !== tx.cardLastFour) {
      throw new HttpError(400, 'Card does not match the transaction');
    }

    // 1. Call Wompi (card data is never stored)
    let payment: Omit<WompiPaymentResult, 'wompiTransactionId'> & {
      wompiTransactionId: string | null;
    };
    try {
      payment = await processPayment({
        reference: tx.reference,
        amountInCents: Math.round(tx.total * 100),
        customerEmail: tx.customerEmail,
        card,
      });
    } catch (paymentError) {
      console.error('Wompi error:', paymentError);
      payment = {
        wompiTransactionId: null,
        status: 'ERROR',
        statusMessage: 'No fue posible procesar el pago con Wompi',
      };
    }

    // 2. Update transaction, assign delivery and update stock atomically
    const product = await sequelize.transaction(async (t) => {
      await tx.reload({ transaction: t, lock: t.LOCK.UPDATE });
      if (tx.status !== 'PENDING') throw new HttpError(409, `Transaction already ${tx.status}`);

      const locked = await Product.findByPk(tx.productId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!locked) throw new HttpError(404, 'Product not found');

      let status: TransactionStatus = payment.status === 'PENDING' ? 'ERROR' : payment.status;
      let statusMessage =
        payment.status === 'PENDING' ? 'El pago sigue pendiente en Wompi' : payment.statusMessage;

      if (status === 'APPROVED') {
        if (locked.stock < tx.quantity) {
          status = 'ERROR';
          statusMessage = 'Pago aprobado pero sin stock disponible; se gestionará el reembolso';
        } else {
          locked.stock -= tx.quantity;
          await locked.save({ transaction: t });
          await Delivery.create(
            {
              transactionId: tx.id,
              productId: locked.id,
              quantity: tx.quantity,
              customerEmail: tx.customerEmail,
              address: tx.deliveryAddress,
              city: tx.deliveryCity,
              phone: tx.deliveryPhone,
            },
            { transaction: t }
          );
        }
      }

      await tx.update(
        { status, statusMessage, wompiTransactionId: payment.wompiTransactionId },
        { transaction: t }
      );
      return locked;
    });

    if ((tx.status as TransactionStatus) === 'APPROVED') {
      try {
        await upsertDeliveryInfo({
          email: tx.customerEmail,
          address: tx.deliveryAddress,
          city: tx.deliveryCity,
          phone: tx.deliveryPhone,
        });
      } catch (saveError) {
        console.error('Could not save delivery info:', saveError);
      }
    }

    res.json({
      transaction: serializeTransaction(tx),
      product: { id: product.id, stock: product.stock },
    });
  } catch (error) {
    handleError(res, error, 'Pay transaction error');
  }
});

// GET /api/transactions/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const tx = await Transaction.findByPk(req.params.id);
    if (!tx) throw new HttpError(404, 'Transaction not found');
    res.json(serializeTransaction(tx));
  } catch (error) {
    handleError(res, error, 'Get transaction error');
  }
});

export default router;
