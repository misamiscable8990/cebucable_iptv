import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  DeviceEventEmitter,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import PlayerSurface from '@/components/PlayerSurface';
import colors from '@/constants/colors';
import { channels, type Channel } from '@/data/channels';
import { useAppUpdate, CURRENT_VERSION } from '@/hooks/useAppUpdate';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';

const STORAGE_KEY = 'iptv:last-channel';
const REMOTE_KEY_EVENT = 'AndroidTVRemoteKey';
const theme = colors.dark;

function digitForRemoteKey(eventData: any): string | null {
  if (typeof eventData === 'object' && eventData !== null) {
    if (eventData.digit && typeof eventData.digit === 'string') return eventData.digit;
    const keyCode = eventData.keyCode;
    if (typeof keyCode === 'number') {
      if (keyCode >= 7 && keyCode <= 16) return String(keyCode - 7);
      if (keyCode >= 144 && keyCode <= 153) return String(keyCode - 144);
      if (keyCode >= 230 && keyCode <= 239) return String(keyCode - 230);
    }
  } else if (typeof eventData === 'number') {
    if (eventData >= 7 && eventData <= 16) return String(eventData - 7);
    if (eventData >= 144 && eventData <= 153) return String(eventData - 144);
    if (eventData >= 230 && eventData <= 239) return String(eventData - 230);
  }
  return null;
}

function webKeyCode(key: string): number | null {
  if (/^[0-9]$/.test(key)) return 7 + Number(key);
  const keys: Record<string, number> = {
    ArrowUp: 19,
    ArrowDown: 20,
    ArrowLeft: 21,
    ArrowRight: 22,
    Enter: 23,
    ' ': 85,
    PageUp: 166,
    PageDown: 167,
  };
  return keys[key] ?? null;
}

export default function HomeScreen() {
  useKeepAwake();
  const { updateStatus, triggerAppUpdate } = useAppUpdate();
  const { width } = useWindowDimensions();
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [numberInput, setNumberInput] = useState('');
  const [invalidNumber, setInvalidNumber] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [currentChannelOSD, setCurrentChannelOSD] = useState<Channel | null>(null);

  const listRef = useRef<FlatList<Channel> | null>(null);
  const numberInputRef = useRef('');
  const numberTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const osdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentChannel = useMemo(
    () => channels.find((channel) => channel.id === currentId) ?? channels[0],
    [currentId],
  );

  const showChannelOSD = useCallback((channel: Channel) => {
    setCurrentChannelOSD(channel);
    if (osdTimerRef.current) clearTimeout(osdTimerRef.current);
    osdTimerRef.current = setTimeout(() => {
      setCurrentChannelOSD(null);
      osdTimerRef.current = null;
    }, 3500);
  }, []);

  const commitChannel = useCallback((channel: Channel) => {
    setCurrentId(channel.id);
    setSelectedIndex(channel.number - 1);
    setPlaybackError(null);
    setInvalidNumber(false);
    numberInputRef.current = '';
    setNumberInput('');
    if (numberTimerRef.current) {
      clearTimeout(numberTimerRef.current);
      numberTimerRef.current = null;
    }
    showChannelOSD(channel);
    void AsyncStorage.setItem(STORAGE_KEY, channel.id).catch(() => {});
  }, [showChannelOSD]);

  const scrollToChannelIndex = useCallback((index: number) => {
    requestAnimationFrame(() => {
      try {
        listRef.current?.scrollToIndex({
          index,
          animated: true,
          viewPosition: 0.4,
        });
      } catch {
        listRef.current?.scrollToOffset({
          offset: index * 58,
          animated: true,
        });
      }
    });
  }, []);

  const toggleOverlay = useCallback(() => {
    setOverlayOpen((prev) => {
      const nextState = !prev;
      if (nextState && currentChannel) {
        const idx = currentChannel.number - 1;
        setSelectedIndex(idx);
        scrollToChannelIndex(idx);
      }
      return nextState;
    });
  }, [currentChannel, scrollToChannelIndex]);

  useEffect(() => {
    let active = true;
    const restoreChannel = async () => {
      let savedId: string | null = null;
      try {
        savedId = await AsyncStorage.getItem(STORAGE_KEY);
      } catch {}

      if (active) {
        const savedChannel = channels.find((channel) => channel.id === savedId);
        const initialChannel = savedChannel ?? channels[0];
        if (initialChannel) {
          setCurrentId(initialChannel.id);
          setSelectedIndex(initialChannel.number - 1);
          showChannelOSD(initialChannel);
        }
      }
    };

    void restoreChannel();
    return () => {
      active = false;
    };
  }, [showChannelOSD]);

  const changeChannelByStep = useCallback((step: number) => {
    const currentIndex = (currentChannel?.number ?? 1) - 1;
    let nextIndex = currentIndex + step;
    if (nextIndex < 0) nextIndex = channels.length - 1;
    if (nextIndex >= channels.length) nextIndex = 0;
    const nextChan = channels[nextIndex];
    if (nextChan) {
      commitChannel(nextChan);
      setSelectedIndex(nextIndex);
      if (overlayOpen) scrollToChannelIndex(nextIndex);
    }
  }, [commitChannel, currentChannel?.number, overlayOpen, scrollToChannelIndex]);

  const moveSelection = useCallback((step: number) => {
    setSelectedIndex((prev) => {
      const nextIndex = Math.max(0, Math.min(channels.length - 1, prev + step));
      scrollToChannelIndex(nextIndex);
      return nextIndex;
    });
  }, [scrollToChannelIndex]);

  const appendChannelDigit = useCallback((digit: string) => {
    const nextInput = `${numberInputRef.current}${digit}`;
    numberInputRef.current = nextInput;
    setNumberInput(nextInput);
    setInvalidNumber(false);
    if (numberTimerRef.current) clearTimeout(numberTimerRef.current);

    numberTimerRef.current = setTimeout(() => {
      const channelNumber = parseInt(numberInputRef.current, 10);
      const channel = channels.find((c) => c.number === channelNumber);
      if (channel) {
        commitChannel(channel);
        return;
      }
      setInvalidNumber(true);
      numberTimerRef.current = setTimeout(() => {
        numberInputRef.current = '';
        setNumberInput('');
        setInvalidNumber(false);
        numberTimerRef.current = null;
      }, 1500);
    }, 3000);
  }, [commitChannel]);

  const handleRemoteKey = useCallback((eventData: number | { keyCode: number; action: number; digit?: string }) => {
    const keyCode = typeof eventData === 'number' ? eventData : eventData.keyCode;
    const action = typeof eventData === 'number' ? 0 : eventData.action;

    if (keyCode === 85 || keyCode === 126 || keyCode === 127) {
      if (action === 0) {
        if (!longPressTimerRef.current) {
          longPressTimerRef.current = setTimeout(() => {
            triggerAppUpdate();
            longPressTimerRef.current = null;
          }, 1500);
        }
      } else if (action === 1) {
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
      }
      return;
    }

    if (action !== 0) return;

    const digit = digitForRemoteKey(eventData);
    if (digit !== null) {
      appendChannelDigit(digit);
      return;
    }

    // Arrow Down (20) / Arrow Up (19)
    if (keyCode === 20) {
      if (overlayOpen) {
        moveSelection(1);
      } else {
        changeChannelByStep(1);
      }
      return;
    }

    if (keyCode === 19) {
      if (overlayOpen) {
        moveSelection(-1);
      } else {
        changeChannelByStep(-1);
      }
      return;
    }

    // Channel Up (166) / Channel Down (167)
    if (keyCode === 166 || keyCode === 167) {
      const step = keyCode === 167 ? 1 : -1;
      changeChannelByStep(step);
      return;
    }

    // OK / Enter / Center button (23, 66, 160)
    if (keyCode === 23 || keyCode === 66 || keyCode === 160) {
      if (numberInputRef.current) {
        if (numberTimerRef.current) {
          clearTimeout(numberTimerRef.current);
          numberTimerRef.current = null;
        }
        const channelNumber = parseInt(numberInputRef.current, 10);
        const channel = channels.find((c) => c.number === channelNumber);
        if (channel) {
          commitChannel(channel);
        } else {
          setInvalidNumber(true);
          setTimeout(() => {
            numberInputRef.current = '';
            setNumberInput('');
            setInvalidNumber(false);
          }, 1500);
        }
        return;
      }

      if (overlayOpen) {
        const channel = channels[selectedIndex];
        if (channel) {
          commitChannel(channel);
          setOverlayOpen(false);
        }
      } else {
        toggleOverlay();
      }
      return;
    }
  }, [
    appendChannelDigit,
    changeChannelByStep,
    commitChannel,
    moveSelection,
    overlayOpen,
    selectedIndex,
    toggleOverlay,
    triggerAppUpdate,
  ]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = DeviceEventEmitter.addListener(
      REMOTE_KEY_EVENT,
      (data: any) => handleRemoteKey(data),
    );
    return () => subscription.remove();
  }, [handleRemoteKey]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      const keyCode = webKeyCode(event.key);
      if (keyCode === null) return;
      event.preventDefault();
      event.stopPropagation();
      handleRemoteKey({ keyCode, action: 0 });
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const keyCode = webKeyCode(event.key);
      if (keyCode === null) return;
      handleRemoteKey({ keyCode, action: 1 });
    };
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('keyup', onKeyUp, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('keyup', onKeyUp, true);
    };
  }, [handleRemoteKey]);

  useEffect(() => {
    if (!overlayOpen) return;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        setOverlayOpen(false);
        return true;
      },
    );
    return () => subscription.remove();
  }, [overlayOpen]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'background' || nextAppState === 'inactive') {
        if (numberTimerRef.current) {
          clearTimeout(numberTimerRef.current);
          numberTimerRef.current = null;
        }
        numberInputRef.current = '';
        setNumberInput('');
        setInvalidNumber(false);
      }
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => () => {
    if (numberTimerRef.current) clearTimeout(numberTimerRef.current);
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    if (osdTimerRef.current) clearTimeout(osdTimerRef.current);
  }, []);

  const renderOverlayChannel = useCallback(
    ({ item, index }: { item: Channel; index: number }) => {
      const isPlaying = item.id === currentChannel?.id;
      const isSelected = index === selectedIndex;

      return (
        <Pressable
          accessibilityRole="button"
          focusable
          onFocus={() => setSelectedIndex(index)}
          onPress={() => {
            commitChannel(item);
            setOverlayOpen(false);
          }}
          style={[
            styles.overlayRow,
            isSelected && styles.overlayRowSelected,
          ]}
          testID={`channel-overlay-${item.number}`}
        >
          <Text style={[styles.overlayNum, isSelected && styles.selectedText]}>
            {item.number}
          </Text>
          <View style={[styles.channelLogoBadge, isSelected && styles.logoBadgeSelected]}>
            <Feather name="tv" size={15} color={isSelected ? theme.primary : '#FFFFFF'} />
          </View>
          <Text
            numberOfLines={1}
            style={[styles.overlayName, isSelected && styles.selectedText]}
          >
            {item.name}
          </Text>
          {isPlaying ? <View style={styles.playingLiveDot} /> : null}
        </Pressable>
      );
    },
    [commitChannel, currentChannel?.id, selectedIndex],
  );

  const overlayWidth = Math.min(width * 0.42, 420);

  return (
    <View style={styles.fullscreenScreen}>
      <StatusBar hidden translucent />

      {/* Top-Level Visible Channel Number Search Overlay */}
      {numberInput || invalidNumber ? (
        <View pointerEvents="none" style={styles.numberEntryOverlay}>
          <Text style={styles.numberEntryValue}>
            {invalidNumber ? numberInput : `CH ${numberInput}`}
          </Text>
          <Text style={styles.numberEntryLabel}>
            {invalidNumber ? 'CHANNEL NOT FOUND' : 'TUNING IN (3s)'}
          </Text>
        </View>
      ) : null}

      {/* Top-Level Channel Info OSD Banner */}
      {currentChannelOSD && !numberInput && !invalidNumber && !overlayOpen ? (
        <View pointerEvents="none" style={styles.channelOSDBanner}>
          <View style={styles.liveDot} />
          <Text style={styles.channelOSDNum}>
            CH {String(currentChannelOSD.number).padStart(2, '0')}
          </Text>
          <Text style={styles.channelOSDText}>
            {currentChannelOSD.name}
          </Text>
        </View>
      ) : null}

      {/* Top-Level App Update Status Overlay */}
      {updateStatus ? (
        <View style={styles.updateStatusOverlay} pointerEvents="none">
          <Feather name="download-cloud" size={18} color={theme.primaryForeground} />
          <Text style={styles.updateStatusText}>{updateStatus}</Text>
        </View>
      ) : null}

      {/* True Full-Screen Player View (always playing underneath) */}
      <View style={styles.fullscreenPlayerFrame}>
        {currentChannel ? (
          <PlayerSurface
            streamUrl={currentChannel.url}
            remoteEnabled={!overlayOpen}
            onError={setPlaybackError}
          />
        ) : null}
        {playbackError ? (
          <View style={styles.errorOverlay}>
            <Feather name="wifi-off" size={23} color={theme.destructive} />
            <Text style={styles.errorTitle}>Stream unavailable</Text>
            <Text style={styles.errorCopy}>{playbackError}</Text>
          </View>
        ) : null}
      </View>

      {/* Left-Side Translucent Channel List Overlay (70% opacity) */}
      {overlayOpen ? (
        <View style={[styles.leftOverlayContainer, { width: overlayWidth }]}>
          <View style={styles.overlayHeader}>
            <Text style={styles.overlayBrandText}>CEBU CABLE IPTV</Text>
            <Text style={styles.overlayCategoryText}>
              All Channels ({channels.length})
            </Text>
          </View>
          <FlatList
            ref={listRef}
            data={channels}
            keyExtractor={(item) => item.id}
            renderItem={renderOverlayChannel}
            initialNumToRender={14}
            windowSize={10}
            maxToRenderPerBatch={14}
            getItemLayout={(_, index) => ({
              length: 58,
              offset: 58 * index,
              index,
            })}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.overlayListContent}
          />
          <View style={styles.overlayFooter}>
            <Text style={styles.footerCreditsText}>
              Developed and maintained by Paul David Caburnay
            </Text>
            <Text style={styles.footerVersionText}>
              © 2026 Made with dedication and passion v{CURRENT_VERSION}
            </Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fullscreenScreen: {
    flex: 1,
    backgroundColor: theme.background,
    padding: 0,
    margin: 0,
    width: '100%',
    height: '100%',
  },
  fullscreenPlayerFrame: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: theme.playerBlack,
  },
  leftOverlayContainer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(10, 15, 30, 0.70)',
    paddingTop: 36,
    paddingBottom: 20,
    paddingHorizontal: 22,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.12)',
    zIndex: 9999,
    elevation: 999,
  },
  overlayHeader: {
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  overlayBrandText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  overlayCategoryText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
    letterSpacing: 0.5,
  },
  overlayListContent: {
    paddingVertical: 6,
  },
  overlayRow: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    marginBottom: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  overlayRowSelected: {
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(255, 255, 255, 0.20)',
  },
  overlayNum: {
    width: 28,
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  channelLogoBadge: {
    width: 36,
    height: 32,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoBadgeSelected: {
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
  },
  overlayName: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  selectedText: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  playingLiveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.primary,
    marginRight: 4,
  },
  overlayFooter: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    paddingTop: 12,
    marginTop: 10,
    paddingHorizontal: 4,
  },
  footerCreditsText: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 10,
    fontWeight: '600',
  },
  footerVersionText: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
  },
  numberEntryOverlay: {
    position: 'absolute',
    top: 40,
    right: 40,
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 2.5,
    borderColor: theme.primary,
    backgroundColor: 'rgba(10, 15, 30, 0.95)',
    paddingHorizontal: 32,
    paddingVertical: 18,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    zIndex: 99999,
    elevation: 999,
  },
  numberEntryValue: {
    color: theme.primary,
    fontSize: 48,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    letterSpacing: 2,
  },
  numberEntryLabel: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginTop: 4,
  },
  channelOSDBanner: {
    position: 'absolute',
    top: 40,
    left: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: theme.primary,
    backgroundColor: 'rgba(10, 15, 30, 0.95)',
    paddingHorizontal: 24,
    paddingVertical: 14,
    shadowColor: theme.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    zIndex: 99998,
    elevation: 998,
  },
  channelOSDNum: {
    color: theme.primary,
    fontSize: 28,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    letterSpacing: 1,
  },
  channelOSDText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: theme.primary,
  },
  updateStatusOverlay: {
    position: 'absolute',
    top: 40,
    left: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.primary,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    zIndex: 99999,
    elevation: 999,
  },
  updateStatusText: {
    color: theme.primaryForeground,
    fontSize: 14,
    fontWeight: '700',
  },
  errorOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: theme.scrim,
  },
  errorTitle: {
    color: theme.foreground,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 10,
  },
  errorCopy: {
    color: theme.mutedForeground,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 6,
    maxWidth: 350,
  },
});
