declare module 'three/addons/libs/meshopt_decoder.module.js' {
  // The three examples bundle ships the meshoptimizer decoder without
  // TypeScript declarations; GLTFLoader only needs the ready decoder.
  export const MeshoptDecoder: any;
}
