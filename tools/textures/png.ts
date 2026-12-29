import { deflateSync } from "node:zlib";

/* A small PNG writer, so the tools need no extra package. */

const table = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function checksum(data: Uint8Array) {
  let value = 0xffffffff;
  for (const byte of data) value = table[(value ^ byte) & 255] ^ (value >>> 8);
  return (value ^ 0xffffffff) >>> 0;
}

function chunk(type: string, content: Uint8Array) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), content]);
  const output = Buffer.alloc(body.length + 8);
  output.writeUInt32BE(content.length, 0);
  body.copy(output, 4);
  output.writeUInt32BE(checksum(body), body.length + 4);
  return output;
}

/** Writes 8-bit pixels with one gray value or three colors each. */
export function writePng(size: number, channels: 1 | 3, pixels: Uint8Array) {
  const row = size * channels;
  const lines = Buffer.alloc((row + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const start = y * (row + 1);
    // Filter 1 stores the difference to the pixel on the left.
    lines[start] = 1;
    for (let x = 0; x < row; x += 1) {
      const left = x >= channels ? pixels[y * row + x - channels] : 0;
      lines[start + 1 + x] = pixels[y * row + x] - left;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8;
  header[9] = channels === 3 ? 2 : 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(lines, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
}
