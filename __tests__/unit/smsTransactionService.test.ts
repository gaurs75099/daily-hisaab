import { PermissionsAndroid, Platform } from 'react-native';
import SmsAndroid from 'react-native-get-sms-android';
import { scanSmsForTransactions } from '../../src/services/smsTransactionService';

jest.mock('react-native-get-sms-android', () => ({
  __esModule: true,
  default: {
    list: jest.fn(),
  },
  list: jest.fn(),
}));

type MockSms = {
  _id: number;
  address: string;
  body: string;
  date: number;
};

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

function createMockInbox(count: number, nowMs: number): MockSms[] {
  return Array.from({ length: count }, (_, idx) => {
    const timestamp = nowMs - idx * TWELVE_HOURS_MS;
    const d = new Date(timestamp);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    return {
      _id: 900000 + idx,
      address: 'HDFCBK',
      body: `Rs.250.00 debited from a/c **1234 on ${dd}-${mm}-${yy} to VPA shop${idx}@ybl (UPI Ref ${100000 + idx}).`,
      date: timestamp,
    };
  });
}

describe('smsTransactionService 2-year paged scanning', () => {
  const originalOs = Platform.OS;

  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
    jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(true);
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalOs,
    });
    jest.restoreAllMocks();
  });

  test('pages through 1,200 SMS over ~600 days without stopping at 500', async () => {
    const nowMs = Date.now();
    const inbox = createMockInbox(1200, nowMs);
    const listMock = (SmsAndroid as unknown as { list: jest.Mock }).list;

    listMock.mockImplementation(
      (
        filterStr: string,
        _onFail: (err: string) => void,
        onSuccess: (count: number, smsList: string) => void,
      ) => {
        const filter = JSON.parse(filterStr) as {
          minDate?: number;
          maxDate?: number;
          maxCount?: number;
        };
        const filtered = inbox.filter(msg => {
          if (filter.minDate !== undefined && msg.date < filter.minDate) {
            return false;
          }
          if (filter.maxDate !== undefined && msg.date > filter.maxDate) {
            return false;
          }
          return true;
        });
        const page =
          filter.maxCount && filter.maxCount > 0
            ? filtered.slice(0, filter.maxCount)
            : filtered;
        onSuccess(page.length, JSON.stringify(page));
      },
    );

    const results = await scanSmsForTransactions({ requestPermission: false });

    expect(listMock).toHaveBeenCalledTimes(3);
    expect(results).toHaveLength(1200);

    const oldestTimestamp = results[results.length - 1].timestamp;
    const ageDays = (nowMs - oldestTimestamp) / (24 * 60 * 60 * 1000);
    expect(ageDays).toBeGreaterThanOrEqual(599);
    expect(ageDays).toBeLessThanOrEqual(601);
  });

  test('reads only recent SMS in 1 page when minDate is set for incremental sync', async () => {
    const nowMs = Date.now();
    const inbox = createMockInbox(1200, nowMs);
    const listMock = (SmsAndroid as unknown as { list: jest.Mock }).list;

    listMock.mockImplementation(
      (
        filterStr: string,
        _onFail: (err: string) => void,
        onSuccess: (count: number, smsList: string) => void,
      ) => {
        const filter = JSON.parse(filterStr) as {
          minDate?: number;
          maxDate?: number;
          maxCount?: number;
        };
        const filtered = inbox.filter(msg => {
          if (filter.minDate !== undefined && msg.date < filter.minDate) {
            return false;
          }
          if (filter.maxDate !== undefined && msg.date > filter.maxDate) {
            return false;
          }
          return true;
        });
        const page =
          filter.maxCount && filter.maxCount > 0
            ? filtered.slice(0, filter.maxCount)
            : filtered;
        onSuccess(page.length, JSON.stringify(page));
      },
    );

    const tenDaysAgo = nowMs - 10 * 24 * 60 * 60 * 1000;
    const results = await scanSmsForTransactions({
      requestPermission: false,
      minDate: tenDaysAgo,
    });

    expect(listMock).toHaveBeenCalledTimes(1);
    expect(results.length).toBeGreaterThanOrEqual(20);
    expect(results.length).toBeLessThanOrEqual(21);
  });
});
