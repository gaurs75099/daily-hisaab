(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

jest.setTimeout(30000);

const mockAsyncMemoryStore = new Map<string, string>();
const mockSecureMemoryStore = new Map<string, string>();
const mockPendingRafTimers = new Set<ReturnType<typeof setTimeout>>();

globalThis.requestAnimationFrame = (cb: FrameRequestCallback) => {
  const timerId = setTimeout(() => {
    mockPendingRafTimers.delete(timerId);
    cb(Date.now());
  }, 0);
  mockPendingRafTimers.add(timerId);
  return timerId as unknown as number;
};

globalThis.cancelAnimationFrame = (id: number | null | undefined) => {
  if (typeof id !== 'number') return;
  const timerId = id as unknown as ReturnType<typeof setTimeout>;
  mockPendingRafTimers.delete(timerId);
  clearTimeout(timerId);
};

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) =>
      mockAsyncMemoryStore.has(key) ? mockAsyncMemoryStore.get(key)! : null,
    ),
    setItem: jest.fn(async (key: string, value: string) => {
      mockAsyncMemoryStore.set(key, String(value));
    }),
    removeItem: jest.fn(async (key: string) => {
      mockAsyncMemoryStore.delete(key);
    }),
    clear: jest.fn(async () => {
      mockAsyncMemoryStore.clear();
    }),
    getAllKeys: jest.fn(async () => Array.from(mockAsyncMemoryStore.keys())),
    multiGet: jest.fn(async (keys: string[]) =>
      keys.map(k => [
        k,
        mockAsyncMemoryStore.has(k) ? mockAsyncMemoryStore.get(k)! : null,
      ]),
    ),
    multiSet: jest.fn(async (entries: Array<[string, string]>) => {
      entries.forEach(([k, v]) => mockAsyncMemoryStore.set(k, String(v)));
    }),
    multiRemove: jest.fn(async (keys: string[]) => {
      keys.forEach(k => mockAsyncMemoryStore.delete(k));
    }),
  },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) =>
    mockSecureMemoryStore.has(key) ? mockSecureMemoryStore.get(key)! : null,
  ),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureMemoryStore.set(key, String(value));
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureMemoryStore.delete(key);
  }),
}));

jest.mock('expo-local-authentication', () => ({
  AuthenticationType: {
    FINGERPRINT: 1,
    FACIAL_RECOGNITION: 2,
    IRIS: 3,
  },
  hasHardwareAsync: jest.fn(async () => true),
  isEnrolledAsync: jest.fn(async () => true),
  supportedAuthenticationTypesAsync: jest.fn(async () => [1]),
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted' })),
  scheduleNotificationAsync: jest.fn(async () => 'notif-id'),
}));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    executionEnvironment: 'bare',
    expoConfig: { name: 'Daily Hisaab', slug: 'daily-hisaab' },
  },
}));

jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    name: string;
    exists = false;
    size = 0;
    constructor(parent: unknown, name?: string) {
      if (typeof parent === 'string') {
        this.uri = parent;
        this.name = parent.split('/').pop() || 'file';
      } else {
        const base =
          parent && typeof parent === 'object' && 'uri' in parent
            ? String((parent as { uri: string }).uri)
            : 'file:///mock';
        this.uri = `${base}/${name || 'file'}`;
        this.name = name || 'file';
      }
    }
    async write() {
      this.exists = true;
    }
    async text() {
      return '{}';
    }
    async base64() {
      return '';
    }
    info() {
      return { exists: this.exists, size: this.size, modificationTime: 0 };
    }
    delete() {
      this.exists = false;
    }
  }

  class MockDirectory {
    uri: string;
    name: string;
    exists = true;
    constructor(parent: unknown, name?: string) {
      const base =
        typeof parent === 'string'
          ? parent
          : parent && typeof parent === 'object' && 'uri' in parent
            ? String((parent as { uri: string }).uri)
            : 'file:///mock';
      this.uri = name ? `${base}/${name}` : base;
      this.name = name || 'dir';
    }
    create() {
      this.exists = true;
    }
    list() {
      return [];
    }
    createDirectory(name: string) {
      return new MockDirectory(this.uri, name);
    }
    createFile(name: string) {
      return new MockFile(this.uri, name);
    }
    static async pickDirectoryAsync() {
      return new MockDirectory('file:///mock', 'Daily Hisaab');
    }
  }

  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: { document: 'file:///mock-documents' },
  };
});

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-image-picker', () => ({
  getCameraPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
  })),
  requestCameraPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
  })),
  getMediaLibraryPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    accessPrivileges: 'all',
  })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({
    granted: true,
    canAskAgain: true,
    accessPrivileges: 'all',
  })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: [] })),
}));

jest.mock('expo-linking', () => ({
  openSettings: jest.fn(async () => undefined),
}));

jest.mock('react-native-toast-message', () => {
  const ToastMock = () => null;
  ToastMock.show = jest.fn();
  ToastMock.hide = jest.fn();
  return {
    __esModule: true,
    default: ToastMock,
  };
});

jest.mock('react-native-screens', () => ({
  enableFreeze: jest.fn(),
  enableScreens: jest.fn(),
  screensEnabled: jest.fn(() => true),
}));

jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  const insets = { top: 0, right: 0, bottom: 0, left: 0 };
  const frame = { x: 0, y: 0, width: 390, height: 844 };
  return {
    SafeAreaProvider: ({ children }: { children: React.ReactNode }) =>
      React.createElement(View, { style: { flex: 1 } }, children),
    SafeAreaView: ({
      children,
      style,
    }: {
      children: React.ReactNode;
      style?: unknown;
    }) => React.createElement(View, { style }, children),
    useSafeAreaInsets: () => insets,
    useSafeAreaFrame: () => frame,
    initialWindowMetrics: { frame, insets },
  };
});

jest.mock('@expo/vector-icons', () => {
  const React = require('react');
  const { Text } = require('react-native');
  const Ionicons = ({ name }: { name: string }) =>
    React.createElement(Text, { accessibilityLabel: `icon-${name}` }, '');
  return { Ionicons };
});

jest.mock('expo-router', () => {
  const React = require('react');
  return {
    router: {
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
    },
    useRouter: () => ({
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
    }),
    useSegments: () => ['(tabs)'],
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void | (() => void)) => {
      React.useEffect(() => effect(), [effect]);
    },
  };
});

beforeEach(() => {
  mockAsyncMemoryStore.clear();
  mockSecureMemoryStore.clear();
  jest.clearAllMocks();
});

afterEach(() => {
  for (const timerId of mockPendingRafTimers) {
    clearTimeout(timerId);
  }
  mockPendingRafTimers.clear();
});
