/** MD5 checksum, which Bambu printers use to check the G-code inside a .gcode.3mf. Browsers have no built-in MD5. */
export function md5(data: Uint8Array): string {
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0)
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
  const n = data.length, all = new Uint8Array(((n + 72) >> 6) << 6)
  all.set(data); all[n] = 128
  const view = new DataView(all.buffer)
  view.setUint32(all.length - 8, (n * 8) >>> 0, true); view.setUint32(all.length - 4, Math.floor(n / 2 ** 29), true)
  let a = 0x67452301, b = 0xefcdab89 | 0, c = 0x98badcfe | 0, d = 0x10325476
  for (let o = 0; o < all.length; o += 64) {
    const a0 = a, b0 = b, c0 = c, d0 = d
    for (let i = 0; i < 64; i++) {
      const q = i >> 4
      let f = q === 0 ? (b & c) | (~b & d) : q === 1 ? (d & b) | (~d & c) : q === 2 ? b ^ c ^ d : c ^ (b | ~d)
      const g = q === 0 ? i : q === 1 ? (5 * i + 1) % 16 : q === 2 ? (3 * i + 5) % 16 : (7 * i) % 16, s = S[q * 4 + (i % 4)]
      f = (f + a + K[i] + view.getInt32(o + g * 4, true)) | 0
      a = d; d = c; c = b; b = (b + ((f << s) | (f >>> (32 - s)))) | 0
    }
    a = (a + a0) | 0; b = (b + b0) | 0; c = (c + c0) | 0; d = (d + d0) | 0
  }
  const out = new DataView(new ArrayBuffer(16)); [a, b, c, d].forEach((x, i) => out.setInt32(i * 4, x, true))
  return [...new Uint8Array(out.buffer)].map(x => x.toString(16).padStart(2, '0')).join('')
}
