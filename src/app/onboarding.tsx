import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import SafeAreaScreen from '../components/SafeAreaScreen';

const slides = [
  {
    icon: 'shield-checkmark' as const,
    title: 'Your money stays yours',
    text: 'Daily Hisaab works offline. Transactions, budgets and reports are stored only on this device.',
  },
  {
    icon: 'scan' as const,
    title: 'Smart SMS detection',
    text: 'Optional bank and payment SMS scanning can suggest transactions. Your messages stay private and are never uploaded.',
  },
  {
    icon: 'language' as const,
    title: 'Made for India',
    text: 'Choose your language and a light or dark theme. Please keep your app backup safe; clearing app data removes local records.',
  },
];

export default function OnboardingScreen() {
  const [page, setPage] = useState(0);
  const { width } = useWindowDimensions();
  const slide = slides[page];

  const finish = async () => {
    await AsyncStorage.setItem('hisabbook.onboardingComplete', 'true');
    router.replace('/(tabs)');
  };

  const next = () => page < slides.length - 1 ? setPage(page + 1) : void finish();

  return (
    <SafeAreaScreen style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.brand}>Daily Hisaab</Text>
          {page < slides.length - 1 && (
            <Pressable onPress={() => void finish()}><Text style={styles.skip}>Skip</Text></Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEnabled={false}
          contentContainerStyle={{ flexGrow: 1 }}
          style={{ flex: 1 }}
        >
          <View style={[styles.slide, { width }]}>
            <View style={styles.iconRing}>
              <View style={styles.iconCircle}><Ionicons name={slide.icon} size={74} color="#2F80ED" /></View>
            </View>
            <Text style={styles.title}>{slide.title}</Text>
            <Text style={styles.text}>{slide.text}</Text>
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <View style={styles.dots}>
            {slides.map((_, index) => (
              <View key={index} style={[styles.dot, index === page && styles.dotActive]} />
            ))}
          </View>
          {page === 2 && (
            <View style={styles.warning}>
              <Ionicons name="warning-outline" size={18} color="#B45309" />
              <Text style={styles.warningText}>Do not clear app storage or uninstall without backup.</Text>
            </View>
          )}
          <Pressable style={styles.button} onPress={next}>
            <Text style={styles.buttonText}>{page === slides.length - 1 ? 'Get started' : 'Continue'}</Text>
            <Ionicons name="arrow-forward" size={20} color="#fff" />
          </Pressable>
        </View>
      </View>
    </SafeAreaScreen>
  );
}

const styles = StyleSheet.create({
  safe: { backgroundColor: '#F7F9FC' },
  container: { flex: 1, maxWidth: 780, width: '100%', alignSelf: 'center', paddingHorizontal: 24 },
  header: { height: 70, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { color: '#111827', fontSize: 20, fontWeight: '900' },
  skip: { color: '#2F80ED', fontSize: 14, fontWeight: '700' },
  slide: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 30 },
  iconRing: { width: 210, height: 210, borderRadius: 105, backgroundColor: '#EAF3FF', alignItems: 'center', justifyContent: 'center', marginBottom: 38 },
  iconCircle: { width: 150, height: 150, borderRadius: 75, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#DCEAFF' },
  title: { maxWidth: 480, color: '#111827', fontSize: 29, lineHeight: 36, fontWeight: '900', textAlign: 'center' },
  text: { maxWidth: 520, color: '#6B7280', fontSize: 16, lineHeight: 24, textAlign: 'center', marginTop: 14 },
  footer: { paddingBottom: 18 },
  dots: { height: 32, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#CBD5E1' },
  dotActive: { width: 24, backgroundColor: '#2F80ED' },
  warning: { minHeight: 44, borderRadius: 12, backgroundColor: '#FFFBEB', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 10, paddingHorizontal: 12 },
  warningText: { flexShrink: 1, color: '#92400E', fontSize: 12, fontWeight: '700' },
  button: { height: 56, borderRadius: 16, backgroundColor: '#2F80ED', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
