import { Suspense, useRef, useState, useEffect } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera, Html } from "@react-three/drei";
import { TextureLoader } from "three";
import * as THREE from "three";
import SaturnRings from "./SaturnRings";
import Atmosphere from "./Atmosphere";

function PlanetMesh({ planet, textureUrl }) {
    const meshRef = useRef();
    const cloudsRef = useRef();

    // Load main texture
    const texture = useLoader(TextureLoader, textureUrl);

    // Load clouds for Earth
    const [cloudsTexture, setCloudsTexture] = useState(null);
    useEffect(() => {
        if (planet.name.includes("Earth")) {
            new TextureLoader().load("/textures/earth_clouds.jpg", (t) => setCloudsTexture(t));
        }
    }, [planet.name]);

    useFrame(() => {
        if (meshRef.current) {
            meshRef.current.rotation.y += 0.001;
        }
        if (cloudsRef.current) {
            cloudsRef.current.rotation.y += 0.0013; // Clouds move slightly faster
        }
    });

    const size = 2.8;

    return (
        <group>
            <mesh ref={meshRef}>
                <sphereGeometry args={[size, 64, 64]} />
                <meshStandardMaterial
                    map={texture}
                    metalness={0.2}
                    roughness={0.8}
                />
            </mesh>

            {/* Earth Clouds */}
            {planet.name.includes("Earth") && cloudsTexture && (
                <mesh ref={cloudsRef} scale={1.01}>
                    <sphereGeometry args={[size, 64, 64]} />
                    <meshStandardMaterial
                        map={cloudsTexture}
                        transparent
                        opacity={0.4}
                        blending={THREE.AdditiveBlending}
                        depthWrite={false}
                        side={THREE.DoubleSide}
                    />
                </mesh>
            )}

            {/* Earth Atmosphere */}
            {planet.name.includes("Earth") && (
                <Atmosphere size={size} color="#4A90E2" />
            )}

            {/* Saturn Rings */}
            {planet.name.includes("Saturn") && (
                <SaturnRings size={size} />
            )}
        </group>
    );
}

function Loader() {
    return (
        <Html center>
            <div style={{ color: "white", fontFamily: "sans-serif" }}>Loading...</div>
        </Html>
    );
}

export default function Planet3D({ planet }) {
    return (
        <div style={{ width: "100%", height: "100%", minHeight: "400px" }}>
            <Canvas>
                <PerspectiveCamera makeDefault position={[0, 0, 8]} fov={45} />
                <ambientLight intensity={1.2} />
                <pointLight position={[10, 5, 10]} intensity={3} />
                <pointLight position={[-10, -5, -10]} intensity={1} color="#4a90e2" />

                <Suspense fallback={<Loader />}>
                    <PlanetMesh planet={planet} textureUrl={planet.image} />
                </Suspense>

                <OrbitControls enableZoom={false} autoRotate autoRotateSpeed={0.5} />
            </Canvas>
        </div>
    );
}
