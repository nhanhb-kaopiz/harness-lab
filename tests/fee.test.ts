import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'

async function post(body: unknown) {
  return request(createApp()).post('/parking/fee').send(body as object)
}

async function fee(vehicle: string, checkIn: string, checkOut: string) {
  const res = await post({ vehicle, checkIn, checkOut })
  expect(res.status).toBe(200)
  return res.body.fee
}

const T0 = '2026-12-01T03:00:00Z' // 10:00 giờ VN
const plus = (ms: number) => new Date(Date.parse(T0) + ms).toISOString()
const MIN = 60_000
const HOUR = 60 * MIN

describe('R1: miễn phí 15 phút', () => {
  it('R1: xe máy đúng 15 phút → 0đ', async () => {
    expect(await fee('motorbike', T0, plus(15 * MIN))).toBe(0)
  })
  it('R1: ô tô đúng 15 phút → 0đ', async () => {
    expect(await fee('car', T0, plus(15 * MIN))).toBe(0)
  })
  it('R1: xe máy 15 phút 1 giây → 5.000đ', async () => {
    expect(await fee('motorbike', T0, plus(15 * MIN + 1000))).toBe(5_000)
  })
  it('R1: ô tô 15 phút 1 giây → 25.000đ', async () => {
    expect(await fee('car', T0, plus(15 * MIN + 1000))).toBe(25_000)
  })
})

describe('R2: xe máy', () => {
  it('R2: xe máy gửi 10 giờ không qua đêm → 5.000đ', async () => {
    expect(await fee('motorbike', T0, plus(10 * HOUR))).toBe(5_000)
  })
  it('R2: xe máy vào đúng 00:00 → mốc đó không tính → 5.000đ', async () => {
    expect(await fee('motorbike', '2026-12-01T17:00:00Z', '2026-12-02T03:00:00Z')).toBe(5_000)
  })
  it('R2: xe máy ra đúng 00:00 → mốc đó có tính → 15.000đ', async () => {
    expect(await fee('motorbike', '2026-12-01T10:00:00Z', '2026-12-01T17:00:00Z')).toBe(15_000)
  })
  it('R2: xe máy qua 3 đêm → 35.000đ', async () => {
    expect(await fee('motorbike', '2026-12-01T03:00:00Z', '2026-12-04T03:00:00Z')).toBe(35_000)
  })
})

describe('R3: ô tô theo giờ', () => {
  it('R3: ô tô gửi 1 giờ → 25.000đ', async () => {
    expect(await fee('car', T0, plus(HOUR))).toBe(25_000)
  })
  it('R3: ô tô gửi 2 giờ → 25.000đ', async () => {
    expect(await fee('car', T0, plus(2 * HOUR))).toBe(25_000)
  })
  it('R3: ô tô gửi 2 giờ 1 phút → 35.000đ', async () => {
    expect(await fee('car', T0, plus(2 * HOUR + MIN))).toBe(35_000)
  })
  it('R3: ô tô gửi 5 giờ 30 phút → 65.000đ', async () => {
    expect(await fee('car', T0, plus(5 * HOUR + 30 * MIN))).toBe(65_000)
  })
})

describe('R4: ô tô gửi dài', () => {
  it('R4: ô tô gửi 15 giờ → trần 150.000đ', async () => {
    expect(await fee('car', T0, plus(15 * HOUR))).toBe(150_000)
  })
  it('R4: ô tô gửi 24 giờ → 150.000đ', async () => {
    expect(await fee('car', T0, plus(24 * HOUR))).toBe(150_000)
  })
  it('R4: ô tô gửi 24 giờ 5 phút → 175.000đ', async () => {
    expect(await fee('car', T0, plus(24 * HOUR + 5 * MIN))).toBe(175_000)
  })
  it('R4: ô tô gửi 30 giờ → 215.000đ', async () => {
    expect(await fee('car', T0, plus(30 * HOUR))).toBe(215_000)
  })
})

describe('R5: múi giờ', () => {
  it('R5: xe máy 16:30Z → 17:30Z qua 1 đêm giờ VN → 15.000đ', async () => {
    expect(await fee('motorbike', '2026-12-01T16:30:00Z', '2026-12-01T17:30:00Z')).toBe(15_000)
  })
  it('R5: xe máy 23:30Z → 00:30Z không qua đêm giờ VN → 5.000đ', async () => {
    expect(await fee('motorbike', '2026-12-01T23:30:00Z', '2026-12-02T00:30:00Z')).toBe(5_000)
  })
  it('R5: offset +09:00 được đổi về giờ VN → 15.000đ', async () => {
    // 2026-12-02T01:30+09:00 = 2026-12-01T16:30Z = 23:30 VN; ra 00:30 VN
    expect(await fee('motorbike', '2026-12-02T01:30:00+09:00', '2026-12-02T02:30:00+09:00')).toBe(15_000)
  })
})

describe('R6: kiểm tra đầu vào', () => {
  const ok = { vehicle: 'car', checkIn: T0, checkOut: plus(HOUR) }

  it('R6: vehicle sai → INVALID_VEHICLE', async () => {
    const res = await post({ ...ok, vehicle: 'truck' })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_VEHICLE' })
  })
  it('R6: thiếu vehicle → INVALID_VEHICLE', async () => {
    const res = await post({ checkIn: ok.checkIn, checkOut: ok.checkOut })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_VEHICLE' })
  })
  it('R6: thiếu checkIn → INVALID_TIME', async () => {
    const res = await post({ vehicle: 'car', checkOut: ok.checkOut })
    expect(res.body).toEqual({ error: 'INVALID_TIME' })
    expect(res.status).toBe(400)
  })
  it('R6: checkOut không phải chuỗi → INVALID_TIME', async () => {
    const res = await post({ ...ok, checkOut: 123 })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_TIME' })
  })
  it('R6: không parse được → INVALID_TIME', async () => {
    const res = await post({ ...ok, checkIn: 'hôm qua' })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_TIME' })
  })
  it('R6: không có múi giờ → INVALID_TIME', async () => {
    const res = await post({ ...ok, checkIn: '2026-12-01T10:00:00' })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_TIME' })
  })
  it('R6: checkOut bằng checkIn → INVALID_TIME', async () => {
    const res = await post({ ...ok, checkOut: ok.checkIn })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_TIME' })
  })
  it('R6: checkOut trước checkIn → INVALID_TIME', async () => {
    const res = await post({ ...ok, checkIn: ok.checkOut, checkOut: ok.checkIn })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_TIME' })
  })
  it('R6: sai cả loại xe lẫn thời gian → INVALID_VEHICLE', async () => {
    const res = await post({ vehicle: 'truck', checkIn: 'x', checkOut: 'y' })
    expect(res.status).toBe(400)
    expect(res.body).toEqual({ error: 'INVALID_VEHICLE' })
  })
})
