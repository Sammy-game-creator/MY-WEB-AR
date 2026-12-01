// Compatibility shim for mind-ar@1.2.5, which imports `sRGBEncoding`
// (removed in Three.js r162+ in favor of `SRGBColorSpace`).
export * from 'three-upstream';
export const sRGBEncoding = 3001;
