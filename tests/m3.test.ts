import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app'

async function checkout(body: Record<string, unknown>) {
  return request(createApp()).post('/parking/checkout').send(body)
}

const ok = (originalFee: number, discount: number, fee: number) => ({ originalFee, discount, fee })
const err = (error: string) => ({ error })

describe('M3: POST /parking/checkout', () => {
  it('R11: ô tô 5 giờ 30 phút, không gửi voucher → 65.000đ, không giảm', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T13:30:00+07:00',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(65_000, 0, 65_000))
  })

  it('R13: ô tô 65.000đ + GIAM15 → giảm 9.000đ (làm tròn xuống 1.000đ)', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T13:30:00+07:00',
      voucher: 'GIAM15',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(65_000, 9_000, 56_000))
  })

  it('R13: xe máy 5.000đ + GIAM15 → 15% = 750 làm tròn xuống 0đ', async () => {
    const res = await checkout({
      vehicle: 'motorbike',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T20:00:00+07:00',
      voucher: 'GIAM15',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(5_000, 0, 5_000))
  })

  it('R13, R2: xe máy qua 3 đêm 35.000đ + GIAM15 → giảm 5.000đ', async () => {
    const res = await checkout({
      vehicle: 'motorbike',
      checkIn: '2026-12-01T18:00:00+07:00',
      checkOut: '2026-12-04T07:00:00+07:00',
      voucher: 'GIAM15',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(35_000, 5_000, 30_000))
  })

  it('R13, R12, R4: ô tô 215.000đ + "giam15" (chữ thường) → giảm trần 30.000đ', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-02T14:00:00+07:00',
      voucher: 'giam15',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(215_000, 30_000, 185_000))
  })

  it('R13, R12: ô tô 35.000đ + " GIAM15 " (thừa khoảng trắng) → giảm 5.000đ', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T10:01:00+07:00',
      voucher: ' GIAM15 ',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(35_000, 5_000, 30_000))
  })

  it('R14: ô tô 25.000đ + OTO25K → giảm 25.000đ, phí 0đ', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T08:16:00+07:00',
      voucher: 'OTO25K',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(25_000, 25_000, 0))
  })

  it('R16, R1: gửi đúng 15 phút + OTO25K → phí gốc 0đ, discount 0, vẫn 200', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T08:15:00+07:00',
      voucher: 'OTO25K',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(0, 0, 0))
  })

  it('R14, R4: ô tô 175.000đ + OTO25K → giảm 25.000đ', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-02T08:05:00+07:00',
      voucher: 'OTO25K',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(175_000, 25_000, 150_000))
  })

  it('R14: xe máy dùng OTO25K → VOUCHER_NOT_APPLICABLE', async () => {
    const res = await checkout({
      vehicle: 'motorbike',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T20:00:00+07:00',
      voucher: 'OTO25K',
    })
    expect(res.status).toBe(400)
    expect(res.body).toEqual(err('VOUCHER_NOT_APPLICABLE'))
  })

  it('R12: mã GIAM50 không có trong danh sách → INVALID_VOUCHER', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T13:30:00+07:00',
      voucher: 'GIAM50',
    })
    expect(res.status).toBe(400)
    expect(res.body).toEqual(err('INVALID_VOUCHER'))
  })

  it('R12: voucher chuỗi rỗng → INVALID_VOUCHER', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T13:30:00+07:00',
      voucher: '',
    })
    expect(res.status).toBe(400)
    expect(res.body).toEqual(err('INVALID_VOUCHER'))
  })

  it('R15, R5: checkOut 16:59:59Z (23:59:59 VN ngày 31/12) vẫn dùng được GIAM15', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-31T20:00:00+07:00',
      checkOut: '2026-12-31T16:59:59Z',
      voucher: 'GIAM15',
    })
    expect(res.status).toBe(200)
    expect(res.body).toEqual(ok(45_000, 6_000, 39_000))
  })

  it('R15, R5: checkOut 17:00:00Z (00:00 VN ngày 1/1/2027) → VOUCHER_EXPIRED', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-31T20:00:00+07:00',
      checkOut: '2026-12-31T17:00:00Z',
      voucher: 'GIAM15',
    })
    expect(res.status).toBe(400)
    expect(res.body).toEqual(err('VOUCHER_EXPIRED'))
  })

  it('R16: xe máy + OTO25K hết hạn → VOUCHER_EXPIRED trước VOUCHER_NOT_APPLICABLE', async () => {
    const res = await checkout({
      vehicle: 'motorbike',
      checkIn: '2026-12-31T20:00:00+07:00',
      checkOut: '2027-01-01T08:00:00+07:00',
      voucher: 'OTO25K',
    })
    expect(res.status).toBe(400)
    expect(res.body).toEqual(err('VOUCHER_EXPIRED'))
  })

  it('R16: vehicle sai + voucher sai → INVALID_VEHICLE trước INVALID_VOUCHER', async () => {
    const res = await checkout({
      vehicle: 'truck',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: '2026-12-01T13:30:00+07:00',
      voucher: 'GIAM50',
    })
    expect(res.status).toBe(400)
    expect(res.body).toEqual(err('INVALID_VEHICLE'))
  })

  it('R16: checkOut không parse được + voucher sai → INVALID_TIME trước INVALID_VOUCHER', async () => {
    const res = await checkout({
      vehicle: 'car',
      checkIn: '2026-12-01T08:00:00+07:00',
      checkOut: 'abc',
      voucher: 'GIAM50',
    })
    expect(res.status).toBe(400)
    expect(res.body).toEqual(err('INVALID_TIME'))
  })
})
