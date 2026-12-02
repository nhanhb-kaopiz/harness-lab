export type Vehicle = 'motorbike' | 'car'
export type FeeErrorCode = 'INVALID_TIME' | 'INVALID_VEHICLE'

export class FeeError extends Error {
  constructor(public readonly code: FeeErrorCode) {
    super(code)
  }
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const VN_OFFSET = 7 * HOUR

// ISO 8601 bắt buộc có múi giờ (Z hoặc ±hh:mm) — R6
const ISO_WITH_TZ = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/

export function parseTime(value: unknown): number {
  if (typeof value !== 'string' || !ISO_WITH_TZ.test(value)) throw new FeeError('INVALID_TIME')
  const ms = Date.parse(value)
  if (Number.isNaN(ms)) throw new FeeError('INVALID_TIME')
  return ms
}

// R3: giá theo giờ cho một khoảng dài durationMs
function carBlockFee(durationMs: number): number {
  return 25_000 + 10_000 * Math.ceil(Math.max(0, durationMs - 2 * HOUR) / HOUR)
}

// R4: chia khối 24 giờ, mỗi khối tối đa 150.000đ
function carFee(durationMs: number): number {
  let total = 0
  for (let rest = durationMs; rest > 0; rest -= DAY) {
    total += Math.min(150_000, carBlockFee(Math.min(rest, DAY)))
  }
  return total
}

// R2: số mốc 00:00 giờ Việt Nam trong (checkIn, checkOut]
function countVnMidnights(inMs: number, outMs: number): number {
  return Math.floor((outMs + VN_OFFSET) / DAY) - Math.floor((inMs + VN_OFFSET) / DAY)
}

export function calculateFee(vehicle: unknown, checkIn: unknown, checkOut: unknown): number {
  if (vehicle !== 'motorbike' && vehicle !== 'car') throw new FeeError('INVALID_VEHICLE')
  const inMs = parseTime(checkIn)
  const outMs = parseTime(checkOut)
  if (outMs <= inMs) throw new FeeError('INVALID_TIME')

  const duration = outMs - inMs
  if (duration <= 15 * MINUTE) return 0 // R1

  if (vehicle === 'motorbike') return 5_000 + 10_000 * countVnMidnights(inMs, outMs)
  return carFee(duration)
}
