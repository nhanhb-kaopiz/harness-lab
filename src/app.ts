import express from 'express'
import { calculateFee, FeeError } from './parking/fee'

export function createApp(): express.Express {
  const app = express()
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

  return app
}
