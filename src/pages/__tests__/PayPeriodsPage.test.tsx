import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { emptyOverride } from '../../domain/models';
import { generatePayPeriods } from '../../domain/payPeriodGenerator';
import { PeriodCard } from '../PayPeriodsPage';
import ArchivedPeriodsPage from '../ArchivedPeriodsPage';

const period = generatePayPeriods({
  nextPayday: '2027-01-01',
  frequency: 'MONTHLY',
  paycheckAmountCents: 100000,
  minSpendPerDayCents: 0,
}, [], 1)[0];

function renderCard(today: string, archived = false) {
  return renderToStaticMarkup(
    <PeriodCard
      period={period}
      allPeriods={[period]}
      allBills={[]}
      override={emptyOverride()}
      defaultPaycheckCents={100000}
      creditCards={[]}
      today={today}
      minSpendPerDayCents={0}
      onUpdateOverride={vi.fn()}
      onMoveBill={vi.fn()}
      onUnmoveBill={vi.fn()}
      onCreditCardPaymentProcessed={vi.fn()}
      onCreditCardPaymentRestored={vi.fn()}
      onArchive={archived ? undefined : vi.fn()}
      onUnarchive={archived ? vi.fn() : undefined}
    />,
  );
}

describe('period archive action', () => {
  it.each(['2026-12-01', '2027-01-15', '2027-01-31', '2027-02-01'])(
    'offers archive when today is %s',
    (today) => {
      expect(renderCard(today)).toContain('aria-label="Archive pay period"');
    },
  );

  it('only offers unarchive for an archived period', () => {
    const markup = renderCard('2026-12-01', true);
    expect(markup).not.toContain('aria-label="Archive pay period"');
    expect(markup).toContain('aria-label="Unarchive pay period"');
  });

  it('shows archived periods even when more than 200 pay periods apart', () => {
    const markup = renderToStaticMarkup(
      <ArchivedPeriodsPage
        bills={[]}
        settings={{
          nextPayday: '2027-01-01',
          frequency: 'WEEKLY',
          paycheckAmountCents: 100000,
          minSpendPerDayCents: 0,
        }}
        overrides={{
          '2020-01-01': { ...emptyOverride(), archived: true },
          '2027-01-01': { ...emptyOverride(), archived: true },
        }}
        creditCards={[]}
        onUpdatePeriodOverride={vi.fn()}
        onMoveBill={vi.fn()}
        onUnmoveBill={vi.fn()}
        onCreditCardPaymentProcessed={vi.fn()}
        onCreditCardPaymentRestored={vi.fn()}
        onUnarchivePeriod={vi.fn()}
      />,
    );
    expect(markup).toContain('Jan 1, 2020');
    expect(markup).toContain('Jan 1, 2027');
  });
});
