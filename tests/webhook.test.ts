import { createHmac } from 'node:crypto'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'

const SECRET = 'test-secret-gia'
const URL = '/parking/payments/webhook'
const valid = {
  payment_id: 'p1',
  ticket_id: 't1',
  amount: 25000,
  status: 'SUCCESS',
  paid_at: '2026-12-01T10:00:00+07:00',
}
const sign = (raw: string, secret = SECRET) =>
  createHmac('sha256', secret).update(raw).digest('hex')

function send(app: ReturnType<typeof createApp>, body: unknown, signature?: string) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body)
  const req = request(app).post(URL).set('Content-Type', 'application/json')
  req.set('X-Signature', signature ?? sign(raw))
  return req.send(raw)
}

let saved: string | undefined
beforeEach(() => {
  saved = process.env.PAYMENT_WEBHOOK_SECRET
  process.env.PAYMENT_WEBHOOK_SECRET = SECRET
})
afterEach(() => {
  if (saved === undefined) Reflect.deleteProperty(process.env, 'PAYMENT_WEBHOOK_SECRET')
  else process.env.PAYMENT_WEBHOOK_SECRET = saved
})

describe('R7: chữ ký', () => {
  it('R7: thiếu header → 401 INVALID_SIGNATURE', async () => {
    const res = await request(createApp())
      .post(URL)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify(valid))
    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'INVALID_SIGNATURE' })
  })
  it('R7: sai chữ ký → 401 INVALID_SIGNATURE', async () => {
    const res = await send(createApp(), valid, 'abc')
    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'INVALID_SIGNATURE' })
  })
  it('R7: ký bằng secret khác → 401', async () => {
    const res = await send(createApp(), valid, sign(JSON.stringify(valid), 'khac'))
    expect(res.status).toBe(401)
  })
  it('R7: chữ ký tính trên raw body từng byte (có khoảng trắng) → 200', async () => {
    const raw = `{ "payment_id": "p1",  "ticket_id":"t1", "amount": 25000,\n"status":"SUCCESS","paid_at":"2026-12-01T10:00:00+07:00" }`
    const res = await send(createApp(), raw)
    expect(res.status).toBe(200)
  })
  it('R7: server chưa có secret → 401', async () => {
    Reflect.deleteProperty(process.env, 'PAYMENT_WEBHOOK_SECRET')
    const res = await send(createApp(), valid)
    expect(res.status).toBe(401)
    expect(res.body).toEqual({ error: 'INVALID_SIGNATURE' })
  })
  it('R7: kiểm chữ ký trước body → sai chữ ký + body sai vẫn 401', async () => {
    const res = await send(createApp(), { amount: -1 }, 'abc')
    expect(res.status).toBe(401)
  })
})

describe('R8: kiểm body', () => {
  const bad: Array<[string, unknown]> = [
    ['payment_id rỗng', { ...valid, payment_id: '' }],
    ['ticket_id thiếu', { ...valid, ticket_id: undefined }],
    ['amount = 0', { ...valid, amount: 0 }],
    ['amount âm', { ...valid, amount: -5 }],
    ['amount không nguyên', { ...valid, amount: 10.5 }],
    ['amount là chuỗi', { ...valid, amount: '100' }],
    ['status lạ', { ...valid, status: 'PENDING' }],
    ['paid_at không múi giờ', { ...valid, paid_at: '2026-12-01T10:00:00' }],
    ['paid_at không parse được', { ...valid, paid_at: 'hôm qua' }],
    ['body là mảng', []],
  ]
  for (const [name, body] of bad) {
    it(`R8: ${name} → 400 INVALID_PAYLOAD`, async () => {
      const res = await send(createApp(), body)
      expect(res.status).toBe(400)
      expect(res.body).toEqual({ error: 'INVALID_PAYLOAD' })
    })
  }
  it('R8: status FAILED hợp lệ → 200', async () => {
    const res = await send(createApp(), { ...valid, status: 'FAILED' })
    expect(res.status).toBe(200)
  })
})

describe('R9: chống ghi trùng', () => {
  it('R9: lần đầu → duplicate false, lần hai → duplicate true', async () => {
    const app = createApp()
    const r1 = await send(app, valid)
    expect(r1.status).toBe(200)
    expect(r1.body).toEqual({ received: true, duplicate: false })
    const r2 = await send(app, valid)
    expect(r2.body).toEqual({ received: true, duplicate: true })
  })
  it('R9: payment_id khác → không trùng', async () => {
    const app = createApp()
    await send(app, valid)
    const res = await send(app, { ...valid, payment_id: 'p2' })
    expect(res.body).toEqual({ received: true, duplicate: false })
  })
  it('R9: mỗi createApp() là kho mới', async () => {
    await send(createApp(), valid)
    const res = await send(createApp(), valid)
    expect(res.body).toEqual({ received: true, duplicate: false })
  })
})

describe('R10: secret đọc lúc xử lý request', () => {
  it('R10: đổi secret sau createApp() vẫn có hiệu lực', async () => {
    const app = createApp()
    process.env.PAYMENT_WEBHOOK_SECRET = 'secret-moi'
    const raw = JSON.stringify(valid)
    const ok = await send(app, raw, sign(raw, 'secret-moi'))
    expect(ok.status).toBe(200)
    const old = await send(app, raw, sign(raw, SECRET))
    expect(old.status).toBe(401)
  })
})
