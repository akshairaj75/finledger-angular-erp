
export interface LineCalculationResult {
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  taxAmount: number;
  lineTotal: number;
}

export interface InvoiceCalculationSummary {
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
}

export class LineTotalsCalculator {
  /**
   * Exact decimal HALF_UP rounding to 2 decimal places (matches backend BigDecimal HALF_UP),
   * avoiding IEEE-754 binary float errors such as Math.round(1.005 * 100) / 100 === 1.
   */
  static roundHalfUp2(value: number): number {
    if (!Number.isFinite(value)) return 0;
    const sign = value < 0 ? -1 : 1;
    const abs = Math.abs(value);
    return sign * Number(Math.round(Number(abs + 'e2')) + 'e-2');
  }

  /**
   * Calculates amounts for a single invoice line.
   */
  static calculateLine(
    quantity: number,
    unitPrice: number,
    discountPct: number = 0,
    taxRatePct: number = 0
  ): LineCalculationResult {
    const qty = Math.max(0, Number(quantity) || 0);
    const price = Math.max(0, Number(unitPrice) || 0);
    const discPct = Math.max(0, Math.min(100, Number(discountPct) || 0));
    const taxPct = Math.max(0, Number(taxRatePct) || 0);

    const grossAmount = this.roundHalfUp2(qty * price);
    const discountAmount = this.roundHalfUp2(grossAmount * (discPct / 100));
    const netAmount = this.roundHalfUp2(grossAmount - discountAmount);
    const taxAmount = this.roundHalfUp2(netAmount * (taxPct / 100));
    const lineTotal = this.roundHalfUp2(netAmount + taxAmount);

    return {
      grossAmount,
      discountAmount,
      netAmount,
      taxAmount,
      lineTotal
    };
  }

  /**
   * Computes totals across all lines.
   */
  static calculateInvoiceTotals(
    lines: Array<{
      quantity: number;
      unitPrice: number;
      discountPct?: number;
      taxRatePct?: number;
    }>
  ): InvoiceCalculationSummary {
    let subtotal = 0;
    let discountTotal = 0;
    let taxTotal = 0;
    let total = 0;

    for (const line of lines) {
      const res = this.calculateLine(
        line.quantity,
        line.unitPrice,
        line.discountPct,
        line.taxRatePct
      );
      subtotal += res.netAmount;
      discountTotal += res.discountAmount;
      taxTotal += res.taxAmount;
      total += res.lineTotal;
    }

    return {
      subtotal: this.roundHalfUp2(subtotal),
      discountTotal: this.roundHalfUp2(discountTotal),
      taxTotal: this.roundHalfUp2(taxTotal),
      total: this.roundHalfUp2(total)
    };
  }
}
