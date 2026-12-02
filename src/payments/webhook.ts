import { createHmac, timingSafeEqual } from 'node:crypto'
import type { PaymentWebhookRequest } from '../../contracts/api'

/** R7: so khớp chữ ký HMAC-SHA256 (hex thường) của raw body. Secret đọc lúc gọi (R10). */
export function verifySignature(
  rawBody: Buffer,
  signature: string | undefined,
  secret: string | undefined,
): boolean {
  if (!secret || typeof signature !== 'string') return false
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex')
  const a = Buffer.from(signature)
  const b = Buffer.from(expected)
  return a.length === b.length && timingSafeEqual(a, b)
}

const ISO_WITH_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0
}

/** R8: kiểm body theo PaymentWebhookRequest. Trả null nếu sai. */
export function parsePayload(value: unknown): PaymentWebhookRequest | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const v = value as Record<string, unknown>
  if (!isNonEmptyString(v.payment_id) || !isNonEmptyString(v.ticket_id)) return null
  if (typeof v.amount !== 'number' || !Number.isInteger(v.amount) || v.amount <= 0) return null
  if (v.status !== 'SUCCESS' && v.status !== 'FAILED') return null
  if (
    typeof v.paid_at !== 'string' ||
    !ISO_WITH_TZ.test(v.paid_at) ||
    Number.isNaN(Date.parse(v.paid_at))
  ) {
    return null
  }
  return {
    payment_id: v.payment_id,
    ticket_id: v.ticket_id,
    amount: v.amount,
    status: v.status,
    paid_at: v.paid_at,
  }
}

/** R9: kho trong bộ nhớ. Trả true nếu là lần đầu thấy payment_id. */
export function createPaymentStore() {
  const payments = new Map<string, PaymentWebhookRequest>()
  return {
    record(p: PaymentWebhookRequest): boolean {
      if (payments.has(p.payment_id)) return false
      payments.set(p.payment_id, p)
      return true
    },
  }
}
