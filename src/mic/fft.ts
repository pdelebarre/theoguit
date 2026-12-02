/** In-place iterative radix-2 FFT (re/im of length 2^k). */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const wr = Math.cos(ang * k);
        const wi = Math.sin(ang * k);
        const a = i + k;
        const b = a + len / 2;
        const xr = re[b]! * wr - im[b]! * wi;
        const xi = re[b]! * wi + im[b]! * wr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
      }
    }
  }
}

/**
 * Magnitude spectrum (fftSize / 2 bins) of a Hann-windowed buffer zero-padded to fftSize,
 * mimicking AnalyserNode frequency data in linear magnitude.
 */
export function magnitudeSpectrum(buf: Float32Array, fftSize: number): Float32Array {
  if (fftSize & (fftSize - 1)) throw new Error('fftSize must be a power of two');
  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  const n = Math.min(buf.length, fftSize);
  for (let i = 0; i < n; i++) re[i] = buf[i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  fft(re, im);
  const out = new Float32Array(fftSize / 2);
  for (let k = 0; k < out.length; k++) out[k] = Math.hypot(re[k]!, im[k]!) / n;
  return out;
}
