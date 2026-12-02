/** Verified product facts edited in admin; no generated health or certification claims. */
export interface ProductContent {
  seoTitle?: string;
  seoDescription?: string;
  ingredients?: string;
  allergens?: string;
  storage?: string;
  shelfLife?: string;
  minimumOrder?: string;
  applications?: string;
  faqs?: { question: string; answer: string }[];
}

const LIMITS = {
  seoTitle: 120,
  seoDescription: 320,
  ingredients: 2000,
  allergens: 1000,
  storage: 1000,
  shelfLife: 500,
  minimumOrder: 500,
  applications: 2000,
} as const;

export function parseProductContent(value: unknown): ProductContent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Product content must be an object.');
  }
  const input = value as Record<string, unknown>;
  const result: ProductContent = {};
  for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const field = input[key];
    if (field === undefined) continue;
    if (typeof field !== 'string' || field.length > LIMITS[key]) {
      throw new Error(`${key} must be text of at most ${LIMITS[key]} characters.`);
    }
    result[key] = field.trim();
  }
  if (input.faqs !== undefined) {
    if (!Array.isArray(input.faqs) || input.faqs.length > 10) {
      throw new Error('Use at most 10 product questions.');
    }
    result.faqs = input.faqs.map((item: unknown) => {
      if (!item || typeof item !== 'object') throw new Error('Invalid product question.');
      const { question, answer } = item as Record<string, unknown>;
      if (
        typeof question !== 'string' ||
        typeof answer !== 'string' ||
        !question.trim() ||
        !answer.trim() ||
        question.length > 240 ||
        answer.length > 2000
      ) {
        throw new Error(
          'Each question needs a question (up to 240 characters) and answer (up to 2000).'
        );
      }
      return { question: question.trim(), answer: answer.trim() };
    });
  }
  return result;
}
