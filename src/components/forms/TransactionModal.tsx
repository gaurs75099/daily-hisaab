import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { categories } from '../../constants/categories';
import { Transaction, TransactionType } from '../../types/transaction';
import { getLocalDateKey } from '../../utils/format';
import { useAppPreferences } from '../../providers/AppPreferencesProvider';
import { useResponsiveLayout } from '../../hooks/useResponsiveLayout';
import { scaleFont } from '../../theme/colors';
import { translate, translateCategory } from '../../utils/translations';
import { showErrorToast, showInfoToast } from '../../utils/toast';
import ConfirmDialog from '../common/ConfirmDialog';
import {
  checkPermissionBeforeMedia,
  openAppPermissionSettings,
} from '../../services/permissionsService';
import {
  captureTransactionPhoto,
  deletePersistedAttachments,
  MAX_TRANSACTION_IMAGES,
  pickTransactionPhotos,
} from '../../services/attachmentService';

type Props = {
  visible: boolean;
  editing: Transaction | null;
  onClose: () => void;
  onSave: (transaction: Transaction) => void;
};

type FormErrors = {
  amount?: string;
  title?: string;
  category?: string;
  wallet?: string;
  note?: string;
  attachments?: string;
};

const WALLETS = ['UPI', 'Cash', 'Bank', 'Debit Card'];

const createTransactionId = () => String(Date.now());

export default function TransactionModal({
  visible,
  editing,
  onClose,
  onSave,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const { modalMaxWidth } = useResponsiveLayout();
  const {
    themeColors,
    language,
    fontScale,
    setCameraEnabled,
    setPhotosEnabled,
  } = useAppPreferences();
  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [type, setType] = useState<TransactionType>(editing?.type || 'expense');
  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [title, setTitle] = useState(editing?.title || '');
  const [category, setCategory] = useState(editing?.category || 'Food');
  const [wallet, setWallet] = useState(editing?.wallet || 'UPI');
  const [note, setNote] = useState(editing?.note || '');
  const [attachments, setAttachments] = useState<string[]>(
    editing?.attachments ?? [],
  );
  const [removedUris, setRemovedUris] = useState<string[]>([]);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [attachingSource, setAttachingSource] = useState<
    'camera' | 'gallery' | 'replace' | null
  >(null);
  const [pendingMediaAction, setPendingMediaAction] = useState<{
    kind: 'camera' | 'photos';
    replaceIndex?: number;
    blocked: boolean;
  } | null>(null);
  const [pendingReplaceIndex, setPendingReplaceIndex] = useState<number | null>(
    null,
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleScrollToEnd = useCallback((delayMs: number) => {
    if (scrollTimerRef.current) {
      clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = setTimeout(() => {
      scrollTimerRef.current = null;
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, delayMs);
  }, []);

  useEffect(() => {
    if (!visible) {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
      }
      return;
    }
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, event => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
      }
    };
  }, [visible]);

  const availableCategories = categories.filter(
    item => item.kind === type || item.name === 'Other',
  );

  const handleTypeChange = (nextType: TransactionType) => {
    setType(nextType);
    const nextList = categories.filter(
      item => item.kind === nextType || item.name === 'Other',
    );
    if (!nextList.some(item => item.name === category)) {
      setCategory(nextList[0]?.name || 'Other');
    }
    setErrors(prev => ({ ...prev, category: undefined }));
  };

  const handleAmountChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    if (cleaned === '' || /^\d*\.?\d{0,2}$/.test(cleaned)) {
      setAmount(cleaned);
      if (errors.amount) {
        setErrors(prev => ({ ...prev, amount: undefined }));
      }
    }
  };

  const runCameraCapture = async (replaceIndex?: number) => {
    setAttachingSource(replaceIndex !== undefined ? 'replace' : 'camera');
    try {
      const res = await captureTransactionPhoto();
      if (res.blocked) {
        setPendingMediaAction({ kind: 'camera', replaceIndex, blocked: true });
        return;
      }
      if (!res.uri) return;

      if (replaceIndex !== undefined) {
        const oldUri = attachments[replaceIndex];
        if (oldUri) setRemovedUris(prev => [...prev, oldUri]);
        setAttachments(prev =>
          prev.map((item, idx) => (idx === replaceIndex ? res.uri! : item)),
        );
      } else {
        setAttachments(prev =>
          [...prev, res.uri!].slice(0, MAX_TRANSACTION_IMAGES),
        );
      }
      setErrors(prev => ({ ...prev, attachments: undefined }));
    } catch {
      showErrorToast('Camera error', 'Could not open camera.');
    } finally {
      setAttachingSource(null);
    }
  };

  const runGalleryPick = async (replaceIndex?: number) => {
    const remaining =
      replaceIndex !== undefined ? 1 : MAX_TRANSACTION_IMAGES - attachments.length;
    if (remaining <= 0) return;

    setAttachingSource(replaceIndex !== undefined ? 'replace' : 'gallery');
    try {
      const res = await pickTransactionPhotos(remaining);
      if (res.blocked) {
        setPendingMediaAction({ kind: 'photos', replaceIndex, blocked: true });
        return;
      }
      if (res.uris.length === 0) return;

      if (replaceIndex !== undefined) {
        const oldUri = attachments[replaceIndex];
        if (oldUri) setRemovedUris(prev => [...prev, oldUri]);
        setAttachments(prev =>
          prev.map((item, idx) => (idx === replaceIndex ? res.uris[0] : item)),
        );
      } else {
        setAttachments(prev =>
          [...prev, ...res.uris].slice(0, MAX_TRANSACTION_IMAGES),
        );
      }
      setErrors(prev => ({ ...prev, attachments: undefined }));
    } catch {
      showErrorToast('Photos error', 'Could not open photo gallery.');
    } finally {
      setAttachingSource(null);
    }
  };

  const startMediaFlow = async (
    kind: 'camera' | 'photos',
    replaceIndex?: number,
  ) => {
    if (attachingSource !== null) return;
    if (
      replaceIndex === undefined &&
      attachments.length >= MAX_TRANSACTION_IMAGES
    ) {
      const msg = `Maximum ${MAX_TRANSACTION_IMAGES} images allowed.`;
      setErrors(prev => ({ ...prev, attachments: msg }));
      showInfoToast('Maximum photos reached', msg);
      return;
    }

    const status = await checkPermissionBeforeMedia(kind);
    if (!status.granted || !status.enabledInApp) {
      setPendingMediaAction({ kind, replaceIndex, blocked: status.blocked });
      return;
    }

    if (kind === 'camera') {
      await runCameraCapture(replaceIndex);
    } else {
      await runGalleryPick(replaceIndex);
    }
  };

  const handleAddFromCamera = () => {
    void startMediaFlow('camera');
  };

  const handleAddFromGallery = () => {
    void startMediaFlow('photos');
  };

  const handleRemoveAttachment = (index: number) => {
    const target = attachments[index];
    if (target) {
      setRemovedUris(prev => [...prev, target]);
    }
    setAttachments(prev => prev.filter((_, idx) => idx !== index));
    setPreviewIndex(null);
    setErrors(prev => ({ ...prev, attachments: undefined }));
  };

  const handleReplacePrompt = (index: number) => {
    if (attachingSource !== null) return;
    setPendingReplaceIndex(index);
  };

  const handleClose = () => {
    const initialSet = new Set(editing?.attachments ?? []);
    const unsavedNewUris = attachments.filter(uri => !initialSet.has(uri));
    if (unsavedNewUris.length > 0) {
      void deletePersistedAttachments(unsavedNewUris);
    }
    onClose();
  };

  const validate = (): FormErrors => {
    const nextErrors: FormErrors = {};
    const trimmedAmount = amount.trim();
    const numericAmount = Number(trimmedAmount);

    if (!trimmedAmount) {
      nextErrors.amount = 'Please enter an amount.';
    } else if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      nextErrors.amount = 'Amount must be greater than ₹0.';
    } else if (numericAmount > 100_000_000) {
      nextErrors.amount = 'Amount cannot exceed ₹10,00,00,000.';
    } else if (!/^\d+(?:\.\d{1,2})?$/.test(trimmedAmount)) {
      nextErrors.amount = 'Enter a valid amount (max 2 decimals).';
    }

    if (title.trim().length > 50) {
      nextErrors.title = 'Title must be 50 characters or less.';
    }

    if (!category.trim()) {
      nextErrors.category = 'Please choose a category.';
    }

    if (!wallet.trim()) {
      nextErrors.wallet = 'Please choose a wallet.';
    }

    const trimmedNote = note.trim();
    if (trimmedNote.length < 2) {
      nextErrors.note = 'Please enter a note (at least 2 characters).';
    } else if (trimmedNote.length > 200) {
      nextErrors.note = 'Note must be 200 characters or less.';
    }

    if (attachments.length > MAX_TRANSACTION_IMAGES) {
      nextErrors.attachments = `Maximum ${MAX_TRANSACTION_IMAGES} images allowed.`;
    }

    return nextErrors;
  };

  const handleSave = () => {
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (nextErrors.note && !nextErrors.amount) {
        scheduleScrollToEnd(80);
      }
      return;
    }

    if (removedUris.length > 0) {
      void deletePersistedAttachments(removedUris);
    }

    const numericAmount = Number(amount.trim());
    const selected =
      categories.find(item => item.name === category) ||
      availableCategories[0] ||
      categories[0];

    onSave({
      id: editing?.id || createTransactionId(),
      type,
      amount: numericAmount,
      title: title.trim() || editing?.title,
      category,
      wallet,
      note: note.trim(),
      date: editing?.date || getLocalDateKey(),
      timestamp: editing?.timestamp,
      icon: selected.icon,
      color: selected.color,
      source: editing?.source || 'manual',
      userEdited: editing ? true : undefined,
      attachments: attachments.length > 0 ? attachments : undefined,
    });
  };

  const topClearance = Math.max(insets.top + 16, 48);
  const availableHeight =
    keyboardHeight > 0
      ? Math.max(260, windowHeight - keyboardHeight - topClearance)
      : Math.max(380, windowHeight * 0.88 - topClearance);
  const footerBottomPadding =
    keyboardHeight > 0 ? 12 : Math.max(20, 12 + insets.bottom);
  const atMaxAttachments = attachments.length >= MAX_TRANSACTION_IMAGES;
  const isAttaching = attachingSource !== null;
  const previewUri =
    previewIndex !== null ? attachments[previewIndex] ?? null : null;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.backdrop,
          {
            paddingTop: topClearance,
            paddingBottom: Platform.OS === 'android' ? keyboardHeight : 0,
          },
        ]}
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: themeColors.surface,
              borderColor: themeColors.border,
              maxHeight: availableHeight,
            },
            modalMaxWidth !== undefined && {
              maxWidth: modalMaxWidth,
              width: '100%',
              alignSelf: 'center',
            },
          ]}
        >
          {/* Sticky Header */}
          <View
            style={[
              styles.stickyHeader,
              { borderBottomColor: themeColors.border },
            ]}
          >
            <View style={[styles.handle, { backgroundColor: themeColors.border }]} />
            <View style={styles.header}>
              <Text
                style={[
                  styles.title,
                  { color: themeColors.text, fontSize: scaleFont(20, fontScale) },
                ]}
              >
                {editing
                  ? translate('editTransaction', language)
                  : translate('addTransaction', language)}
              </Text>
              <Pressable
                style={[
                  styles.close,
                  { backgroundColor: themeColors.surfaceElevated },
                ]}
                onPress={handleClose}
                accessibilityLabel={translate('close', language)}
              >
                <Ionicons name="close" size={20} color={themeColors.text} />
              </Pressable>
            </View>
          </View>

          {/* Scrollable Form Body */}
          <ScrollView
            ref={scrollViewRef}
            style={styles.scrollBody}
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            <View
              style={[
                styles.typeSwitch,
                {
                  backgroundColor: themeColors.inputBg,
                  borderColor: themeColors.border,
                },
              ]}
            >
              {(['expense', 'income'] as TransactionType[]).map(value => {
                const active = type === value;
                const activeColor =
                  value === 'expense' ? themeColors.expense : themeColors.income;
                return (
                  <Pressable
                    key={value}
                    onPress={() => handleTypeChange(value)}
                    style={[
                      styles.typeButton,
                      active && { backgroundColor: themeColors.surfaceElevated },
                    ]}
                  >
                    <Text
                      style={[
                        styles.typeText,
                        { color: active ? activeColor : themeColors.muted },
                      ]}
                    >
                      {value === 'expense'
                        ? translate('expense', language)
                        : translate('income', language)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { color: themeColors.muted }]}>
              {translate('amount', language)} *
            </Text>
            <View
              style={[
                styles.amountRow,
                {
                  backgroundColor: themeColors.inputBg,
                  borderColor: errors.amount
                    ? themeColors.danger
                    : themeColors.border,
                },
              ]}
            >
              <Text style={[styles.rupee, { color: themeColors.accent }]}>
                ₹
              </Text>
              <TextInput
                value={amount}
                onChangeText={handleAmountChange}
                keyboardType="decimal-pad"
                placeholder="0.00"
                placeholderTextColor={themeColors.muted}
                style={[styles.amountInput, { color: themeColors.text }]}
              />
            </View>
            {errors.amount && (
              <Text style={[styles.errorText, { color: themeColors.danger }]}>
                {errors.amount}
              </Text>
            )}

            <Text style={[styles.label, { color: themeColors.muted }]}>
              {translate('payeeTitle', language)}
            </Text>
            <TextInput
              value={title}
              onChangeText={text => {
                setTitle(text);
                if (errors.title) setErrors(prev => ({ ...prev, title: undefined }));
              }}
              placeholder="e.g. Swiggy, Rahul, Electricity Bill"
              placeholderTextColor={themeColors.muted}
              maxLength={50}
              style={[
                styles.singleInput,
                {
                  backgroundColor: themeColors.inputBg,
                  borderColor: errors.title
                    ? themeColors.danger
                    : themeColors.border,
                  color: themeColors.text,
                },
              ]}
            />
            {errors.title && (
              <Text style={[styles.errorText, { color: themeColors.danger }]}>
                {errors.title}
              </Text>
            )}

            <Text style={[styles.label, { color: themeColors.muted }]}>
              {translate('category', language)} *
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 8 }}
            >
              {availableCategories.map(item => {
                const selected = category === item.name;
                return (
                  <Pressable
                    key={item.name}
                    onPress={() => {
                      setCategory(item.name);
                      if (errors.category) {
                        setErrors(prev => ({ ...prev, category: undefined }));
                      }
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected
                          ? `${item.color}22`
                          : themeColors.inputBg,
                        borderColor: selected ? item.color : themeColors.border,
                      },
                    ]}
                  >
                    <Ionicons name={item.icon} size={16} color={item.color} />
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? themeColors.text : themeColors.muted },
                      ]}
                    >
                      {translateCategory(item.name, language)}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {errors.category && (
              <Text style={[styles.errorText, { color: themeColors.danger }]}>
                {errors.category}
              </Text>
            )}

            <Text style={[styles.label, { color: themeColors.muted }]}>
              {translate('wallet', language)} *
            </Text>
            <View style={styles.wallets}>
              {WALLETS.map(value => {
                const selected = wallet === value;
                return (
                  <Pressable
                    key={value}
                    onPress={() => {
                      setWallet(value);
                      if (errors.wallet) {
                        setErrors(prev => ({ ...prev, wallet: undefined }));
                      }
                    }}
                    style={[
                      styles.wallet,
                      {
                        backgroundColor: selected
                          ? themeColors.accentSoft
                          : themeColors.inputBg,
                        borderColor: selected
                          ? themeColors.accent
                          : themeColors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.walletText,
                        {
                          color: selected
                            ? themeColors.accent
                            : themeColors.muted,
                        },
                      ]}
                    >
                      {value}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {errors.wallet && (
              <Text style={[styles.errorText, { color: themeColors.danger }]}>
                {errors.wallet}
              </Text>
            )}

            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: themeColors.muted }]}>
                {translate('photosScreenshots', language)}
              </Text>
              <Text style={[styles.counterText, { color: themeColors.muted }]}>
                {attachments.length}/{MAX_TRANSACTION_IMAGES}
              </Text>
            </View>

            <View style={styles.attachmentActions}>
              <Pressable
                onPress={() => void handleAddFromCamera()}
                disabled={atMaxAttachments || isAttaching}
                style={[
                  styles.attachBtn,
                  {
                    backgroundColor: themeColors.inputBg,
                    borderColor: themeColors.border,
                    opacity: atMaxAttachments || isAttaching ? 0.5 : 1,
                  },
                ]}
              >
                {attachingSource === 'camera' ? (
                  <ActivityIndicator size="small" color={themeColors.accent} />
                ) : (
                  <Ionicons
                    name="camera-outline"
                    size={18}
                    color={themeColors.accent}
                  />
                )}
                <Text style={[styles.attachBtnText, { color: themeColors.text }]}>
                  {translate('camera', language)}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => void handleAddFromGallery()}
                disabled={atMaxAttachments || isAttaching}
                style={[
                  styles.attachBtn,
                  {
                    backgroundColor: themeColors.inputBg,
                    borderColor: themeColors.border,
                    opacity: atMaxAttachments || isAttaching ? 0.5 : 1,
                  },
                ]}
              >
                {attachingSource === 'gallery' ? (
                  <ActivityIndicator size="small" color={themeColors.accent} />
                ) : (
                  <Ionicons
                    name="images-outline"
                    size={18}
                    color={themeColors.accent}
                  />
                )}
                <Text style={[styles.attachBtnText, { color: themeColors.text }]}>
                  {translate('photosScreenshots', language)}
                </Text>
              </Pressable>
            </View>

            {attachments.length > 0 && (
              <View style={styles.thumbGrid}>
                {attachments.map((uri, index) => (
                  <View
                    key={`${uri}-${index}`}
                    style={[
                      styles.thumbWrap,
                      {
                        backgroundColor: themeColors.inputBg,
                        borderColor: themeColors.border,
                      },
                    ]}
                  >
                    <Pressable
                      style={styles.thumbPress}
                      onPress={() => setPreviewIndex(index)}
                      accessibilityLabel={`Preview attachment ${index + 1}`}
                    >
                      <Image source={{ uri }} style={styles.thumbImage} />
                    </Pressable>
                    <Pressable
                      style={[
                        styles.thumbRemoveBtn,
                        { backgroundColor: themeColors.danger },
                      ]}
                      onPress={() => handleRemoveAttachment(index)}
                      accessibilityLabel={`Remove attachment ${index + 1}`}
                    >
                      <Ionicons name="close" size={13} color="#FFFFFF" />
                    </Pressable>
                    <Pressable
                      style={[
                        styles.thumbReplaceBtn,
                        { backgroundColor: themeColors.surfaceElevated },
                      ]}
                      onPress={() => handleReplacePrompt(index)}
                      accessibilityLabel={`Replace attachment ${index + 1}`}
                    >
                      <Ionicons
                        name="sync-outline"
                        size={12}
                        color={themeColors.text}
                      />
                    </Pressable>
                  </View>
                ))}
              </View>
            )}
            {errors.attachments && (
              <Text style={[styles.errorText, { color: themeColors.danger }]}>
                {errors.attachments}
              </Text>
            )}

            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: themeColors.muted }]}>
                {translate('note', language)} *
              </Text>
              <Text style={[styles.counterText, { color: themeColors.muted }]}>
                {note.length}/200
              </Text>
            </View>
            <TextInput
              value={note}
              onChangeText={text => {
                setNote(text);
                if (errors.note) setErrors(prev => ({ ...prev, note: undefined }));
              }}
              onFocus={() => {
                scheduleScrollToEnd(120);
              }}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              maxLength={200}
              placeholder="Write details about this transaction (min 2 characters)..."
              placeholderTextColor={themeColors.muted}
              style={[
                styles.noteTextarea,
                {
                  backgroundColor: themeColors.inputBg,
                  borderColor: errors.note
                    ? themeColors.danger
                    : themeColors.border,
                  color: themeColors.text,
                },
              ]}
            />
            {errors.note && (
              <Text style={[styles.errorText, { color: themeColors.danger }]}>
                {errors.note}
              </Text>
            )}
          </ScrollView>

          {/* Sticky Footer */}
          <View
            style={[
              styles.stickyFooter,
              {
                borderTopColor: themeColors.border,
                paddingBottom: footerBottomPadding,
              },
            ]}
          >
            <Pressable
              style={[styles.save, { backgroundColor: themeColors.accent }]}
              onPress={handleSave}
            >
              <Text style={[styles.saveText, { color: themeColors.accentText }]}>
                {editing
                  ? translate('saveChanges', language)
                  : translate('addTransaction', language)}
              </Text>
            </Pressable>
          </View>
        </View>

        {previewUri !== null && previewIndex !== null && (
          <View style={styles.previewOverlay}>
            <View
              style={[
                styles.previewHeader,
                { paddingTop: Math.max(insets.top + 8, 24) },
              ]}
            >
              <Text style={styles.previewTitle}>
                Photo {previewIndex + 1} of {attachments.length}
              </Text>
              <Pressable
                style={styles.previewCloseBtn}
                onPress={() => setPreviewIndex(null)}
              >
                <Ionicons name="close" size={22} color="#FFFFFF" />
              </Pressable>
            </View>
            <Image
              source={{ uri: previewUri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
            <View
              style={[
                styles.previewActions,
                { paddingBottom: Math.max(insets.bottom + 16, 28) },
              ]}
            >
              <Pressable
                style={styles.previewActionBtn}
                onPress={() => handleReplacePrompt(previewIndex)}
              >
                <Ionicons name="sync-outline" size={18} color="#FFFFFF" />
                <Text style={styles.previewActionText}>
                  {translate('replace', language)}
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.previewActionBtn,
                  { backgroundColor: themeColors.danger },
                ]}
                onPress={() => handleRemoveAttachment(previewIndex)}
              >
                <Ionicons name="trash-outline" size={18} color="#FFFFFF" />
                <Text style={styles.previewActionText}>
                  {translate('remove', language)}
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        <ConfirmDialog
          visible={pendingMediaAction !== null}
          title={
            pendingMediaAction?.kind === 'camera'
              ? translate('cameraPermissionTitle', language)
              : translate('photosPermissionTitle', language)
          }
          message={
            pendingMediaAction?.blocked
              ? 'Permission is blocked in Android Settings. Open System Settings to allow access.'
              : pendingMediaAction?.kind === 'camera'
                ? 'Daily Hisaab needs Camera permission so you can capture bill and receipt photos. Photos stay offline on your device.'
                : 'Daily Hisaab needs Photos permission so you can attach payment screenshots and receipts from your gallery. Images stay offline on your device.'
          }
          confirmLabel={
            pendingMediaAction?.blocked
              ? translate('openSystemSettings', language)
              : 'Continue'
          }
          cancelLabel={translate('notNow', language)}
          onConfirm={() => {
            if (!pendingMediaAction) return;
            const action = pendingMediaAction;
            setPendingMediaAction(null);
            if (action.blocked) {
              void openAppPermissionSettings();
              return;
            }
            if (action.kind === 'camera') {
              setCameraEnabled(true);
              void runCameraCapture(action.replaceIndex);
            } else {
              setPhotosEnabled(true);
              void runGalleryPick(action.replaceIndex);
            }
          }}
          onCancel={() => setPendingMediaAction(null)}
        />

        <ConfirmDialog
          visible={pendingReplaceIndex !== null}
          title={translate('replace', language)}
          message="Choose how you want to replace this photo."
          confirmLabel={translate('camera', language)}
          secondaryLabel={translate('photosScreenshots', language)}
          cancelLabel={translate('close', language)}
          onConfirm={() => {
            if (pendingReplaceIndex === null) return;
            const idx = pendingReplaceIndex;
            setPendingReplaceIndex(null);
            void startMediaFlow('camera', idx);
          }}
          onSecondary={() => {
            if (pendingReplaceIndex === null) return;
            const idx = pendingReplaceIndex;
            setPendingReplaceIndex(null);
            void startMediaFlow('photos', idx);
          }}
          onCancel={() => setPendingReplaceIndex(null)}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#00000088',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
    flexShrink: 1,
    overflow: 'hidden',
  },
  stickyHeader: {
    flexShrink: 0,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 10,
    borderBottomWidth: 1,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 10,
  },
  header: {
    height: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 20, fontWeight: '800' },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: {
    flexShrink: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 18,
  },
  typeSwitch: {
    height: 46,
    borderRadius: 13,
    borderWidth: 1,
    padding: 4,
    flexDirection: 'row',
  },
  typeButton: {
    flex: 1,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typeText: { fontSize: 14, fontWeight: '800' },
  label: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 14,
    marginBottom: 7,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  counterText: {
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 7,
  },
  amountRow: {
    height: 58,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  rupee: { fontSize: 26, fontWeight: '800', marginRight: 8 },
  amountInput: { flex: 1, fontSize: 28, fontWeight: '800' },
  singleInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
    fontWeight: '600',
  },
  chip: {
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
  wallets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wallet: {
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletText: { fontSize: 12, fontWeight: '700' },
  attachmentActions: {
    flexDirection: 'row',
    gap: 10,
  },
  attachBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  attachBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  thumbGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 10,
  },
  thumbWrap: {
    width: 76,
    height: 76,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  thumbPress: {
    width: '100%',
    height: '100%',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  thumbRemoveBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbReplaceBtn: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noteTextarea: {
    minHeight: 96,
    maxHeight: 140,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    lineHeight: 20,
  },
  errorText: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 5,
  },
  stickyFooter: {
    flexShrink: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  save: {
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: { fontSize: 16, fontWeight: '900' },
  previewOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000000EE',
    zIndex: 50,
    justifyContent: 'space-between',
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
  },
  previewTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  previewCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF22',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    flex: 1,
    width: '100%',
  },
  previewActions: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  previewActionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 14,
    backgroundColor: '#FFFFFF22',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  previewActionText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
