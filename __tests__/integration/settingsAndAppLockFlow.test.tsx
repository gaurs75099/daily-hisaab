import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, waitFor } from '@testing-library/react-native';
import SettingsScreen from '../../src/features/settings/SettingsScreen';
import AppLockGate from '../../src/components/common/AppLockGate';
import { renderWithProviders } from '../helpers/renderWithProviders';

describe('SettingsScreen and AppLockGate full E2E user flows', () => {
  test('switches theme (6 options), font size (5 tiers), language, and tx permissions', async () => {
    const screen = await renderWithProviders(<SettingsScreen />);

    expect(await screen.findByText('Settings')).toBeTruthy();

    // 1. 6-Theme Picker -> select Midnight Ocean
    await fireEvent.press(screen.getByText('Theme'));
    expect(await screen.findByText('System Automatic')).toBeTruthy();
    expect(screen.getByText('Emerald Dark')).toBeTruthy();
    expect(screen.getByText('Pure Light')).toBeTruthy();
    expect(screen.getByText('Midnight Ocean')).toBeTruthy();
    expect(screen.getByText('Royal Amethyst')).toBeTruthy();
    expect(screen.getByText('Warm Sand')).toBeTruthy();

    await fireEvent.press(screen.getByText('Midnight Ocean'));
    await waitFor(() => {
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'hisabbook.theme',
        'midnight',
      );
    });

    // 2. 5-Tier Font Size Picker -> verify XS, SM, MD (Default), XL, XXL
    await fireEvent.press(screen.getByText('Font Size'));
    expect(await screen.findByText('XS · Extra Small')).toBeTruthy();
    expect(screen.getByText('SM · Small')).toBeTruthy();
    expect(screen.getByText('MD (Default) · Medium')).toBeTruthy();
    expect(screen.getByText('XL · Large')).toBeTruthy();
    expect(screen.getByText('XXL · Extra Large')).toBeTruthy();

    await fireEvent.press(screen.getByText('XL · Large'));
    await waitFor(() => {
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'hisabbook.fontScale',
        'xl',
      );
    });

    // 3. Transaction Controls inside Permissions Modal
    await fireEvent.press(screen.getByText('Permissions'));
    expect(await screen.findByText('DEVICE PERMISSIONS')).toBeTruthy();
    expect(screen.getByText('TRANSACTION CONTROLS')).toBeTruthy();
    expect(screen.getByText('Delete Transactions')).toBeTruthy();

    const switches = screen.getAllByRole('switch');
    // Last switch belongs to Delete Transactions
    await fireEvent(switches[switches.length - 1], 'valueChange', false);
    await waitFor(() => {
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        'hisabbook.canDeleteTransactions',
        'false',
      );
    });

    await fireEvent.press(screen.getByLabelText('icon-close'));

    // 4. Language Switch -> select Hindi
    await fireEvent.press(screen.getByText('Language'));
    await fireEvent.press(await screen.findByText('हिन्दी · Hindi'));
    expect(await screen.findByText('सेटिंग्स')).toBeTruthy();
  });

  test('sets up 4-digit PIN, locks app, rejects wrong PIN, and unlocks with correct PIN', async () => {
    const screen = await renderWithProviders(
      <>
        <SettingsScreen />
        <AppLockGate />
      </>,
    );

    expect(await screen.findByText('Settings')).toBeTruthy();

    // Open App Lock settings
    await fireEvent.press(screen.getByText('App Lock'));
    expect(await screen.findByText('4-Digit PIN Lock')).toBeTruthy();

    // Turn ON 4-Digit PIN switch (index 2: Master, Biometric, PIN)
    const switches = screen.getAllByRole('switch');
    await fireEvent(switches[2], 'valueChange', true);

    expect(await screen.findByText('Enter 4-digit PIN')).toBeTruthy();
    // Enter 1-2-3-4
    await fireEvent.press(screen.getByText('1'));
    await fireEvent.press(screen.getByText('2'));
    await fireEvent.press(screen.getByText('3'));
    await fireEvent.press(screen.getByText('4'));

    expect(await screen.findByText('Confirm 4-digit PIN')).toBeTruthy();
    // Confirm 1-2-3-4
    await fireEvent.press(screen.getByText('1'));
    await fireEvent.press(screen.getByText('2'));
    await fireEvent.press(screen.getByText('3'));
    await fireEvent.press(screen.getByText('4'));

    // Lock Now button appears after PIN saved
    const lockNowBtn = await screen.findByText('Lock App Now');
    await fireEvent.press(lockNowBtn);

    // AppLockGate should be visible
    expect(await screen.findByText('Enter 4-digit PIN')).toBeTruthy();

    // Enter wrong PIN 9-9-9-9
    await fireEvent.press(screen.getByText('9'));
    await fireEvent.press(screen.getByText('9'));
    await fireEvent.press(screen.getByText('9'));
    await fireEvent.press(screen.getByText('9'));
    expect(
      await screen.findByText('Incorrect PIN. Try again.'),
    ).toBeTruthy();

    // Enter correct PIN 1-2-3-4
    await fireEvent.press(screen.getByText('1'));
    await fireEvent.press(screen.getByText('2'));
    await fireEvent.press(screen.getByText('3'));
    await fireEvent.press(screen.getByText('4'));

    await waitFor(() => {
      expect(screen.queryByText('Enter 4-digit PIN')).toBeNull();
    });
  });
});
