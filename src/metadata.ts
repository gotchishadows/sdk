export type ShadowAttribute = {
  trait_type: string;
  value: string | number;
  display_type?: string;
};

export function decodeBase64Data(uri: string, mediaType: string): string {
  const prefix = `data:${mediaType};base64,`;
  if (!uri.startsWith(prefix)) throw new Error(`Expected an inline ${mediaType} data URI.`);
  const binary = atob(uri.slice(prefix.length));
  return new TextDecoder('utf-8', {fatal: true}).decode(Uint8Array.from(binary, char => char.charCodeAt(0)));
}

export function parseInlineJSON(uri: string): Record<string, unknown> {
  const value: unknown = JSON.parse(decodeBase64Data(uri, 'application/json'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid JSON metadata.');
  return value as Record<string, unknown>;
}

function isAttribute(value: unknown): value is ShadowAttribute {
  if (!value || typeof value !== 'object') return false;
  const attribute = value as Partial<ShadowAttribute>;
  return typeof attribute.trait_type === 'string' &&
    (typeof attribute.value === 'string' || typeof attribute.value === 'number') &&
    (attribute.display_type === undefined || typeof attribute.display_type === 'string');
}

export function parseShadowMetadata(uri: string) {
  const {name, description, image, animation_url, attributes} = parseInlineJSON(uri);
  if (typeof name !== 'string' || typeof image !== 'string') throw new Error('Invalid Shadow metadata.');
  return {
    name, image,
    description: typeof description === 'string' ? description : undefined,
    animationUrl: typeof animation_url === 'string' ? animation_url : undefined,
    attributes: Array.isArray(attributes) ? attributes.filter(isAttribute) : [],
  };
}
