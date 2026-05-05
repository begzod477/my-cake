import { StatusBar } from 'expo-status-bar';
import { GLView } from 'expo-gl';
import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { createOrder, fetchOrder, fetchOrderList, getApiTargetDebugLabel, RemoteOrder, RemoteOrderStatus } from './src/api/ordersApi';
import { CakeScene } from './src/components/CakeScene';
import {
  COLOR_SWATCHES,
  DECORATION_OPTIONS,
  DEFAULT_LAYER_COUNT,
  FILLING_LOOKUP,
  FILLING_OPTIONS,
  FLAVOR_LOOKUP,
  FLAVOR_OPTIONS,
  FROSTING_LOOKUP,
  FROSTING_OPTIONS,
  INGREDIENT_OPTIONS,
  MAX_LAYERS,
  MIN_LAYERS,
  TOPPER_OPTIONS,
} from './src/data/cakeOptions';
import {
  buildLayers,
  calculatePrice,
  clampLayerCount,
  collectIngredientSummary,
  estimatePrepMinutes,
  estimateServings,
  syncLayers,
} from './src/utils/cakeCalculations';
import {
  CakeLayer,
  CakeSelectionState,
  DecorationId,
  FillingId,
  FlavorId,
  FrostingId,
  IngredientId,
  TopperId,
} from './src/types/cake';

const DEFAULT_FROSTING_ID: FrostingId = 'buttercream';
const DEFAULT_FILLING_ID: FillingId = 'vanilla-cream';
const DEFAULT_TOPPER_ID: TopperId = 'none';
const DEFAULT_ROTATION_X = -0.1;
const DEFAULT_ROTATION_Y = 0.4;
const DEFAULT_CAMERA_DISTANCE = 5.7;
const MIN_CAMERA_DISTANCE = 4.5;
const MAX_CAMERA_DISTANCE = 8.7;
const MIN_ROTATION_X = -0.6;
const MAX_ROTATION_X = 0.35;
const ROTATION_Y_SENSITIVITY = 0.01;
const ROTATION_X_SENSITIVITY = 0.006;
const PINCH_ZOOM_SENSITIVITY = 0.012;

type PanelId = 'build' | 'finish' | 'extras' | 'orders' | 'summary';

interface RotationState {
  x: number;
  y: number;
}

interface PanelOption {
  id: PanelId;
  label: string;
  hint: string;
}

const PANEL_OPTIONS: PanelOption[] = [
  { id: 'build', label: 'Build', hint: 'Set layer count, flavor and sponge colors.' },
  { id: 'finish', label: 'Finish', hint: 'Pick frosting style, color and filling.' },
  { id: 'extras', label: 'Extras', hint: 'Decorations, topper and dietary preferences.' },
  { id: 'summary', label: 'Summary', hint: 'Review your cake profile and ingredient list.' },
];

const FILLING_PREVIEW_COLORS: Record<FillingId, string> = {
  none: '#F9EEDF',
  'vanilla-cream': '#F8EAD5',
  'strawberry-jam': '#C04563',
  'lemon-curd': '#F7D35E',
  'chocolate-mousse': '#6A432F',
};

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

const touchDistance = (touches: readonly { pageX: number; pageY: number }[]): number => {
  if (touches.length < 2) {
    return 0;
  }

  const [first, second] = touches;
  const dx = first.pageX - second.pageX;
  const dy = first.pageY - second.pageY;
  return Math.sqrt(dx * dx + dy * dy);
};

const toggleFromArray = <T extends string>(items: T[], value: T): T[] => {
  return items.includes(value) ? items.filter((item) => item !== value) : [...items, value];
};

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const fileReader = new FileReader();

    fileReader.onerror = () => {
      reject(new Error('Failed to read captured model image.'));
    };

    fileReader.onloadend = () => {
      if (typeof fileReader.result === 'string') {
        resolve(fileReader.result);
        return;
      }
      reject(new Error('Captured model image is not available.'));
    };

    fileReader.readAsDataURL(blob);
  });

const captureModelBase64 = async (contextId: number): Promise<string> => {
  const snapshot = await GLView.takeSnapshotAsync(contextId, {
    format: 'jpeg',
    compress: 0.8,
  });

  const snapshotUri =
    typeof snapshot.localUri === 'string' && snapshot.localUri
      ? snapshot.localUri
      : typeof snapshot.uri === 'string'
        ? snapshot.uri
        : '';

  if (!snapshotUri) {
    throw new Error('Snapshot returned no image path.');
  }

  const response = await fetch(snapshotUri);
  if (!response.ok) {
    throw new Error(`Unable to read snapshot image (${response.status}).`);
  }

  const blob = await response.blob();
  return blobToDataUrl(blob);
};

const Section = ({ title, children }: { title: string; children: ReactNode }) => {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
};

const MetricCard = ({ label, value }: { label: string; value: string }) => {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
};

const SelectChip = ({
  label,
  selected,
  onPress,
  price,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  price?: number;
}) => {
  const priceSuffix = price ? ` +$${price}` : '';

  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected ? styles.chipSelected : null]}
      android_ripple={{ color: '#E9D6C8' }}
    >
      <Text style={[styles.chipText, selected ? styles.chipTextSelected : null]}>{`${label}${priceSuffix}`}</Text>
    </Pressable>
  );
};

const ColorSwatch = ({
  color,
  selected,
  onPress,
}: {
  color: string;
  selected: boolean;
  onPress: () => void;
}) => {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.swatchButton, selected ? styles.swatchButtonSelected : null]}
      android_ripple={{ color: '#E4D0C1' }}
    >
      <View style={[styles.swatch, { backgroundColor: color }]} />
    </Pressable>
  );
};

const SummaryRow = ({ label, value }: { label: string; value: string }) => {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  );
};

export default function App() {
  const [layerCount, setLayerCount] = useState<number>(DEFAULT_LAYER_COUNT);
  const [layers, setLayers] = useState<CakeLayer[]>(() => buildLayers(DEFAULT_LAYER_COUNT));
  const [frostingId, setFrostingId] = useState<FrostingId>(DEFAULT_FROSTING_ID);
  const [frostingColor, setFrostingColor] = useState<string>('#F8E8D8');
  const [fillingId, setFillingId] = useState<FillingId>(DEFAULT_FILLING_ID);
  const [decorationIds, setDecorationIds] = useState<DecorationId[]>(['fresh-berries']);
  const [ingredientIds, setIngredientIds] = useState<IngredientId[]>([]);
  const [topperId, setTopperId] = useState<TopperId>(DEFAULT_TOPPER_ID);
  const [cakeRotation, setCakeRotation] = useState<RotationState>({
    x: DEFAULT_ROTATION_X,
    y: DEFAULT_ROTATION_Y,
  });
  const [cameraDistance, setCameraDistance] = useState<number>(DEFAULT_CAMERA_DISTANCE);
  const [activePanel, setActivePanel] = useState<PanelId>('build');
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [customerName, setCustomerName] = useState<string>('Cake Studio Customer');
  const [customerPhone, setCustomerPhone] = useState<string>('+998 90 123 45 67');
  const [orderLink, setOrderLink] = useState<string>('link.tld/order/id/s673hgjd');
  const [glContextId, setGlContextId] = useState<number | null>(null);
  const [activeOrder, setActiveOrder] = useState<RemoteOrder | null>(null);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);
  const [isCapturingModel, setIsCapturingModel] = useState<boolean>(false);
  const [isRefreshingOrder, setIsRefreshingOrder] = useState<boolean>(false);
  const [orderError, setOrderError] = useState<string>('');
  const [orderSuccess, setOrderSuccess] = useState<string>('');

  const rotationRef = useRef<RotationState>({ x: DEFAULT_ROTATION_X, y: DEFAULT_ROTATION_Y });
  const zoomRef = useRef<number>(DEFAULT_CAMERA_DISTANCE);
  const startRotationRef = useRef<RotationState>({ x: DEFAULT_ROTATION_X, y: DEFAULT_ROTATION_Y });
  const pinchStartDistanceRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(DEFAULT_CAMERA_DISTANCE);
  const isPinchingRef = useRef<boolean>(false);

  const resetViewer = () => {
    const resetRotation = { x: DEFAULT_ROTATION_X, y: DEFAULT_ROTATION_Y };
    rotationRef.current = resetRotation;
    zoomRef.current = DEFAULT_CAMERA_DISTANCE;
    setCakeRotation(resetRotation);
    setCameraDistance(DEFAULT_CAMERA_DISTANCE);
  };

  const viewerPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onMoveShouldSetPanResponder: (_, gestureState) =>
          Math.abs(gestureState.dx) > 2 || Math.abs(gestureState.dy) > 2,
        onPanResponderGrant: (event) => {
          startRotationRef.current = rotationRef.current;

          const touches = event.nativeEvent.touches;
          if (touches.length >= 2) {
            isPinchingRef.current = true;
            pinchStartDistanceRef.current = touchDistance(touches);
            pinchStartZoomRef.current = zoomRef.current;
          } else {
            isPinchingRef.current = false;
            pinchStartDistanceRef.current = null;
          }
        },
        onPanResponderMove: (event, gestureState) => {
          const touches = event.nativeEvent.touches;

          if (touches.length >= 2) {
            const currentDistance = touchDistance(touches);

            if (!isPinchingRef.current || !pinchStartDistanceRef.current) {
              isPinchingRef.current = true;
              pinchStartDistanceRef.current = currentDistance;
              pinchStartZoomRef.current = zoomRef.current;
              return;
            }

            const distanceDelta = currentDistance - pinchStartDistanceRef.current;
            const nextCameraDistance = clamp(
              pinchStartZoomRef.current - distanceDelta * PINCH_ZOOM_SENSITIVITY,
              MIN_CAMERA_DISTANCE,
              MAX_CAMERA_DISTANCE,
            );

            if (Math.abs(nextCameraDistance - zoomRef.current) > 0.005) {
              zoomRef.current = nextCameraDistance;
              setCameraDistance(nextCameraDistance);
            }
            return;
          }

          if (isPinchingRef.current) {
            isPinchingRef.current = false;
            pinchStartDistanceRef.current = null;
            startRotationRef.current = rotationRef.current;
          }

          const nextRotation: RotationState = {
            x: clamp(
              startRotationRef.current.x + gestureState.dy * ROTATION_X_SENSITIVITY,
              MIN_ROTATION_X,
              MAX_ROTATION_X,
            ),
            y: startRotationRef.current.y + gestureState.dx * ROTATION_Y_SENSITIVITY,
          };

          if (
            Math.abs(nextRotation.x - rotationRef.current.x) > 0.001 ||
            Math.abs(nextRotation.y - rotationRef.current.y) > 0.001
          ) {
            rotationRef.current = nextRotation;
            setCakeRotation(nextRotation);
          }
        },
        onPanResponderRelease: () => {
          isPinchingRef.current = false;
          pinchStartDistanceRef.current = null;
        },
        onPanResponderTerminate: () => {
          isPinchingRef.current = false;
          pinchStartDistanceRef.current = null;
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );

  const selection = useMemo<CakeSelectionState>(
    () => ({
      layerCount,
      layers,
      frostingId,
      frostingColor,
      fillingId,
      decorationIds,
      ingredientIds,
      topperId,
    }),
    [layerCount, layers, frostingId, frostingColor, fillingId, decorationIds, ingredientIds, topperId],
  );

  const totalPrice = useMemo(() => calculatePrice(selection), [selection]);
  const prepMinutes = useMemo(() => estimatePrepMinutes(selection), [selection]);
  const ingredientSummary = useMemo(() => collectIngredientSummary(selection), [selection]);

  const servings = estimateServings(layerCount);
  const prepHours = Math.floor(prepMinutes / 60);
  const prepRemainder = prepMinutes % 60;
  const prepLabel = prepHours > 0 ? `${prepHours}h ${prepRemainder}m` : `${prepRemainder}m`;

  const frostingFinish = FROSTING_LOOKUP[frostingId].finish;
  const fillingLabel = FILLING_LOOKUP[fillingId].label;
  const panelHint = PANEL_OPTIONS.find((panel) => panel.id === activePanel)?.hint ?? '';
  const fillingColor = FILLING_PREVIEW_COLORS[fillingId];
  const currentOrderStatus: RemoteOrderStatus | null = activeOrder?.status ?? null;
  const currentOrderStatusLabel = activeOrder?.status_label ?? 'Not sent';
  const isOrderActionBusy = isSubmittingOrder || isCapturingModel;
  const apiTargetLabel = getApiTargetDebugLabel();

  const handleGlContextReady = useCallback((contextId: number | null) => {
    setGlContextId(contextId);
  }, []);

  const orderSummaryText = useMemo(() => {
    const lines = [
      `Layers: ${layerCount}`,
      `Frosting: ${FROSTING_LOOKUP[frostingId].label}`,
      `Filling: ${FILLING_LOOKUP[fillingId].label}`,
      `Topper: ${TOPPER_OPTIONS.find((option) => option.id === topperId)?.label ?? 'None'}`,
      `Decorations: ${decorationIds.length}`,
      `Add-ons: ${ingredientIds.length}`,
      `Price: $${totalPrice.toFixed(2)}`,
      `Prep: ${prepMinutes} min`,
    ];

    return lines.join('\n');
  }, [
    decorationIds.length,
    fillingId,
    frostingId,
    ingredientIds.length,
    layerCount,
    prepMinutes,
    topperId,
    totalPrice,
  ]);

  useEffect(() => {
    if (!activeOrder?.public_id) {
      return;
    }

    let isMounted = true;
    const orderId = activeOrder.public_id;
    const intervalId = setInterval(async () => {
      if (!isMounted) {
        return;
      }

      setIsRefreshingOrder(true);
      try {
        const latestOrder = await fetchOrder(orderId);
        if (!isMounted) {
          return;
        }

        setActiveOrder(latestOrder);
        setOrderError('');
      } catch (error) {
        if (!isMounted) {
          return;
        }

        setOrderError(error instanceof Error ? error.message : 'Failed to refresh order status.');
      } finally {
        if (isMounted) {
          setIsRefreshingOrder(false);
        }
      }
    }, 4000);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [activeOrder?.public_id]);

  const adjustLayerCount = (delta: number) => {
    const nextLayerCount = clampLayerCount(layerCount + delta);
    setLayerCount(nextLayerCount);
    setLayers((previous) => syncLayers(previous, nextLayerCount));
  };

  const updateLayerFlavor = (layerIndex: number, flavorId: FlavorId) => {
    setLayers((previous) =>
      previous.map((layer, index) => {
        if (index !== layerIndex) {
          return layer;
        }

        const oldDefault = FLAVOR_LOOKUP[layer.flavorId].defaultColor;
        const nextDefault = FLAVOR_LOOKUP[flavorId].defaultColor;

        return {
          ...layer,
          flavorId,
          color: layer.color === oldDefault ? nextDefault : layer.color,
        };
      }),
    );
  };

  const updateLayerColor = (layerIndex: number, color: string) => {
    setLayers((previous) => previous.map((layer, index) => (index === layerIndex ? { ...layer, color } : layer)));
  };

  const toggleDecoration = (decorationId: DecorationId) => {
    setDecorationIds((previous) => toggleFromArray(previous, decorationId));
  };

  const toggleIngredient = (ingredientId: IngredientId) => {
    setIngredientIds((previous) => toggleFromArray(previous, ingredientId));
  };

  const submitOrder = async () => {
    const phoneValue = customerPhone.trim();
    if (!phoneValue) {
      setOrderError('Please add customer phone before placing an order.');
      return;
    }

    setIsSubmittingOrder(true);
    setOrderError('');
    setOrderSuccess('');

    try {
      let autoCapturedImage = '';
      let captureWarning = '';

      if (glContextId) {
        setIsCapturingModel(true);
        try {
          autoCapturedImage = await captureModelBase64(glContextId);
        } catch (error) {
          captureWarning = error instanceof Error ? error.message : 'Model screenshot capture failed.';
        } finally {
          setIsCapturingModel(false);
        }
      } else {
        captureWarning = 'Model preview is not ready yet; sending order without screenshot.';
      }

      const createdOrder = await createOrder({
        customer_name: customerName.trim(),
        customer_phone: phoneValue,
        order_link: orderLink.trim(),
        summary_text: orderSummaryText,
        selection_payload: selection,
        estimated_price: totalPrice,
        estimated_prep_minutes: prepMinutes,
        model_image_base64: autoCapturedImage,
      });

      setActiveOrder(createdOrder);
      setOrderSuccess(`Order ${createdOrder.public_id.slice(0, 8)} sent to bakery group.`);
      if (createdOrder.telegram_error) {
        setOrderError(createdOrder.telegram_error);
      } else if (captureWarning) {
        setOrderError(captureWarning);
      }
    } catch (error) {
      setOrderError(error instanceof Error ? error.message : 'Unable to place order right now.');
    } finally {
      setIsCapturingModel(false);
      setIsSubmittingOrder(false);
    }
  };

  const resetConfiguration = () => {
    setLayerCount(DEFAULT_LAYER_COUNT);
    setLayers(buildLayers(DEFAULT_LAYER_COUNT));
    setFrostingId(DEFAULT_FROSTING_ID);
    setFrostingColor('#F8E8D8');
    setFillingId(DEFAULT_FILLING_ID);
    setDecorationIds(['fresh-berries']);
    setIngredientIds([]);
    setTopperId(DEFAULT_TOPPER_ID);
    setActivePanel('build');
    setAutoRotate(true);
    setActiveOrder(null);
    setIsSubmittingOrder(false);
    setIsCapturingModel(false);
    setIsRefreshingOrder(false);
    setOrderError('');
    setOrderSuccess('');
    resetViewer();
  };

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar style="dark" />
      <ScrollView style={styles.scrollView} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.headerWrap}>
          <Text style={styles.eyebrow}>Cake Atelier</Text>
          <Text style={styles.heading}>3D Custom Cake Builder</Text>
          <Text style={styles.subtitle}>Build each layer in real time and preview your cake from every angle.</Text>
        </View>

        <View style={styles.viewerCard}>
          <View style={styles.viewerTopRow}>
            <View style={styles.viewerBadge}>
              <Text style={styles.viewerBadgeText}>Studio Model</Text>
            </View>
            <View style={styles.viewerActionWrap}>
              <Pressable
                onPress={() => setAutoRotate((previous) => !previous)}
                style={[styles.viewerActionButton, autoRotate ? styles.viewerActionButtonActive : null]}
                android_ripple={{ color: '#E6D2C4' }}
              >
                <Text style={[styles.viewerActionText, autoRotate ? styles.viewerActionTextActive : null]}>
                  {autoRotate ? 'Auto Spin On' : 'Auto Spin Off'}
                </Text>
              </Pressable>
              <Pressable
                onPress={resetViewer}
                style={styles.viewerActionButton}
                android_ripple={{ color: '#E6D2C4' }}
              >
                <Text style={styles.viewerActionText}>Reset View</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.canvasWrap} {...viewerPanResponder.panHandlers}>
            <CakeScene
              layers={layers}
              frostingColor={frostingColor}
              fillingColor={fillingColor}
              hasFilling={fillingId !== 'none'}
              decorationIds={decorationIds}
              topperId={topperId}
              rotationX={cakeRotation.x}
              rotationY={cakeRotation.y}
              cameraDistance={cameraDistance}
              autoRotate={autoRotate}
              onGlContextReady={handleGlContextReady}
            />
          </View>

          <Text style={styles.viewerHint}>Drag to rotate and pinch to zoom the cake model.</Text>

          <View style={styles.metricsRow}>
            <MetricCard label="Estimated Price" value={`$${totalPrice.toFixed(2)}`} />
            <MetricCard label="Prep Time" value={prepLabel} />
            <MetricCard label="Servings" value={`${servings}`} />
          </View>
        </View>

        <View style={styles.panelRow}>
          {PANEL_OPTIONS.map((panel) => (
            <Pressable
              key={panel.id}
              onPress={() => setActivePanel(panel.id)}
              style={[styles.panelChip, activePanel === panel.id ? styles.panelChipActive : null]}
              android_ripple={{ color: '#E7D3C5' }}
            >
              <Text style={[styles.panelChipText, activePanel === panel.id ? styles.panelChipTextActive : null]}>
                {panel.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.panelHint}>{panelHint}</Text>

        {activePanel === 'build' ? (
          <>
            <Section title="Layer Count">
              <View style={styles.counterRow}>
                <Pressable
                  style={[styles.counterButton, layerCount === MIN_LAYERS ? styles.counterButtonDisabled : null]}
                  onPress={() => adjustLayerCount(-1)}
                  disabled={layerCount === MIN_LAYERS}
                  android_ripple={{ color: '#E7D4C6' }}
                >
                  <Text style={styles.counterButtonText}>-</Text>
                </Pressable>

                <View style={styles.counterValueWrap}>
                  <Text style={styles.counterValue}>{layerCount}</Text>
                  <Text style={styles.counterLabel}>layers</Text>
                </View>

                <Pressable
                  style={[styles.counterButton, layerCount === MAX_LAYERS ? styles.counterButtonDisabled : null]}
                  onPress={() => adjustLayerCount(1)}
                  disabled={layerCount === MAX_LAYERS}
                  android_ripple={{ color: '#E7D4C6' }}
                >
                  <Text style={styles.counterButtonText}>+</Text>
                </Pressable>
              </View>
            </Section>

            <Section title="Layer Builder">
              {layers.map((layer, layerIndex) => (
                <View key={layer.id} style={styles.layerCard}>
                  <Text style={styles.layerTitle}>{`Layer ${layerIndex + 1}`}</Text>

                  <Text style={styles.fieldLabel}>Flavor</Text>
                  <View style={styles.chipWrap}>
                    {FLAVOR_OPTIONS.map((flavor) => (
                      <SelectChip
                        key={`${layer.id}-${flavor.id}`}
                        label={flavor.label}
                        selected={layer.flavorId === flavor.id}
                        onPress={() => updateLayerFlavor(layerIndex, flavor.id)}
                        price={flavor.surcharge > 0 ? flavor.surcharge : undefined}
                      />
                    ))}
                  </View>

                  <Text style={styles.fieldLabel}>Sponge Color</Text>
                  <View style={styles.swatchWrap}>
                    {COLOR_SWATCHES.map((color) => (
                      <ColorSwatch
                        key={`${layer.id}-${color}`}
                        color={color}
                        selected={layer.color === color}
                        onPress={() => updateLayerColor(layerIndex, color)}
                      />
                    ))}
                  </View>
                </View>
              ))}
            </Section>
          </>
        ) : null}

        {activePanel === 'finish' ? (
          <>
            <Section title="Frosting">
              <View style={styles.chipWrap}>
                {FROSTING_OPTIONS.map((frostingOption) => (
                  <SelectChip
                    key={frostingOption.id}
                    label={frostingOption.label}
                    selected={frostingId === frostingOption.id}
                    onPress={() => setFrostingId(frostingOption.id)}
                    price={frostingOption.price}
                  />
                ))}
              </View>

              <Text style={styles.helperText}>{`Finish profile: ${frostingFinish}`}</Text>

              <Text style={styles.fieldLabel}>Frosting Color</Text>
              <View style={styles.swatchWrap}>
                {COLOR_SWATCHES.map((color) => (
                  <ColorSwatch
                    key={`frosting-${color}`}
                    color={color}
                    selected={frostingColor === color}
                    onPress={() => setFrostingColor(color)}
                  />
                ))}
              </View>
            </Section>

            <Section title="Filling">
              <View style={styles.chipWrap}>
                {FILLING_OPTIONS.map((fillingOption) => (
                  <SelectChip
                    key={fillingOption.id}
                    label={fillingOption.label}
                    selected={fillingId === fillingOption.id}
                    onPress={() => setFillingId(fillingOption.id)}
                    price={fillingOption.price > 0 ? fillingOption.price : undefined}
                  />
                ))}
              </View>
              <Text style={styles.helperText}>{`Selected filling: ${fillingLabel}`}</Text>
            </Section>
          </>
        ) : null}

        {activePanel === 'extras' ? (
          <>
            <Section title="Decorations">
              <View style={styles.chipWrap}>
                {DECORATION_OPTIONS.map((decorationOption) => (
                  <SelectChip
                    key={decorationOption.id}
                    label={decorationOption.label}
                    selected={decorationIds.includes(decorationOption.id)}
                    onPress={() => toggleDecoration(decorationOption.id)}
                    price={decorationOption.price}
                  />
                ))}
              </View>
            </Section>

            <Section title="Topper">
              <View style={styles.chipWrap}>
                {TOPPER_OPTIONS.map((topperOption) => (
                  <SelectChip
                    key={topperOption.id}
                    label={topperOption.label}
                    selected={topperId === topperOption.id}
                    onPress={() => setTopperId(topperOption.id)}
                    price={topperOption.price > 0 ? topperOption.price : undefined}
                  />
                ))}
              </View>
            </Section>

            <Section title="Ingredients">
              <Text style={styles.fieldLabel}>Mix-ins</Text>
              <View style={styles.chipWrap}>
                {INGREDIENT_OPTIONS.filter((ingredient) => ingredient.category === 'mix-in').map((ingredientOption) => (
                  <SelectChip
                    key={ingredientOption.id}
                    label={ingredientOption.label}
                    selected={ingredientIds.includes(ingredientOption.id)}
                    onPress={() => toggleIngredient(ingredientOption.id)}
                    price={ingredientOption.price}
                  />
                ))}
              </View>

              <Text style={styles.fieldLabel}>Dietary</Text>
              <View style={styles.chipWrap}>
                {INGREDIENT_OPTIONS.filter((ingredient) => ingredient.category === 'dietary').map((ingredientOption) => (
                  <SelectChip
                    key={ingredientOption.id}
                    label={ingredientOption.label}
                    selected={ingredientIds.includes(ingredientOption.id)}
                    onPress={() => toggleIngredient(ingredientOption.id)}
                    price={ingredientOption.price}
                  />
                ))}
              </View>
            </Section>
          </>
        ) : null}

        {activePanel === 'summary' ? (
          <>
            <Section title="Order Snapshot">
              <SummaryRow label="Layers" value={`${layerCount}`} />
              <SummaryRow label="Frosting" value={FROSTING_LOOKUP[frostingId].label} />
              <SummaryRow label="Filling" value={FILLING_LOOKUP[fillingId].label} />
              <SummaryRow label="Topper" value={TOPPER_OPTIONS.find((option) => option.id === topperId)?.label ?? 'None'} />
              <SummaryRow label="Decorations" value={`${decorationIds.length} selected`} />
              <SummaryRow label="Mix-ins + Dietary" value={`${ingredientIds.length} selected`} />
            </Section>

            <Section title="Ingredient Summary">
              {ingredientSummary.length > 0 ? (
                <View style={styles.summaryTagsWrap}>
                  {ingredientSummary.map((ingredient) => (
                    <View key={ingredient} style={styles.summaryTag}>
                      <Text style={styles.summaryTagText}>{ingredient}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.helperText}>No extra ingredient boosters selected yet.</Text>
              )}
            </Section>

            <Section title="Send To Bakery Group">
              <Text style={styles.fieldLabel}>Customer Name</Text>
              <TextInput
                style={styles.textInput}
                value={customerName}
                onChangeText={setCustomerName}
                placeholder="Customer name"
                placeholderTextColor="#9E7F72"
              />

              <Text style={styles.fieldLabel}>Customer Phone</Text>
              <TextInput
                style={styles.textInput}
                value={customerPhone}
                onChangeText={setCustomerPhone}
                placeholder="+998 90 123 45 67"
                placeholderTextColor="#9E7F72"
                keyboardType="phone-pad"
              />

              <Text style={styles.fieldLabel}>Order Link</Text>
              <TextInput
                style={styles.textInput}
                value={orderLink}
                onChangeText={setOrderLink}
                placeholder="link.tld/order/id/abc"
                placeholderTextColor="#9E7F72"
                autoCapitalize="none"
              />

              <Text style={styles.helperText}>
                Model screenshot is captured automatically from the 3D preview when you place the order.
              </Text>

              <Pressable
                onPress={submitOrder}
                style={[styles.submitOrderButton, isOrderActionBusy ? styles.submitOrderButtonDisabled : null]}
                disabled={isOrderActionBusy}
                android_ripple={{ color: '#D9C7BA' }}
              >
                {isOrderActionBusy ? (
                  <View style={styles.submitOrderBusyRow}>
                    <ActivityIndicator color="#FFF4EE" />
                    <Text style={styles.submitOrderButtonText}>
                      {isCapturingModel ? 'Capturing model...' : 'Sending...'}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.submitOrderButtonText}>Place Order</Text>
                )}
              </Pressable>

              {orderSuccess ? <Text style={styles.successText}>{orderSuccess}</Text> : null}
              {orderError ? <Text style={styles.errorText}>{orderError}</Text> : null}
            </Section>

            <Section title="Order Progress">
              <SummaryRow label="Current Status" value={currentOrderStatusLabel} />
              <SummaryRow label="Order ID" value={activeOrder ? activeOrder.public_id.slice(0, 8) : '-'} />
              <SummaryRow
                label="Telegram"
                value={
                  activeOrder?.telegram_dispatched
                    ? 'Sent to group'
                    : activeOrder
                      ? 'Saved (telegram skipped)'
                      : 'Not sent'
                }
              />
              <SummaryRow
                label="Live Update"
                value={
                  currentOrderStatus
                    ? isRefreshingOrder
                      ? 'Refreshing...'
                      : 'Every 4 sec'
                    : 'No active order'
                }
              />
              <SummaryRow label="Model Capture" value={glContextId ? 'Ready' : 'Initializing...'} />
              <SummaryRow label="API Target" value={apiTargetLabel} />

              {activeOrder?.status_history?.length ? (
                <View style={styles.historyWrap}>
                  {activeOrder.status_history.map((event, index) => (
                    <View key={`${event.status}-${event.created_at}-${index}`} style={styles.historyItem}>
                      <Text style={styles.historyStatus}>{event.status_label}</Text>
                      <Text style={styles.historyMeta}>
                        {new Date(event.created_at).toLocaleString()} by {event.changed_by_label}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : (
                <Text style={styles.helperText}>No progress events yet. Staff can tap Prepared or Delivered in Telegram.</Text>
              )}
            </Section>
          </>
        ) : null}

        <Pressable onPress={resetConfiguration} style={styles.resetButton} android_ripple={{ color: '#D9C7BA' }}>
          <Text style={styles.resetButtonText}>Reset to Bakery Classic</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8F2EC',
  },
  scrollView: {
    flex: 1,
  },
  content: {
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 34,
    gap: 14,
  },
  headerWrap: {
    gap: 5,
  },
  eyebrow: {
    fontSize: 12,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    color: '#8D624A',
    fontWeight: '700',
  },
  heading: {
    fontSize: 30,
    fontWeight: '900',
    color: '#3C241A',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    color: '#7A5A4C',
  },
  viewerCard: {
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E8D7CB',
    backgroundColor: '#FFF7F1',
    overflow: 'hidden',
  },
  viewerTopRow: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  viewerBadge: {
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 10,
    backgroundColor: '#F2E3D7',
    borderWidth: 1,
    borderColor: '#E4D1C3',
  },
  viewerBadgeText: {
    fontSize: 12,
    color: '#754F3E',
    fontWeight: '700',
  },
  viewerActionWrap: {
    flexDirection: 'row',
    gap: 8,
  },
  viewerActionButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E4D1C3',
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#FFF9F4',
  },
  viewerActionButtonActive: {
    borderColor: '#6B3F2D',
    backgroundColor: '#6B3F2D',
  },
  viewerActionText: {
    fontSize: 12,
    color: '#6B4B3F',
    fontWeight: '700',
  },
  viewerActionTextActive: {
    color: '#FFF6F1',
  },
  canvasWrap: {
    height: 340,
    backgroundColor: '#F3EAE1',
  },
  viewerHint: {
    fontSize: 13,
    color: '#7C5D4F',
    paddingHorizontal: 12,
    paddingTop: 8,
    lineHeight: 19,
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  metricCard: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#EEDFD4',
    backgroundColor: '#FFFFFF',
  },
  metricLabel: {
    fontSize: 11,
    color: '#8D6859',
  },
  metricValue: {
    marginTop: 3,
    fontSize: 16,
    color: '#473128',
    fontWeight: '800',
  },
  panelRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  panelChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E7D6CB',
    backgroundColor: '#FFF8F2',
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  panelChipActive: {
    backgroundColor: '#5C3527',
    borderColor: '#5C3527',
  },
  panelChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#6E4A3C',
  },
  panelChipTextActive: {
    color: '#FFF8F2',
  },
  panelHint: {
    marginTop: -6,
    fontSize: 13,
    color: '#826355',
    lineHeight: 18,
  },
  section: {
    backgroundColor: '#FFFCF9',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#EEDFD3',
    padding: 12,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#4A3025',
  },
  counterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  counterButton: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E8D2C4',
    backgroundColor: '#FFEFE3',
  },
  counterButtonDisabled: {
    opacity: 0.4,
  },
  counterButtonText: {
    fontSize: 31,
    lineHeight: 34,
    color: '#714839',
  },
  counterValueWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  counterValue: {
    fontSize: 39,
    fontWeight: '900',
    color: '#492E23',
  },
  counterLabel: {
    fontSize: 16,
    color: '#7F5C4D',
    fontWeight: '700',
  },
  layerCard: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F0E2D8',
    backgroundColor: '#FFFFFF',
    padding: 10,
    gap: 8,
  },
  layerTitle: {
    fontSize: 16,
    color: '#55392E',
    fontWeight: '800',
  },
  fieldLabel: {
    fontSize: 14,
    color: '#65483B',
    fontWeight: '700',
  },
  helperText: {
    fontSize: 13,
    color: '#846658',
    lineHeight: 19,
  },
  textInput: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E4D1C3',
    backgroundColor: '#FFF8F2',
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 14,
    color: '#4C342A',
  },
  submitOrderButton: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#5D3426',
    backgroundColor: '#734531',
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  submitOrderButtonDisabled: {
    opacity: 0.7,
  },
  submitOrderButtonText: {
    fontSize: 15,
    color: '#FFF4EE',
    fontWeight: '800',
  },
  submitOrderBusyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  successText: {
    color: '#1B7A3D',
    fontSize: 13,
    fontWeight: '700',
  },
  errorText: {
    color: '#9B1B1B',
    fontSize: 13,
    fontWeight: '700',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E9D4C8',
    backgroundColor: '#FFF7F1',
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  chipSelected: {
    borderColor: '#5D3426',
    backgroundColor: '#5D3426',
  },
  chipText: {
    fontSize: 13,
    color: '#6D4C3F',
    fontWeight: '700',
  },
  chipTextSelected: {
    color: '#FFF8F2',
  },
  swatchWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  swatchButton: {
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
    padding: 2,
  },
  swatchButtonSelected: {
    borderColor: '#4E2E22',
  },
  swatch: {
    width: 31,
    height: 31,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#D9BFAF',
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F1E5DC',
    paddingVertical: 7,
    gap: 12,
  },
  summaryLabel: {
    fontSize: 14,
    color: '#705547',
    fontWeight: '600',
  },
  summaryValue: {
    fontSize: 14,
    color: '#3D281E',
    fontWeight: '800',
    maxWidth: '55%',
    textAlign: 'right',
  },
  summaryTagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  summaryTag: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#EBC8B4',
    backgroundColor: '#FFE9DB',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  summaryTagText: {
    fontSize: 12,
    color: '#6E4E40',
    fontWeight: '700',
  },
  historyWrap: {
    gap: 8,
  },
  historyItem: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#EFDCCF',
    backgroundColor: '#FFFBF8',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 2,
  },
  historyStatus: {
    color: '#4B2F24',
    fontWeight: '800',
    fontSize: 13,
  },
  historyMeta: {
    color: '#7D5E50',
    fontSize: 12,
  },
  resetButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#5D3426',
    backgroundColor: '#734531',
    paddingVertical: 13,
    alignItems: 'center',
  },
  resetButtonText: {
    fontSize: 15,
    color: '#FFF4EE',
    fontWeight: '800',
  },
});
