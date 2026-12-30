const comparisonFormatter = Intl.NumberFormat('en-GB', {
  signDisplay: 'exceptZero',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function spendingComparison(delta: number, previousPeriods: number) {
  if (!previousPeriods) {
    return { label: 'No previous periods to compare', tone: 'neutral' } as const;
  }
  const parts = comparisonFormatter.formatToParts(delta);
  const signedDelta = parts.map(part => part.value).join('');
  if (parts.some(part => part.type === 'plusSign')) {
    return { label: '↑ Above average', tone: 'outflow', signedDelta } as const;
  }
  if (parts.some(part => part.type === 'minusSign')) {
    return { label: '↓ Below average', tone: 'receivable', signedDelta } as const;
  }
  return { label: 'In line with average', tone: 'neutral' } as const;
}
