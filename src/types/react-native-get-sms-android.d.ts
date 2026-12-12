declare module 'react-native-get-sms-android' {
  const SmsAndroid: {
    list(
      filter: string,
      onFailure: (error: string) => void,
      onSuccess: (count: number, smsList: string) => void,
    ): void;
  };
  export default SmsAndroid;
}
