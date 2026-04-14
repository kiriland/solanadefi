const PYTH_MAGIC = 0xa1b2c3d4;
const PYTH_ACCOUNT_TYPE_PRICE = 3;
const PYTH_STATUS_TRADING = 1;
const PYTH_EXPONENT_OFFSET = 20;
const PYTH_AGGREGATE_OFFSET = 208;

export interface OraclePriceSnapshot {
  price: number;
  expo: number;
  publishSlot: bigint;
  priceUsd: number;
}

function readU32LE(data: Uint8Array, offset: number) {
  if (offset + 4 > data.length) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getUint32(offset, true);
}

function readI32LE(data: Uint8Array, offset: number) {
  if (offset + 4 > data.length) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getInt32(offset, true);
}

function readU64LE(data: Uint8Array, offset: number) {
  if (offset + 8 > data.length) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getBigUint64(offset, true);
}

function readI64LE(data: Uint8Array, offset: number) {
  if (offset + 8 > data.length) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  return view.getBigInt64(offset, true);
}

export function parseOraclePriceData(data: Uint8Array): OraclePriceSnapshot | null {
  if (data.length < PYTH_AGGREGATE_OFFSET + 32) return null;

  const magic = readU32LE(data, 0);
  const accountType = readU32LE(data, 8);
  const expo = readI32LE(data, PYTH_EXPONENT_OFFSET);
  const price = readI64LE(data, PYTH_AGGREGATE_OFFSET);
  const status = readU32LE(data, PYTH_AGGREGATE_OFFSET + 16);
  const publishSlot = readU64LE(data, PYTH_AGGREGATE_OFFSET + 24);

  if (
    magic !== PYTH_MAGIC ||
    accountType !== PYTH_ACCOUNT_TYPE_PRICE ||
    expo === null ||
    price === null ||
    status !== PYTH_STATUS_TRADING ||
    publishSlot === null ||
    price <= 0n
  ) {
    return null;
  }

  const numericPrice = Number(price);
  const priceUsd = numericPrice * 10 ** expo;
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) return null;

  return {
    price: numericPrice,
    expo,
    publishSlot,
    priceUsd,
  };
}
