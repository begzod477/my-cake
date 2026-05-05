import { Canvas, useFrame, useThree } from '@react-three/fiber/native';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Group } from 'three';

import { CakeLayer, DecorationId, TopperId } from '../types/cake';

interface CakeSceneProps {
  layers: CakeLayer[];
  frostingColor: string;
  fillingColor: string;
  hasFilling: boolean;
  decorationIds: DecorationId[];
  topperId: TopperId;
  rotationX: number;
  rotationY: number;
  cameraDistance: number;
  autoRotate: boolean;
  onGlContextReady?: (contextId: number | null) => void;
}

const LAYER_HEIGHT = 0.54;
const LAYER_GAP = 0.04;
const BASE_RADIUS = 1.52;

const SPRINKLE_COLORS = ['#FF6B6B', '#FFD166', '#06D6A0', '#4D96FF', '#BC6FF1', '#F72585'];

const ringPoints = (
  count: number,
  radius: number,
  y: number,
  phase = 0,
): Array<[number, number, number]> => {
  return Array.from({ length: count }, (_, index) => {
    const angle = phase + (index / count) * Math.PI * 2;
    return [Math.cos(angle) * radius, y, Math.sin(angle) * radius];
  });
};

const Candle = ({ position, bodyColor }: { position: [number, number, number]; bodyColor: string }) => {
  return (
    <group position={position}>
      <mesh>
        <cylinderGeometry args={[0.045, 0.045, 0.38, 18]} />
        <meshStandardMaterial color={bodyColor} roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.23, 0]}>
        <sphereGeometry args={[0.055, 18, 18]} />
        <meshStandardMaterial color="#FFBA08" emissive="#FF8C00" emissiveIntensity={0.72} roughness={0.2} />
      </mesh>
    </group>
  );
};

const Flower = ({ position, tint }: { position: [number, number, number]; tint: string }) => {
  const petals = ringPoints(5, 0.08, 0, Math.PI / 5);

  return (
    <group position={position}>
      <mesh>
        <sphereGeometry args={[0.05, 18, 18]} />
        <meshStandardMaterial color="#FEE440" roughness={0.45} />
      </mesh>
      {petals.map((petal, index) => (
        <mesh key={`petal-${index}`} position={petal}>
          <sphereGeometry args={[0.045, 18, 18]} />
          <meshStandardMaterial color={tint} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
};

const CameraRig = ({ cameraDistance }: Pick<CakeSceneProps, 'cameraDistance'>) => {
  const { camera } = useThree();

  useEffect(() => {
    camera.position.set(0, 3.1, cameraDistance);
    camera.lookAt(0, 0.45, 0);
    camera.updateProjectionMatrix();
  }, [camera, cameraDistance]);

  return null;
};

const CakeModel = ({
  layers,
  frostingColor,
  fillingColor,
  hasFilling,
  decorationIds,
  topperId,
  rotationX,
  rotationY,
  autoRotate,
}: Omit<CakeSceneProps, 'cameraDistance'>) => {
  const cakeGroupRef = useRef<Group>(null);
  const autoSpinRef = useRef<number>(0);

  const totalHeight = layers.length * LAYER_HEIGHT + Math.max(layers.length - 1, 0) * LAYER_GAP;
  const topRadius = Math.max(BASE_RADIUS - (layers.length - 1) * 0.08, 1.12);

  useFrame((_, delta) => {
    if (autoRotate) {
      autoSpinRef.current = (autoSpinRef.current + delta * 0.35) % (Math.PI * 2);
    }

    if (cakeGroupRef.current) {
      cakeGroupRef.current.rotation.set(rotationX, rotationY + autoSpinRef.current, 0);
    }
  });

  useEffect(() => {
    if (!autoRotate) {
      autoSpinRef.current = 0;
    }
  }, [autoRotate]);

  const hasDecoration = (id: DecorationId): boolean => decorationIds.includes(id);

  const sprinklePieces = useMemo(() => {
    return Array.from({ length: 42 }, (_, index) => {
      const angle = index * 2.3999632;
      const radialBand = ((index % 10) + 1) / 11;
      const radius = radialBand * topRadius * 0.86;

      return {
        id: `sprinkle-${index}`,
        position: [
          Math.cos(angle) * radius,
          totalHeight + 0.12 + (index % 3) * 0.004,
          Math.sin(angle) * radius,
        ] as [number, number, number],
        rotation: [(index % 4) * 0.42, (index % 7) * 0.53, (index % 5) * 0.29] as [number, number, number],
        color: SPRINKLE_COLORS[index % SPRINKLE_COLORS.length],
      };
    });
  }, [topRadius, totalHeight]);

  const dripSegments = useMemo(() => {
    return Array.from({ length: 16 }, (_, index) => {
      const angle = (index / 16) * Math.PI * 2;
      const length = 0.12 + (index % 4) * 0.05;
      const radius = topRadius + 0.015;

      return {
        id: `drip-${index}`,
        angle,
        length,
        x: Math.cos(angle) * radius,
        z: Math.sin(angle) * radius,
        y: totalHeight - length / 2 + 0.08,
      };
    });
  }, [topRadius, totalHeight]);

  const berryPoints = useMemo(() => ringPoints(12, topRadius * 0.86, totalHeight + 0.17), [topRadius, totalHeight]);
  const pearlPoints = useMemo(() => ringPoints(20, topRadius * 0.95, totalHeight + 0.13, 0.2), [topRadius, totalHeight]);
  const shardPoints = useMemo(() => ringPoints(9, topRadius * 0.98, totalHeight + 0.22, 0.1), [topRadius, totalHeight]);
  const flowerPoints = useMemo(() => ringPoints(6, topRadius * 0.54, totalHeight + 0.18, 0.34), [topRadius, totalHeight]);
  const candlePoints = useMemo(() => ringPoints(4, topRadius * 0.37, totalHeight + 0.34, 0.66), [topRadius, totalHeight]);

  return (
    <group position={[0, -1.3, 0]}>
      <mesh position={[0, -0.49, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.5, 64]} />
        <meshStandardMaterial color="#D8CBC0" roughness={0.92} metalness={0.02} />
      </mesh>

      <group ref={cakeGroupRef}>
        <mesh position={[0, -0.2, 0]}>
          <cylinderGeometry args={[2.02, 2.12, 0.2, 64]} />
          <meshStandardMaterial color="#EEE7DE" metalness={0.14} roughness={0.42} />
        </mesh>

        <mesh position={[0, -0.36, 0]}>
          <cylinderGeometry args={[1.62, 1.86, 0.12, 64]} />
          <meshStandardMaterial color="#D7CCBF" metalness={0.24} roughness={0.47} />
        </mesh>

        <mesh position={[0, totalHeight / 2 - 0.03, 0]}>
          <cylinderGeometry args={[BASE_RADIUS + 0.07, BASE_RADIUS + 0.08, totalHeight + 0.07, 72]} />
          <meshStandardMaterial color={frostingColor} transparent opacity={0.6} roughness={0.5} />
        </mesh>

        {dripSegments.map((drip) => (
          <mesh key={drip.id} position={[drip.x, drip.y, drip.z]} rotation={[0, -drip.angle, 0]}>
            <cylinderGeometry args={[0.04, 0.02, drip.length, 14]} />
            <meshStandardMaterial color={frostingColor} roughness={0.32} />
          </mesh>
        ))}

        {layers.map((layer, index) => {
          const layerRadius = BASE_RADIUS - index * 0.08;
          const y = index * (LAYER_HEIGHT + LAYER_GAP) + LAYER_HEIGHT / 2;

          return (
            <group key={layer.id}>
              <mesh position={[0, y, 0]}>
                <cylinderGeometry args={[layerRadius, layerRadius + 0.02, LAYER_HEIGHT, 72]} />
                <meshStandardMaterial color={layer.color} roughness={0.73} metalness={0.01} />
              </mesh>

              <mesh position={[0, y + LAYER_HEIGHT / 2 - 0.02, 0]}>
                <torusGeometry args={[layerRadius - 0.07, 0.03, 18, 56]} />
                <meshStandardMaterial color={frostingColor} roughness={0.4} />
              </mesh>

              {hasFilling && index < layers.length - 1 ? (
                <mesh position={[0, y + LAYER_HEIGHT / 2 + LAYER_GAP / 2, 0]}>
                  <cylinderGeometry args={[layerRadius - 0.03, layerRadius - 0.03, 0.055, 64]} />
                  <meshStandardMaterial color={fillingColor} roughness={0.42} />
                </mesh>
              ) : null}
            </group>
          );
        })}

        <mesh position={[0, totalHeight + 0.07, 0]}>
          <cylinderGeometry args={[topRadius + 0.03, topRadius + 0.08, 0.16, 72]} />
          <meshStandardMaterial color={frostingColor} roughness={0.26} metalness={0.03} />
        </mesh>

        <mesh position={[0, totalHeight + 0.11, 0]}>
          <torusGeometry args={[topRadius - 0.06, 0.055, 18, 70]} />
          <meshStandardMaterial color={frostingColor} roughness={0.34} />
        </mesh>

        {hasDecoration('rainbow-sprinkles')
          ? sprinklePieces.map((sprinkle) => (
              <mesh key={sprinkle.id} position={sprinkle.position} rotation={sprinkle.rotation}>
                <boxGeometry args={[0.05, 0.018, 0.014]} />
                <meshStandardMaterial color={sprinkle.color} roughness={0.35} />
              </mesh>
            ))
          : null}

        {hasDecoration('fresh-berries')
          ? berryPoints.map((point, index) => (
              <group key={`berry-${index}`} position={point}>
                <mesh>
                  <sphereGeometry args={[0.09, 20, 20]} />
                  <meshStandardMaterial color="#C1121F" roughness={0.38} />
                </mesh>
                <mesh position={[0, 0.08, 0]}>
                  <coneGeometry args={[0.03, 0.05, 7]} />
                  <meshStandardMaterial color="#2D6A4F" roughness={0.66} />
                </mesh>
              </group>
            ))
          : null}

        {hasDecoration('sugar-pearls')
          ? pearlPoints.map((point, index) => (
              <mesh key={`pearl-${index}`} position={point}>
                <sphereGeometry args={[0.05, 16, 16]} />
                <meshStandardMaterial color="#F8F9FA" metalness={0.26} roughness={0.19} />
              </mesh>
            ))
          : null}

        {hasDecoration('chocolate-shards')
          ? shardPoints.map((point, index) => (
              <mesh key={`shard-${index}`} position={point} rotation={[0.23, index * 0.5, 0.1]}>
                <coneGeometry args={[0.045, 0.23, 5]} />
                <meshStandardMaterial color="#5A3825" roughness={0.54} />
              </mesh>
            ))
          : null}

        {hasDecoration('fondant-flowers')
          ? flowerPoints.map((point, index) => (
              <Flower key={`flower-${index}`} position={point} tint={index % 2 === 0 ? '#FFAFCC' : '#BDE0FE'} />
            ))
          : null}

        {hasDecoration('candles')
          ? candlePoints.map((point, index) => (
              <Candle
                key={`candles-${index}`}
                position={point}
                bodyColor={index % 2 === 0 ? '#4D96FF' : '#FF6B6B'}
              />
            ))
          : null}

        {topperId === 'cherry-stack' ? (
          <group position={[0, totalHeight + 0.3, 0]}>
            <mesh position={[0, 0.08, 0]}>
              <sphereGeometry args={[0.11, 18, 18]} />
              <meshStandardMaterial color="#B7094C" roughness={0.35} />
            </mesh>
            <mesh position={[0.14, 0.06, 0.05]}>
              <sphereGeometry args={[0.095, 18, 18]} />
              <meshStandardMaterial color="#D00000" roughness={0.35} />
            </mesh>
            <mesh position={[-0.12, 0.04, 0.02]}>
              <sphereGeometry args={[0.09, 18, 18]} />
              <meshStandardMaterial color="#9D0208" roughness={0.35} />
            </mesh>
          </group>
        ) : null}

        {topperId === 'heart-topper' ? (
          <group position={[0, totalHeight + 0.35, 0]}>
            <mesh position={[-0.06, 0.05, 0]}>
              <sphereGeometry args={[0.09, 20, 20]} />
              <meshStandardMaterial color="#FF4D6D" roughness={0.38} />
            </mesh>
            <mesh position={[0.06, 0.05, 0]}>
              <sphereGeometry args={[0.09, 20, 20]} />
              <meshStandardMaterial color="#FF4D6D" roughness={0.38} />
            </mesh>
            <mesh position={[0, -0.03, 0]} rotation={[0, 0, Math.PI]}>
              <coneGeometry args={[0.12, 0.18, 3]} />
              <meshStandardMaterial color="#FF4D6D" roughness={0.38} />
            </mesh>
          </group>
        ) : null}

        {topperId === 'single-candle' ? <Candle position={[0, totalHeight + 0.34, 0]} bodyColor="#FFD166" /> : null}
      </group>
    </group>
  );
};

export const CakeScene = ({
  layers,
  frostingColor,
  fillingColor,
  hasFilling,
  decorationIds,
  topperId,
  rotationX,
  rotationY,
  cameraDistance,
  autoRotate,
  onGlContextReady,
}: CakeSceneProps) => {
  const handleCreated = useCallback(
    (state: unknown) => {
      const renderer = (state as { gl?: { getContext?: () => unknown } })?.gl;
      const context = renderer?.getContext?.() as { contextId?: number } | undefined;
      const contextId = typeof context?.contextId === 'number' ? context.contextId : null;
      onGlContextReady?.(contextId);
    },
    [onGlContextReady],
  );

  return (
    <Canvas camera={{ position: [0, 3.1, cameraDistance], fov: 43 }} onCreated={handleCreated}>
      <color attach="background" args={['#F3EAE1']} />
      <fog attach="fog" args={['#F3EAE1', 7, 13]} />
      <CameraRig cameraDistance={cameraDistance} />

      <hemisphereLight intensity={0.72} color="#FFFFFF" groundColor="#B69E8D" />
      <directionalLight position={[4.8, 6.5, 2.4]} intensity={1.22} color="#FFF7F0" />
      <directionalLight position={[-3.3, 4.2, -2.6]} intensity={0.48} color="#FFDCC2" />
      <pointLight position={[0, 2.5, 3.8]} intensity={0.52} color="#FFF1E3" />
      <spotLight position={[0, 6.5, 2]} intensity={0.45} angle={0.48} penumbra={0.75} color="#FFF2E5" />

      <CakeModel
        layers={layers}
        frostingColor={frostingColor}
        fillingColor={fillingColor}
        hasFilling={hasFilling}
        decorationIds={decorationIds}
        topperId={topperId}
        rotationX={rotationX}
        rotationY={rotationY}
        autoRotate={autoRotate}
      />
    </Canvas>
  );
};
