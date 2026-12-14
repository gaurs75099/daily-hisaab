import { parseSmsTransaction, shouldIgnoreSmsBody } from '../../src/utils/smsParser';

describe('smsParser', () => {
  test('ignores OTP, failed, reminder, promo, and equity approval SMS', () => {
    const ignoredBodies = [
      'Your OTP for HDFC Bank txn is 482910. Do not share with anyone.',
      'Your UPI payment of Rs 500 to Zomato failed due to insufficient balance.',
      'Ramesh has requested Rs 1200 on Google Pay. Pay now.',
      'Your ICICI Credit Card bill of Rs 14,500 is due on 20-Dec-2026.',
      'Get pre-approved instant loan up to Rs 5,00,000! Apply now.',
      'Your buy order for 10 shares of TCS equity has been approved by CDSL.',
      'SIP order has been approved for Mirae Asset Large Cap Fund. Demat DP ID 12081600.',
      'Mutual fund units allotted: 42.15 units at NAV of 118.50 in folio 99812.',
    ];

    for (const body of ignoredBodies) {
      expect(shouldIgnoreSmsBody(body)).toBe(true);
      expect(
        parseSmsTransaction('ignored-1', 'HDFCBK', body, 1_765_500_000_000),
      ).toBeNull();
    }
  });

  test('parses UPI and bank debit SMS with accurate payee title and category', () => {
    const parsed = parseSmsTransaction(
      'sms-101',
      'AD-HDFCBK',
      'Rs.485.00 debited from a/c **1234 on 12-12-26 to VPA swiggy@icici (UPI Ref 634512345678).',
      new Date('2026-12-12T10:15:00').getTime(),
    );

    expect(parsed).not.toBeNull();
    expect(parsed!.type).toBe('expense');
    expect(parsed!.amount).toBe(485);
    expect(parsed!.wallet).toBe('HDFC Bank');
    expect(parsed!.category).toBe('Food');
    expect(parsed!.title.toLowerCase()).toContain('swiggy');
  });

  test('parses transport, shopping, and bank SIP debit deduction', () => {
    const uber = parseSmsTransaction(
      'sms-102',
      'VK-ICICIB',
      'Spent Rs 320 using your ICICI Bank Card XX9012 at Uber India on 12-12-26.',
      new Date('2026-12-12T11:00:00').getTime(),
    );
    expect(uber?.type).toBe('expense');
    expect(uber?.amount).toBe(320);
    expect(uber?.category).toBe('Transport');
    expect(uber?.wallet).toBe('ICICI Bank');

    const sipDebit = parseSmsTransaction(
      'sms-103',
      'HDFCBK',
      'Rs 5,000.00 debited from HDFC Bank a/c **4521 for SIP investment via AutoPay.',
      new Date('2026-12-10T09:00:00').getTime(),
    );
    expect(sipDebit).not.toBeNull();
    expect(sipDebit?.type).toBe('expense');
    expect(sipDebit?.amount).toBe(5000);
  });

  test('parses salary, refund, and credit SMS accurately', () => {
    const salary = parseSmsTransaction(
      'sms-201',
      'AX-AXISBK',
      'INR 65,000.00 credited to Axis Bank A/c XX3311 by NEFT Salary Dec 2026.',
      new Date('2026-12-01T09:30:00').getTime(),
    );
    expect(salary).not.toBeNull();
    expect(salary!.type).toBe('income');
    expect(salary!.amount).toBe(65000);
    expect(salary!.category).toBe('Salary');
    expect(salary!.wallet).toBe('Axis Bank');

    const refund = parseSmsTransaction(
      'sms-202',
      'SBIINB',
      'Rs.799.50 refunded and credited to your SBI A/c XX8821 from Amazon.',
      new Date('2026-12-05T15:00:00').getTime(),
    );
    expect(refund?.type).toBe('income');
    expect(refund?.amount).toBe(799.5);
    expect(refund?.category).toBe('Refund');
  });

  test('rejects AMC SIP purchase, CrowdReach service, bonus wallet, and non-bank SMS', () => {
    const spamCases = [
      {
        sender: 'AM-NIPPON',
        body: 'Dear Investor, Your SIP purchase of Rs. 999.95 in Nippon India Small Cap Fund has been processed.',
      },
      {
        sender: 'VM-CRDRCH',
        body: 'Rs. 500.00 credited to your wallet using CrowdReach service. Check balance now.',
      },
      {
        sender: 'AD-RUMMY',
        body: 'Congratulations! Rs. 250 bonus cash credited to your game wallet.',
      },
      {
        sender: 'AX-MYSHOP',
        body: 'Your order of Rs. 1,499.00 has been confirmed and paid.',
      },
      {
        sender: 'MD-SOMETHING',
        body: 'Rs. 1,200.00 credited to your points balance today.',
      },
    ];

    for (const item of spamCases) {
      expect(
        parseSmsTransaction('spam-1', item.sender, item.body, 1_765_500_000_000),
      ).toBeNull();
    }
  });

  test('ignores merchant refund notifications while keeping real bank refund credits', () => {
    const merchantRefundNotices = [
      {
        sender: 'VM-MEESHO',
        body: 'Your refund of Rs. 499 for order #98211 has been sent to your bank account. - Meesho',
      },
      {
        sender: 'AX-FLPKRT',
        body: 'We have initiated your refund of Rs. 799.50 to your original payment method. It will reflect in your bank within 5 days.',
      },
      {
        sender: 'AM-AMAZON',
        body: 'Refund of Rs. 1,299.00 has been processed for your order and credited to your account shortly.',
      },
    ];

    for (const notice of merchantRefundNotices) {
      expect(shouldIgnoreSmsBody(notice.body)).toBe(true);
      expect(
        parseSmsTransaction(
          'merchant-refund-1',
          notice.sender,
          notice.body,
          1_765_500_000_000,
        ),
      ).toBeNull();
    }

    const bankCredit = parseSmsTransaction(
      'bank-refund-1',
      'SBIINB',
      'Rs.499.00 credited to your SBI A/c XX8821 on 14-12-26 (UPI Ref 634512345678).',
      1_765_500_000_000,
    );
    expect(bankCredit).not.toBeNull();
    expect(bankCredit!.type).toBe('income');
    expect(bankCredit!.amount).toBe(499);
    expect(bankCredit!.wallet).toBe('SBI');
  });

  test('ignores Jio non-payment billing alerts and unknown/DRMREC senders', () => {
    const jioNonPayment =
      'Dear Customer, your JioFiber services are barred due to non payment of Rs. 999.00 on account no. 299123456. Pay now.';
    expect(shouldIgnoreSmsBody(jioNonPayment)).toBe(true);
    expect(
      parseSmsTransaction(
        'jio-nonpay-1',
        'JD-JIOINF',
        jioNonPayment,
        1_765_500_000_000,
      ),
    ).toBeNull();

    expect(
      parseSmsTransaction(
        'drmrec-1',
        'VM-DRMREC',
        'Rs. 500.00 credited to your A/c XX1234 via UPI Ref 998877.',
        1_765_500_000_000,
      ),
    ).toBeNull();

    expect(
      parseSmsTransaction(
        'unknown-1',
        'AX-UNKNWN',
        'Rs. 500.00 credited to your A/c XX1234 via UPI Ref 998877.',
        1_765_500_000_000,
      ),
    ).toBeNull();
  });
});
