import { Router, Request, Response } from 'express';
import { DeliveryInfo } from '../models/DeliveryInfo';

const router = Router();

export function validateDeliveryInfo(body: {
  email?: string;
  address?: string;
  city?: string;
  phone?: string;
}): string[] {
  const errors: string[] = [];
  if (!body.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) {
    errors.push('Valid email is required');
  }
  if (!body.address || !body.address.trim()) errors.push('Address is required');
  if (!body.city || !body.city.trim()) errors.push('City is required');
  if (!body.phone || !/^[\d\s()+-]{7,20}$/.test(body.phone)) {
    errors.push('Valid phone is required');
  }
  return errors;
}

/** Creates or updates (by email) the saved delivery info. */
export async function upsertDeliveryInfo(data: {
  email: string;
  address: string;
  city: string;
  phone: string;
}): Promise<DeliveryInfo> {
  const normalized = {
    email: data.email.trim().toLowerCase(),
    address: data.address.trim(),
    city: data.city.trim(),
    phone: data.phone.trim(),
  };
  const existing = await DeliveryInfo.findOne({ where: { email: normalized.email } });
  if (existing) {
    return existing.update(normalized);
  }
  return DeliveryInfo.create(normalized);
}

// GET /api/delivery-info - most recently saved delivery info (or null)
router.get('/', async (_req: Request, res: Response) => {
  try {
    const info = await DeliveryInfo.findOne({ order: [['updatedAt', 'DESC']] });
    res.json(info);
  } catch (error) {
    console.error('Error fetching delivery info:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/delivery-info - save/update delivery info
router.put('/', async (req: Request, res: Response) => {
  try {
    const errors = validateDeliveryInfo(req.body || {});
    if (errors.length > 0) {
      return res.status(400).json({ error: 'Validation failed', details: errors });
    }
    const info = await upsertDeliveryInfo(req.body);
    res.json(info);
  } catch (error) {
    console.error('Error saving delivery info:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
