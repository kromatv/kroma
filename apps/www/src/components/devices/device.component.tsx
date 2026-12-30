import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import computer from '#site/assets/devices/computer.glb?url';
import disks from '#site/assets/devices/disks.glb?url';
import handheld from '#site/assets/devices/handheld.glb?url';
import laptop from '#site/assets/devices/laptop.glb?url';
import phone from '#site/assets/devices/phone.glb?url';
import tablet from '#site/assets/devices/tablet.glb?url';
import television from '#site/assets/devices/television.glb?url';
import { inTheStudio } from '#site/lib/devices/in-the-studio';

const MODELS = { computer, disks, handheld, laptop, phone, tablet, television };

export interface DeviceProps {
  of: keyof typeof MODELS;
}

/** A device to its real size. 0 is the middle of its glass, or the floor under one without. */
export function Device({ of }: Readonly<DeviceProps>) {
  const { scene } = useLoader(GLTFLoader, MODELS[of], (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });
  const model = useMemo(() => inTheStudio(scene.clone()), [scene]);
  return <primitive object={model} />;
}
