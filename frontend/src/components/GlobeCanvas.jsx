// src/components/GlobeCanvas.jsx
import React, { useRef, useState, useEffect } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars, Line } from '@react-three/drei';
import * as THREE from 'three';
import { propagateSatellite, getCartesianCoords, generateOrbitPath, getLookAngles } from '../utils/satelliteMath';

function EarthMesh() {
  const earthRef = useRef();
  const [texture, setTexture] = useState(null);

  // Load texture asynchronously using standard Three.js loader to bypass Suspense
  useEffect(() => {
    const loader = new THREE.TextureLoader();
    loader.crossOrigin = 'anonymous';
    loader.load(
      'https://raw.githubusercontent.com/mrdoob/three.js/master/examples/textures/planets/earth_atmos_2048.jpg',
      (loadedTexture) => {
        loadedTexture.minFilter = THREE.LinearFilter;
        setTexture(loadedTexture);
      },
      undefined,
      (err) => {
        console.warn("Failed to load Earth texture over CDN. Displaying grid map fallback.", err);
      }
    );
  }, []);

  useFrame(() => {
    if (earthRef.current) {
      earthRef.current.rotation.y += 0.0005;
    }
  });

  return (
    <mesh ref={earthRef}>
      <sphereGeometry args={[5, 64, 64]} />
      {texture ? (
        <meshStandardMaterial
          map={texture}
          roughness={0.8}
          metalness={0.1}
        />
      ) : (
        // Wireframe fallback while the texture is downloading
        <meshStandardMaterial
          color="#152b52"
          roughness={0.8}
          metalness={0.15}
          wireframe={true}
        />
      )}
    </mesh>
  );
}

function SatellitesGroup({ satellites, activeSatelliteId, onSelectSatellite }) {
  const groupRef = useRef();

  useFrame(() => {
    if (groupRef.current) {
      groupRef.current.children.forEach((mesh, index) => {
        const sat = satellites[index];
        if (sat) {
          const orbitData = propagateSatellite(sat.tle1, sat.tle2, new Date());
          if (orbitData) {
            const { x, y, z } = getCartesianCoords(orbitData.latDeg, orbitData.lonDeg, orbitData.altKm);
            mesh.position.set(x, y, z);
          }
        }
      });
    }
  });

  return (
    <group ref={groupRef}>
      {satellites.map((sat) => {
        const isSelected = sat.id === activeSatelliteId;
        return (
          <mesh
            key={sat.id}
            onClick={(e) => {
              e.stopPropagation();
              onSelectSatellite(sat);
            }}
          >
            <sphereGeometry args={[isSelected ? 0.14 : 0.08, 16, 16]} />
            <meshBasicMaterial 
              color={isSelected ? '#ffb703' : (sat.type === 'Private' ? '#ff4d6d' : '#38b000')} 
            />
          </mesh>
        );
      })}
    </group>
  );
}

function ActiveOrbitLine({ sat }) {
  if (!sat) return null;
  const pathPoints = generateOrbitPath(sat.tle1, sat.tle2, 120);
  
  if (pathPoints.length === 0) return null;

  return (
    <Line
      points={pathPoints}
      color="#ffb703"
      lineWidth={1.5}
      dashed={true}
      dashScale={2}
      gapSize={1}
    />
  );
}

// Draws a tracking laser connecting the observer coordinates to the active satellite
function ObserverTrackingSystem({ observerLat, observerLon, selectedSat }) {
  if (!selectedSat || observerLat === null || observerLon === null) return null;

  const liveData = propagateSatellite(selectedSat.tle1, selectedSat.tle2, new Date());
  if (!liveData) return null;

  const obsCoords = getCartesianCoords(observerLat, observerLon, 0); 
  const satCoords = getCartesianCoords(liveData.latDeg, liveData.lonDeg, liveData.altKm);

  const lookAngles = getLookAngles(selectedSat.tle1, selectedSat.tle2, observerLat, observerLon);
  const isVisible = lookAngles ? lookAngles.visible : false;

  return (
    <group>
      {/* 3D Observer Station Pin on the Globe */}
      <mesh position={[obsCoords.x, obsCoords.y, obsCoords.z]}>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshBasicMaterial color="#00f5d4" />
      </mesh>
      
      {/* Vector Line Connecting Station to Satellite */}
      <Line
        points={[
          [obsCoords.x, obsCoords.y, obsCoords.z],
          [satCoords.x, satCoords.y, satCoords.z]
        ]}
        color={isVisible ? '#00f5d4' : '#ff4d6d'} 
        lineWidth={1.5}
      />
    </group>
  );
}

export default function GlobeCanvas({ satellites, selectedSatellite, onSelectSatellite, observerLat, observerLon }) {
  return (
    <div style={{ width: '100%', height: '100%', backgroundColor: '#030712', borderRadius: '12px', overflow: 'hidden' }}>
      <Canvas camera={{ position: [0, 8, 12], fov: 50 }}>
        <ambientLight intensity={0.7} />
        <directionalLight position={[10, 10, 10]} intensity={1.5} />
        <Stars radius={150} depth={50} count={3000} factor={4} saturation={0.5} fade speed={1} />
        
        <EarthMesh />
        <SatellitesGroup 
          satellites={satellites} 
          activeSatelliteId={selectedSatellite?.id}
          onSelectSatellite={onSelectSatellite}
        />
        <ActiveOrbitLine sat={selectedSatellite} />
        
        <ObserverTrackingSystem 
          observerLat={observerLat} 
          observerLon={observerLon} 
          selectedSat={selectedSatellite} 
        />

        <OrbitControls enablePan={true} enableZoom={true} minDistance={6} maxDistance={35} />
      </Canvas>
    </div>
  );
}