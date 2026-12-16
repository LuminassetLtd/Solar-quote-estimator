export interface FinanceExample {
  years: number;
  apr: number;
  monthlyPounds: number;
  totalRepaidPounds: number;
}

/**
 * Standard amortising monthly payment. A zero rate splits the balance evenly.
 * Figures are rounded to the nearest pound so they read as examples, not a quote.
 */
export function illustrativeMonthlyPayment(
  principalPounds: number,
  apr: number,
  years: number,
): FinanceExample {
  const safeYears = Math.max(0, years);
  const months = safeYears * 12;
  if (principalPounds <= 0 || months === 0) {
    return { years: safeYears, apr, monthlyPounds: 0, totalRepaidPounds: 0 };
  }
  const monthlyRate = apr / 12;
  const raw =
    monthlyRate === 0
      ? principalPounds / months
      : (principalPounds * monthlyRate) / (1 - (1 + monthlyRate) ** -months);
  const monthlyPounds = Math.round(raw);
  return {
    years: safeYears,
    apr,
    monthlyPounds,
    totalRepaidPounds: monthlyPounds * months,
  };
}
