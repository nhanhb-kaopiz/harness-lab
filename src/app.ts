import express from 'express'
import { calculateFee, FeeError } from './parking/fee'
import { calculateCheckout, CheckoutError } from './parking/checkout'
import { createPaymentStore, parsePayload, verifySignature } from './payments/webhook'
import { statsRouter } from './stats/peak'

export function createApp(): express.Express {
  const app = express()
  const payments = createPaymentStore()

  // Webhook cần raw body nguyên văn để kiểm chữ ký, nên đăng ký trước express.json()
  app.post('/parking/payments/webhook', express.raw({ type: () => true, limit: '1mb' }), (req, res) => {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0)
    // R7/R10: đọc secret lúc xử lý request; kiểm chữ ký trước khi kiểm body
    if (!verifySignature(raw, req.header('X-Signature'), process.env.PAYMENT_WEBHOOK_SECRET)) {
      res.status(401).json({ error: 'INVALID_SIGNATURE' })
      return
    }
    let json: unknown
    try {
      json = JSON.parse(raw.toString('utf8'))
    } catch {
      res.status(400).json({ error: 'INVALID_PAYLOAD' })
      return
    }
    const payload = parsePayload(json)
    if (!payload) {
      res.status(400).json({ error: 'INVALID_PAYLOAD' })
      return
    }
    res.json({ received: true, duplicate: !payments.record(payload) })
  })

  app.use(express.json())

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' })
  })

  app.post('/parking/fee', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    try {
      res.json({ fee: calculateFee(body.vehicle, body.checkIn, body.checkOut) })
    } catch (e) {
      if (e instanceof FeeError) {
        res.status(400).json({ error: e.code })
        return
      }
      throw e
    }
  })

  app.post('/parking/checkout', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    try {
      res.json(calculateCheckout(body.vehicle, body.checkIn, body.checkOut, body.voucher))
    } catch (e) {
      if (e instanceof FeeError || e instanceof CheckoutError) {
        res.status(400).json({ error: e.code })
        return
      }
      throw e
    }
  })

  app.use(statsRouter)

  return app
}
