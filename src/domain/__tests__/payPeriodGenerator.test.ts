import { describe, it, expect } from 'vitest';
import { generatePayPeriods, generatePayPeriodsForNextTwoYears } from '../payPeriodGenerator';
import type { Bill, PaySettings, PeriodOverrides } from '../models';

function makeSettings(
  nextPayday: string,
  frequency: PaySettings['frequency'],
  paycheckCents = 300000,
  minSpendPerDayCents = 0
): PaySettings {
  return { paycheckAmountCents: paycheckCents, frequency, nextPayday, minSpendPerDayCents };
}

describe('generatePayPeriods', () => {
  it('weekly 3 periods from 2024-01-01', () => {
    const periods = generatePayPeriods(makeSettings('2024-01-01', 'WEEKLY'), [], 3);
    expect(periods).toHaveLength(3);
    expect(periods[0].startDate).toBe('2024-01-01');
    expect(periods[0].endDate).toBe('2024-01-07');
    expect(periods[1].startDate).toBe('2024-01-08');
    expect(periods[1].endDate).toBe('2024-01-14');
    expect(periods[2].startDate).toBe('2024-01-15');
    expect(periods[2].endDate).toBe('2024-01-21');
  });

  describe('generatePayPeriodsForNextTwoYears', () => {
    it.each(['WEEKLY', 'BIWEEKLY', 'SEMI_MONTHLY', 'MONTHLY'] as const)(
      'covers the rolling horizon for %s paydays while retaining earlier periods',
      (frequency) => {
        const settings = makeSettings('2025-01-15', frequency);
        const bills: Bill[] = [{ id: 1, name: 'Rent', dayOfMonth: 20, amountCents: 100000 }];
        const periods = generatePayPeriodsForNextTwoYears(settings, bills, '2026-12-22');
        expect(periods[0].startDate).toBe('2025-01-15');
        expect(periods[periods.length - 1].startDate < '2028-12-22').toBe(true);
        expect(periods[periods.length - 1].endDate >= '2028-12-21').toBe(true);
        expect(periods.flatMap((p) => p.bills).some((b) => b.dueDate === '2028-12-20')).toBe(true);

        const later = generatePayPeriodsForNextTwoYears(settings, bills, '2027-03-22');
        expect(later[later.length - 1].endDate >= '2029-03-21').toBe(true);
        expect(later.length).toBeGreaterThan(periods.length);
      },
    );

    it('uses a clamped leap-day anniversary and preserves future overrides', () => {
      const overrides: PeriodOverrides = {
        '2026-02-01': { oneTimeBills: [], movedInBills: [], movedOutBillIds: [], billPaymentStatuses: {}, paycheckAmountCents: 12345 },
      };
      const periods = generatePayPeriodsForNextTwoYears(
        makeSettings('2024-02-01', 'MONTHLY'), [], '2024-02-29', overrides,
      );
      expect(periods[periods.length - 1].startDate).toBe('2026-02-01');
      expect(periods[periods.length - 1].endDate).toBe('2026-02-28');
      expect(periods[periods.length - 1].paycheckAmountCents).toBe(12345);
    });

    it('retains the first period when the configured payday is beyond the horizon', () => {
      const periods = generatePayPeriodsForNextTwoYears(
        makeSettings('2030-01-01', 'MONTHLY'), [], '2026-12-22',
      );
      expect(periods).toHaveLength(1);
      expect(periods[0].startDate).toBe('2030-01-01');
    });
  });

  it('biweekly 3 periods from 2024-01-01', () => {
    const periods = generatePayPeriods(makeSettings('2024-01-01', 'BIWEEKLY'), [], 3);
    expect(periods).toHaveLength(3);
    expect(periods[0].startDate).toBe('2024-01-01');
    expect(periods[0].endDate).toBe('2024-01-14');
    expect(periods[1].startDate).toBe('2024-01-15');
    expect(periods[1].endDate).toBe('2024-01-28');
    expect(periods[2].startDate).toBe('2024-01-29');
    expect(periods[2].endDate).toBe('2024-02-11');
  });

  it('semi-monthly 4 periods from 2024-01-15', () => {
    const periods = generatePayPeriods(makeSettings('2024-01-15', 'SEMI_MONTHLY'), [], 4);
    expect(periods).toHaveLength(4);
    expect(periods[0].startDate).toBe('2024-01-15');
    expect(periods[0].endDate).toBe('2024-01-29');
    expect(periods[1].startDate).toBe('2024-01-30');
    expect(periods[1].endDate).toBe('2024-02-14');
    expect(periods[2].startDate).toBe('2024-02-15');
    expect(periods[2].endDate).toBe('2024-02-29');
    expect(periods[3].startDate).toBe('2024-03-01');
    expect(periods[3].endDate).toBe('2024-03-14');
  });

  it('monthly 3 periods from 2024-01-31', () => {
    const periods = generatePayPeriods(makeSettings('2024-01-31', 'MONTHLY'), [], 3);
    expect(periods).toHaveLength(3);
    expect(periods[0].startDate).toBe('2024-01-31');
    expect(periods[1].startDate).toBe('2024-03-02');
    expect(periods[2].startDate).toBe('2024-04-02');
  });

  it('processed bills are excluded from billsTotalCents and remainingCents', () => {
    const bills: Bill[] = [
      { id: 1, name: 'Rent', dayOfMonth: 5, amountCents: 100000 },
      { id: 2, name: 'Electric', dayOfMonth: 10, amountCents: 5000 },
    ];
    const settings = makeSettings('2024-01-01', 'MONTHLY', 200000);
    // Mark bill 1 (Rent) as processed
    const overrides: PeriodOverrides = {
      '2024-01-01': {
        oneTimeBills: [],
        movedInBills: [],
        movedOutBillIds: [],
        billPaymentStatuses: { '1': 'processed' },
      },
    };
    const periods = generatePayPeriods(settings, bills, 1, overrides);
    // Only Electric ($50) should be counted; Rent ($1000) is excluded
    expect(periods[0].billsTotalCents).toBe(5000);
    expect(periods[0].remainingCents).toBe(200000 - 5000);
  });

  it('submitted bills are still included in billsTotalCents', () => {
    const bills: Bill[] = [
      { id: 1, name: 'Rent', dayOfMonth: 5, amountCents: 100000 },
    ];
    const settings = makeSettings('2024-01-01', 'MONTHLY', 200000);
    const overrides: PeriodOverrides = {
      '2024-01-01': {
        oneTimeBills: [],
        movedInBills: [],
        movedOutBillIds: [],
        billPaymentStatuses: { '1': 'submitted' },
      },
    };
    const periods = generatePayPeriods(settings, bills, 1, overrides);
    expect(periods[0].billsTotalCents).toBe(100000);
    expect(periods[0].remainingCents).toBe(100000);
  });

  it('processed one-time bills are excluded from billsTotalCents', () => {
    const settings = makeSettings('2024-01-01', 'MONTHLY', 200000);
    const overrides: PeriodOverrides = {
      '2024-01-01': {
        oneTimeBills: [
          { id: 'ot-abc', name: 'Car repair', amountCents: 30000, dueDate: '2024-01-15' },
        ],
        movedInBills: [],
        movedOutBillIds: [],
        billPaymentStatuses: { 'ot-abc': 'processed' },
      },
    };
    const periods = generatePayPeriods(settings, [], 1, overrides);
    expect(periods[0].billsTotalCents).toBe(0);
    expect(periods[0].remainingCents).toBe(200000);
  });

  it('surplus is zero when minSpendPerDayCents is 0', () => {
    // Paycheck $3000, no bills, 31-day month → spendingPerDayRaw = floor(300000/31) = 9677
    const settings = makeSettings('2024-01-01', 'MONTHLY', 300000, 0);
    const periods = generatePayPeriods(settings, [], 1);
    expect(periods[0].hasSurplus).toBe(false);
    expect(periods[0].surplusCents).toBe(0);
    expect(periods[0].displayedSpendingPerDay).toBe(periods[0].spendingPerDayRaw);
  });

  it('surplus is computed when minSpendPerDayCents is below spendingPerDayRaw', () => {
    // Paycheck $3100, no bills, 31-day period (MONTHLY from Jan 1)
    // spendingPerDayRaw = floor(310000 / 31) = 10000
    // minSpendPerDay = 5000, surplus = (10000 - 5000) * 31 = 155000
    const settings = makeSettings('2024-01-01', 'MONTHLY', 310000, 5000);
    const periods = generatePayPeriods(settings, [], 1);
    expect(periods[0].hasSurplus).toBe(true);
    expect(periods[0].displayedSpendingPerDay).toBe(5000);
    expect(periods[0].surplusCents).toBe((10000 - 5000) * periods[0].daysInPeriod);
  });

  it('no surplus when spendingPerDayRaw is at or below minSpendPerDayCents', () => {
    // Paycheck $1000, no bills, 31-day month → spendingPerDayRaw = floor(100000/31) = 3225
    // minSpendPerDay = 5000 → spendingPerDayRaw < min, so no surplus
    const settings = makeSettings('2024-01-01', 'MONTHLY', 100000, 5000);
    const periods = generatePayPeriods(settings, [], 1);
    expect(periods[0].hasSurplus).toBe(false);
    expect(periods[0].surplusCents).toBe(0);
    expect(periods[0].displayedSpendingPerDay).toBe(periods[0].spendingPerDayRaw);
  });

  it('bill amount override replaces original amount in billsTotalCents', () => {
    const bills: Bill[] = [
      { id: 1, name: 'Rent', dayOfMonth: 5, amountCents: 100000 },
      { id: 2, name: 'Electric', dayOfMonth: 10, amountCents: 5000 },
    ];
    const settings = makeSettings('2024-01-01', 'MONTHLY', 200000);
    const overrides: PeriodOverrides = {
      '2024-01-01': {
        oneTimeBills: [],
        movedInBills: [],
        movedOutBillIds: [],
        billPaymentStatuses: {},
        billAmountOverrides: { '1': 90000 }, // Rent overridden from $1000 to $900
      },
    };
    const periods = generatePayPeriods(settings, bills, 1, overrides);
    // billsTotalCents = 90000 (Rent override) + 5000 (Electric) = 95000
    expect(periods[0].billsTotalCents).toBe(95000);
    expect(periods[0].remainingCents).toBe(200000 - 95000);
    // amountOverrideCents is set on the overridden bill
    const rentBip = periods[0].bills.find((b) => b.bill.id === 1)!;
    expect(rentBip.amountOverrideCents).toBe(90000);
    expect(rentBip.bill.amountCents).toBe(100000); // original unchanged
    // Electric has no override
    const elecBip = periods[0].bills.find((b) => b.bill.id === 2)!;
    expect(elecBip.amountOverrideCents).toBeUndefined();
  });

  it('bill amount override does not affect other periods', () => {
    const bills: Bill[] = [
      { id: 1, name: 'Rent', dayOfMonth: 5, amountCents: 100000 },
    ];
    const settings = makeSettings('2024-01-01', 'MONTHLY', 200000);
    const overrides: PeriodOverrides = {
      '2024-01-01': {
        oneTimeBills: [],
        movedInBills: [],
        movedOutBillIds: [],
        billPaymentStatuses: {},
        billAmountOverrides: { '1': 90000 },
      },
    };
    const periods = generatePayPeriods(settings, bills, 2, overrides);
    // First period uses override
    expect(periods[0].billsTotalCents).toBe(90000);
    // Second period uses original amount
    expect(periods[1].billsTotalCents).toBe(100000);
    expect(periods[1].bills[0].amountOverrideCents).toBeUndefined();
  });
});
