export type MaskHandler = (value: unknown) => unknown;

export const defaultMaskHandlers: Record<string, MaskHandler> = {
  cpf_mask: (value: unknown) => {
    if (typeof value !== 'string') {
      return value;
    }
    if (!value) {
      return value;
    }
    return value.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '***.***.$3-$4');
  },
};

export function applyMask(
  value: unknown,
  mask: string | undefined,
  handlers: Record<string, MaskHandler> = defaultMaskHandlers
): unknown {
  if (!mask) {
    return value;
  }
  const fn = handlers[mask];
  if (!fn) {
    return value;
  }
  const out = fn(value);
  if (out === null || out === undefined || out === '') {
    return value;
  }
  return out;
}
