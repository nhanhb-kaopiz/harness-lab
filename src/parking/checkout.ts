import { calculateFee, FeeError, parseTime } from './fee'

export type CheckoutErrorCode = 'INVALID_VOUCHER' | 'VOUCHER_EXPIRED' | 'VOUCHER_NOT_APPLICABLE'

export class CheckoutError extends Error {
  constructor(public readonly code: CheckoutErrorCode) {
    super(code)
  }
}

export interface CheckoutResult {
  originalFee: number
  discount: number
  fee: number
}

// R15: hết hạn từ 2027-01-01T00:00:00+07:00 (checkOut xét theo mốc tuyệt đối, tương đương giờ VN - R5)
const VOUCHER_EXPIRES_AT = Date.parse('2027-01-01T00:00:00+07:00')

// R12: không phân biệt hoa thường, bỏ khoảng trắng đầu/cuối
function normalizeVoucher(voucher: unknown): 'GIAM15' | 'OTO25K' | null {
  if (typeof voucher !== 'string') return null
  const code = voucher.trim().toUpperCase()
  return code === 'GIAM15' || code === 'OTO25K' ? code : null
}

export function calculateCheckout(
  vehicle: unknown,
  checkIn: unknown,
  checkOut: unknown,
  voucher?: unknown,
): CheckoutResult {
  // R11, R16: INVALID_VEHICLE → INVALID_TIME (do calculateFee ném)
  const originalFee = calculateFee(vehicle, checkIn, checkOut)

  if (voucher === undefined) return { originalFee, discount: 0, fee: originalFee }

  const code = normalizeVoucher(voucher)
  if (!code) throw new CheckoutError('INVALID_VOUCHER') // R12
  if (parseTime(checkOut) >= VOUCHER_EXPIRES_AT) throw new CheckoutError('VOUCHER_EXPIRED') // R15
  if (code === 'OTO25K' && vehicle !== 'car') throw new CheckoutError('VOUCHER_NOT_APPLICABLE') // R14

  let discount: number
  if (code === 'GIAM15') {
    discount = Math.min(30_000, Math.floor((originalFee * 0.15) / 1_000) * 1_000) // R13
  } else {
    discount = Math.min(25_000, originalFee) // R14
  }
  return { originalFee, discount, fee: originalFee - discount }
}

export { FeeError }
