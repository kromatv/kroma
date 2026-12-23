import beanie from '../assets/beanie.glb?url';
import bow from '../assets/bow.glb?url';
import bowTie from '../assets/bow-tie.glb?url';
import cap from '../assets/cap.glb?url';
import cinemaGlasses from '../assets/cinema-glasses.glb?url';
import crown from '../assets/crown.glb?url';
import glasses from '../assets/glasses.glb?url';
import headphones from '../assets/headphones.glb?url';
import leaf from '../assets/leaf.glb?url';
import nightCap from '../assets/night-cap.glb?url';
import shades from '../assets/shades.glb?url';
import { Model } from './model.component';

/** A knitted hat with the KROMA ring sewn on its front. */
export const Beanie = () => <Model src={beanie} />;
export const Bow = () => <Model src={bow} />;
export const BowTie = () => <Model src={bowTie} />;
/** A baseball cap with the KROMA ring on its front. */
export const Cap = () => <Model src={cap} />;
/** The paper glasses of a 3D film. */
export const CinemaGlasses = () => <Model src={cinemaGlasses} />;
export const Crown = () => <Model src={crown} />;
/** Round reading glasses. */
export const Glasses = () => <Model src={glasses} />;
export const Headphones = () => <Model src={headphones} />;
/** Two leaves that grow from the top of the ring. */
export const Leaf = () => <Model src={leaf} />;
export const NightCap = () => <Model src={nightCap} />;
/** Sunglasses. */
export const Shades = () => <Model src={shades} />;
