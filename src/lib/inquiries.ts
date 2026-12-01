export function validateInquiry(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected an inquiry object.');
  const input = value as Record<string, unknown>;
  function text(key: string, max: number, required = true) {
    const v = input[key] ?? '';
    if (typeof v !== 'string' || v.length > max || (required && !v.trim()))
      throw new Error(`Invalid ${key}.`);
    return v.trim();
  }
  const full_name = text('fullName', 200),
    email = text('email', 320),
    phone = text('phone', 40);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid email.');
  if (!/^[6-9]\d{9}$/.test(phone.replace(/\s/g, '')))
    throw new Error('Use a 10-digit Indian phone number.');
  const inquiry_type = text('inquiryType', 30);
  if (!['general', 'b2b', 'bulk', 'distributor', 'quality', 'export'].includes(inquiry_type))
    throw new Error('Invalid inquiry type.');
  const message = text('message', 5000);
  if (message.length < 10) throw new Error('Message must be at least 10 characters.');
  return {
    full_name,
    email,
    phone,
    inquiry_type,
    message,
    company: text('company', 300, false),
    product: text('product', 300, false),
  };
}
