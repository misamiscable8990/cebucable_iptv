import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  BackHandler,
  DeviceEventEmitter,
  Platform,
  Pressable,
  StyleSheet,
  Text,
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
const CHANNELS_PER_PAGE = 9;
const COLUMNS = 3;
const ROWS = 3;

export type HealthStatus =
  | 'ACTIVE'
  | 'NO_SIGNAL'
  | 'NO_VIDEO'
  | 'FREEZING'
  | 'AUDIO_ONLY'
  | 'UNSTABLE'
  | 'TUNING';

type HealthRecord = {
  status: HealthStatus;
  detail: string;
};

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

  const [currentPage, setCurrentPage] = useState(0);
  const [focusedCellIndex, setFocusedCellIndex] = useState(0); // 0..8 in page
  const [channelHealth, setChannelHealth] = useState<Record<string, HealthRecord>>({});
  const [fullScreenChannel, setFullScreenChannel] = useState<Channel | null>(null);
  const [numberInput, setNumberInput] = useState('');
  const [invalidNumber, setInvalidNumber] = useState(false);
  const [currentChannelOSD, setCurrentChannelOSD] = useState<Channel | null>(null);

  const numberInputRef = useRef('');
  const numberTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const osdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const totalPages = Math.ceil(channels.length / CHANNELS_PER_PAGE);

  // Channels on current page (9 channels per page)
  const pageChannels = useMemo(() => {
    const start = currentPage * CHANNELS_PER_PAGE;
    return channels.slice(start, start + CHANNELS_PER_PAGE);
  }, [currentPage]);

  const activeCount = useMemo(() => {
    return pageChannels.filter((c) => {
      const st = channelHealth[c.id]?.status;
      return st === 'ACTIVE' || !st;
    }).length;
  }, [channelHealth, pageChannels]);

  const issueCount = useMemo(() => {
    return pageChannels.length - activeCount;
  }, [activeCount, pageChannels.length]);

  const showChannelOSD = useCallback((channel: Channel) => {
    setCurrentChannelOSD(channel);
    if (osdTimerRef.current) clearTimeout(osdTimerRef.current);
    osdTimerRef.current = setTimeout(() => {
      setCurrentChannelOSD(null);
      osdTimerRef.current = null;
    }, 3500);
  }, []);

  const handleHealthUpdate = useCallback((channelId: string, status: string, detail: string) => {
    setChannelHealth((prev) => ({
      ...prev,
      [channelId]: {
        status: (status as HealthStatus) || 'ACTIVE',
        detail: detail || 'Stream active',
      },
    }));
  }, []);

  const commitChannel = useCallback((channel: Channel) => {
    const page = Math.floor((channel.number - 1) / CHANNELS_PER_PAGE);
    const cellIdx = (channel.number - 1) % CHANNELS_PER_PAGE;
    setCurrentPage(page);
    setFocusedCellIndex(cellIdx);
    setFullScreenChannel(channel);
    showChannelOSD(channel);
    numberInputRef.current = '';
    setNumberInput('');
    setInvalidNumber(false);
    if (numberTimerRef.current) {
      clearTimeout(numberTimerRef.current);
      numberTimerRef.current = null;
    }
    void AsyncStorage.setItem(STORAGE_KEY, channel.id).catch(() => {});
  }, [showChannelOSD]);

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
          const page = Math.floor((initialChannel.number - 1) / CHANNELS_PER_PAGE);
          const cellIdx = (initialChannel.number - 1) % CHANNELS_PER_PAGE;
          setCurrentPage(page);
          setFocusedCellIndex(cellIdx);
        }
      }
    };

    void restoreChannel();
    return () => {
      active = false;
    };
  }, []);

  const changePageByStep = useCallback((step: number) => {
    setCurrentPage((prev) => {
      let nextPage = prev + step;
      if (nextPage < 0) nextPage = totalPages - 1;
      if (nextPage >= totalPages) nextPage = 0;
      return nextPage;
    });
    setFocusedCellIndex(0);
  }, [totalPages]);

  const moveGridFocus = useCallback((deltaCol: number, deltaRow: number) => {
    setFocusedCellIndex((prev) => {
      const col = prev % COLUMNS;
      const row = Math.floor(prev / COLUMNS);

      let nextCol = col + deltaCol;
      let nextRow = row + deltaRow;

      if (nextCol < 0) {
        changePageByStep(-1);
        return COLUMNS - 1 + row * COLUMNS;
      }
      if (nextCol >= COLUMNS) {
        changePageByStep(1);
        return row * COLUMNS;
      }
      if (nextRow < 0) nextRow = ROWS - 1;
      if (nextRow >= ROWS) nextRow = 0;

      const nextIndex = nextRow * COLUMNS + nextCol;
      return Math.min(pageChannels.length - 1, nextIndex);
    });
  }, [changePageByStep, pageChannels.length]);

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

    // Full-screen inspect navigation
    if (fullScreenChannel) {
      if (keyCode === 20 || keyCode === 167) {
        const nextNum = fullScreenChannel.number >= channels.length ? 1 : fullScreenChannel.number + 1;
        const nextChan = channels.find((c) => c.number === nextNum);
        if (nextChan) commitChannel(nextChan);
        return;
      }
      if (keyCode === 19 || keyCode === 166) {
        const prevNum = fullScreenChannel.number <= 1 ? channels.length : fullScreenChannel.number - 1;
        const prevChan = channels.find((c) => c.number === prevNum);
        if (prevChan) commitChannel(prevChan);
        return;
      }
      if (keyCode === 23 || keyCode === 66 || keyCode === 160) {
        showChannelOSD(fullScreenChannel);
        return;
      }
      return;
    }

    // Real-Time Health Monitor Grid Navigation (3 Columns x 3 Rows)
    if (keyCode === 19) moveGridFocus(0, -1); // Up
    if (keyCode === 20) moveGridFocus(0, 1);  // Down
    if (keyCode === 21) moveGridFocus(-1, 0); // Left
    if (keyCode === 22) moveGridFocus(1, 0);  // Right

    // Page Up (166) / Page Down (167)
    if (keyCode === 166) changePageByStep(-1);
    if (keyCode === 167) changePageByStep(1);

    // OK / Enter button on grid cell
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

      const selectedChannel = pageChannels[focusedCellIndex];
      if (selectedChannel) {
        setFullScreenChannel(selectedChannel);
        showChannelOSD(selectedChannel);
      }
    }
  }, [
    appendChannelDigit,
    changePageByStep,
    commitChannel,
    focusedCellIndex,
    fullScreenChannel,
    moveGridFocus,
    pageChannels,
    showChannelOSD,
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
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (fullScreenChannel) {
          setFullScreenChannel(null);
          return true;
        }
        return false;
      },
    );
    return () => subscription.remove();
  }, [fullScreenChannel]);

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

  const pageStartChannelNum = currentPage * CHANNELS_PER_PAGE + 1;
  const pageEndChannelNum = Math.min(
    channels.length,
    (currentPage + 1) * CHANNELS_PER_PAGE,
  );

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
      {currentChannelOSD && !numberInput && !invalidNumber ? (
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

      {/* Full-Screen Video Stream Inspect Mode */}
      {fullScreenChannel ? (
        <View style={styles.fullscreenPlayerFrame}>
          <PlayerSurface
            streamUrl={fullScreenChannel.url}
            remoteEnabled={true}
            videoDisabled={false}
            onError={() => {}}
          />
        </View>
      ) : (
        /* Real-Time IPTV Multicast Channel Health Monitor Dashboard (3 Columns x 3 Rows) */
        <View style={styles.monitorContainer}>
          {/* Dashboard Header Bar */}
          <View style={styles.monitorHeader}>
            <View style={styles.brandContainer}>
              <View style={styles.cctvIconBadge}>
                <Feather name="activity" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.monitorTitle}>CEBU CABLE IPTV — MULTICAST HEALTH MONITOR</Text>
            </View>

            <View style={styles.monitorMeta}>
              <View style={styles.pageBadge}>
                <Text style={styles.pageBadgeText}>
                  PAGE {currentPage + 1} / {totalPages} (CH {pageStartChannelNum} - CH {pageEndChannelNum})
                </Text>
              </View>
              <View style={styles.healthStatsBadge}>
                <View style={styles.greenDot} />
                <Text style={styles.healthText}>{activeCount} ACTIVE</Text>
                {issueCount > 0 ? (
                  <>
                    <View style={styles.redDot} />
                    <Text style={styles.errorHealthText}>{issueCount} ISSUES DETECTED</Text>
                  </>
                ) : null}
              </View>
            </View>
          </View>

          {/* 9-Channel Health Monitoring Grid (3 Columns x 3 Rows) */}
          <View style={styles.gridContainer}>
            {pageChannels.map((item, index) => {
              const isFocused = index === focusedCellIndex;
              const record = channelHealth[item.id] || { status: 'ACTIVE', detail: 'Multicast packets active' };
              const status = record.status;

              const badgeColor =
                status === 'ACTIVE'
                  ? '#10B981'
                  : status === 'NO_SIGNAL'
                  ? '#EF4444'
                  : status === 'NO_VIDEO'
                  ? '#F97316'
                  : status === 'FREEZING'
                  ? '#06B6D4'
                  : status === 'AUDIO_ONLY'
                  ? '#EAB308'
                  : status === 'UNSTABLE'
                  ? '#EC4899'
                  : '#38BDF8';

              const ipAddress = item.url.replace('udp://@', '');

              return (
                <Pressable
                  key={item.id}
                  focusable
                  onFocus={() => setFocusedCellIndex(index)}
                  onPress={() => {
                    setFullScreenChannel(item);
                    showChannelOSD(item);
                  }}
                  style={[
                    styles.gridCell,
                    isFocused && styles.gridCellFocused,
                    status !== 'ACTIVE' && status !== 'TUNING' && { borderColor: badgeColor },
                  ]}
                >
                  {/* Headless Stream Prober */}
                  <View style={styles.hiddenProber}>
                    <PlayerSurface
                      streamUrl={item.url}
                      remoteEnabled={false}
                      videoDisabled={true}
                      onError={() => handleHealthUpdate(item.id, 'NO_SIGNAL', 'No UDP multicast signal')}
                      onHealthUpdate={(st, dt) => handleHealthUpdate(item.id, st, dt)}
                    />
                  </View>

                  {/* 3x3 Grid Cell Display */}
                  <View style={styles.cellHeader}>
                    <Text style={[styles.cellNum, isFocused && styles.textCyan]}>
                      CH {String(item.number).padStart(2, '0')}
                    </Text>
                    <Text numberOfLines={1} style={styles.cellName}>
                      {item.name}
                    </Text>
                  </View>

                  <View style={styles.cellBody}>
                    <Text style={styles.cellIpText}>{ipAddress}</Text>

                    <View style={[styles.statusBadge, { backgroundColor: badgeColor }]}>
                      <Text style={styles.statusBadgeText}>{status}</Text>
                    </View>

                    <Text numberOfLines={2} style={styles.statusDetailText}>
                      {record.detail}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          {/* Dashboard Footer Bar */}
          <View style={styles.monitorFooter}>
            <Text style={styles.footerGuideText}>
              D-Pad Arrows: Navigate Grid · OK: Fullscreen Inspect · CH UP/DOWN: Switch Page
            </Text>
            <Text style={styles.footerBrandText}>
              Developed & Maintained by Paul David Caburnay · © 2026 Made with dedication and passion v{CURRENT_VERSION}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fullscreenScreen: {
    flex: 1,
    backgroundColor: '#050811',
    padding: 0,
    margin: 0,
    width: '100%',
    height: '100%',
  },
  fullscreenPlayerFrame: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#000000',
  },
  hiddenProber: {
    width: 1,
    height: 1,
    position: 'absolute',
    opacity: 0.01,
  },
  monitorContainer: {
    flex: 1,
    paddingTop: 10,
    paddingBottom: 8,
    paddingHorizontal: 12,
    justifyContent: 'space-between',
  },
  monitorHeader: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
  },
  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cctvIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#0EA5E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  monitorTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  monitorMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pageBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pageBadgeText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  healthStatsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(10, 15, 30, 0.85)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  greenDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  redDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#EF4444',
    marginLeft: 6,
  },
  healthText: {
    color: '#10B981',
    fontSize: 11,
    fontWeight: '800',
  },
  errorHealthText: {
    color: '#EF4444',
    fontSize: 11,
    fontWeight: '800',
  },
  gridContainer: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginVertical: 4,
  },
  gridCell: {
    width: '32.4%',
    height: '31.8%',
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    backgroundColor: '#0F172A',
    overflow: 'hidden',
    padding: 10,
    justifyContent: 'space-between',
  },
  gridCellFocused: {
    borderColor: '#38BDF8',
    borderWidth: 3,
    backgroundColor: '#1E293B',
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 10,
    elevation: 10,
  },
  cellHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  cellNum: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    marginRight: 6,
  },
  textCyan: {
    color: '#38BDF8',
  },
  cellName: {
    flex: 1,
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '800',
  },
  cellBody: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cellIpText: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 6,
  },
  statusBadgeText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  statusDetailText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  monitorFooter: {
    height: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.10)',
    paddingTop: 4,
  },
  footerGuideText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
  },
  footerBrandText: {
    color: '#38BDF8',
    fontSize: 10,
    fontWeight: '800',
  },
  numberEntryOverlay: {
    position: 'absolute',
    top: 40,
    right: 40,
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 2.5,
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(10, 15, 30, 0.95)',
    paddingHorizontal: 32,
    paddingVertical: 18,
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.6,
    shadowRadius: 16,
    zIndex: 99999,
    elevation: 999,
  },
  numberEntryValue: {
    color: '#38BDF8',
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
    borderColor: '#38BDF8',
    backgroundColor: 'rgba(10, 15, 30, 0.95)',
    paddingHorizontal: 24,
    paddingVertical: 14,
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    zIndex: 99998,
    elevation: 998,
  },
  channelOSDNum: {
    color: '#38BDF8',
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
    backgroundColor: '#38BDF8',
  },
  updateStatusOverlay: {
    position: 'absolute',
    top: 40,
    left: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#38BDF8',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    zIndex: 99999,
    elevation: 999,
  },
  updateStatusText: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
  },
});
