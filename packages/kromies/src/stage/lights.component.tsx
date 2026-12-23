/** Warm from the front, cool from the side, and a line of light on both edges of the plush. */
export function Lights() {
  return (
    <>
      <hemisphereLight args={['#fff1e4', '#4a4660', 1.5]} />
      <directionalLight color="#fff2e2" intensity={2.6} position={[-1.7, 2.4, 3.2]} />
      <directionalLight color="#dbe8ff" intensity={0.9} position={[2.4, 0.9, 2.8]} />
      <directionalLight color="#ffd2b0" intensity={1.6} position={[1.4, 1.6, -2.4]} />
      <directionalLight color="#bcd0ff" intensity={1.6} position={[-1.6, 1.6, -2.4]} />
    </>
  );
}
