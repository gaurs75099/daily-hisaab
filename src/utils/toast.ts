import Toast from 'react-native-toast-message';

export function showSuccessToast(title: string, message?: string) {
  Toast.show({
    type: 'success',
    text1: title,
    text2: message,
    visibilityTime: 3200,
    autoHide: true,
  });
}

export function showErrorToast(title: string, message?: string) {
  Toast.show({
    type: 'error',
    text1: title,
    text2: message,
    visibilityTime: 3600,
    autoHide: true,
  });
}

export function showInfoToast(title: string, message?: string) {
  Toast.show({
    type: 'info',
    text1: title,
    text2: message,
    visibilityTime: 3200,
    autoHide: true,
  });
}
