export type Point = readonly [number, number];

const alphabet =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const radix = alphabet.length / 2;
const segmentCommands = ['h', 'v', 'l'] as const;

// Each character stores five data bits and a continuation bit.
const encodeUnsigned = (value: number) => {
  let remaining = value;
  let encoded = '';

  while (remaining >= radix) {
    encoded += alphabet[(remaining % radix) + radix];
    remaining = Math.floor(remaining / radix);
  }

  return encoded + alphabet[remaining];
};

const encodeSigned = (value: number) =>
  value < 0 ? -2 * value - 1 : 2 * value;

const decodeSigned = (value: number) =>
  value % 2 === 0 ? value / 2 : -(value + 1) / 2;

export const packResourceOutline = (
  contours: readonly (readonly Point[])[],
) => {
  let packed = '';

  for (const [start, ...points] of contours) {
    let [previousX, previousY] = start!;
    packed += encodeUnsigned(previousX) + encodeUnsigned(previousY);

    for (const [x, y] of points) {
      const dx = x - previousX;
      const dy = y - previousY;
      // Store the SVG command index with the first signed delta.
      const command = dx === 0 ? 1 : dy === 0 ? 0 : 2;
      packed += encodeUnsigned(
        segmentCommands.length * encodeSigned(dx || dy) + command,
      );
      if (command === 2) {
        packed += encodeUnsigned(encodeSigned(dy));
      }
      previousX = x;
      previousY = y;
    }

    // Zero marks the end of a contour because every segment has a nonzero delta.
    packed += alphabet[0];
  }

  return packed;
};

export const unpackResourceOutline = (packed: string) => {
  let offset = 0;
  const readUnsigned = () => {
    let value = 0;
    let place = 1;
    let digit = alphabet.indexOf(packed[offset++]!);

    while (digit >= radix) {
      value += (digit - radix) * place;
      place *= radix;
      digit = alphabet.indexOf(packed[offset++]!);
    }

    if (digit < 0) {
      throw new Error('Invalid packed resource outline');
    }

    return value + digit * place;
  };

  let path = '';
  while (offset < packed.length) {
    path += `M${readUnsigned()} ${readUnsigned()}`;

    let segment = readUnsigned();
    while (segment !== 0) {
      const command = segmentCommands[segment % segmentCommands.length];
      const delta = decodeSigned(Math.floor(segment / segmentCommands.length));
      path += `${command}${delta}`;
      if (command === 'l') {
        path += ` ${decodeSigned(readUnsigned())}`;
      }
      segment = readUnsigned();
    }

    path += 'z';
  }

  return path;
};
