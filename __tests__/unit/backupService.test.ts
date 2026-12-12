import { validateAndNormalizeBackup } from '../../src/services/backupService';

describe('backupService validateAndNormalizeBackup', () => {
  test('parses valid backup payload and applies safe defaults', () => {
    const raw = JSON.stringify({
      app: 'Daily Hisaab',
      version: 1,
      monthlyLimit: 25000,
      attachmentData: {
        'file:///old/receipt-1.jpg': 'AQID',
        'file:///bad.jpg': '',
      },
      transactions: [
        {
          id: 'tx-1',
          type: 'expense',
          amount: 450,
          category: 'Food',
          title: 'Swiggy',
          date: '2026-12-10',
        },
        {
          id: 'tx-2',
          type: 'income',
          amount: 12000,
          date: 'bad-date',
        },
        {
          id: 'invalid-negative',
          type: 'expense',
          amount: -10,
        },
      ],
    });

    const parsed = validateAndNormalizeBackup(raw);
    expect(parsed.monthlyLimit).toBe(25000);
    expect(parsed.transactions).toHaveLength(2);
    expect(parsed.transactions[0].title).toBe('Swiggy');
    expect(parsed.transactions[1].category).toBe('Received');
    expect(parsed.transactions[1].wallet).toBe('UPI');
    expect(parsed.transactions[1].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(parsed.attachmentData).toEqual({
      'file:///old/receipt-1.jpg': 'AQID',
    });
  });

  test('rejects invalid JSON or payloads without transactions array', () => {
    expect(() => validateAndNormalizeBackup('{not-valid')).toThrow(
      'Selected file is not valid JSON.',
    );
    expect(() => validateAndNormalizeBackup('{"version":1}')).toThrow(
      'Backup file does not contain a transactions list.',
    );
  });
});
