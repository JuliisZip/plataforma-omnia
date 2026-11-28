import { z } from 'zod';

// Estes textos fazem parte de details.formErrors e details.fieldErrors na API.
function receivedType(input: unknown): string {
  if (input === null) return 'null';
  if (Array.isArray(input)) return 'array';
  if (typeof input === 'number' && Number.isNaN(input)) return 'nan';
  return typeof input;
}

const apiError: z.core.$ZodErrorMap = issue => {
  switch (issue.code) {
    case 'invalid_type':
      if (issue.expected === 'date' && issue.input instanceof Date) return 'Invalid date';
      if (issue.input === undefined) return 'Required';
      return `Expected ${issue.expected}, received ${receivedType(issue.input)}`;
    case 'unrecognized_keys':
      return `Unrecognized key(s) in object: ${issue.keys.map(key => `'${key}'`).join(', ')}`;
    case 'invalid_format':
      return issue.format === 'regex' ? 'Invalid' : `Invalid ${issue.format}`;
    case 'invalid_value': {
      if (issue.values.length === 1) return `Invalid literal value, expected ${JSON.stringify(issue.values[0])}`;
      const options = issue.values.map(value => `'${String(value)}'`).join(' | ');
      if (issue.input === undefined) return 'Required';
      if (typeof issue.input !== 'string') return `Expected ${options}, received ${receivedType(issue.input)}`;
      return `Invalid enum value. Expected ${options}, received '${issue.input}'`;
    }
    case 'too_small':
    case 'too_big': {
      const lower = issue.code === 'too_small';
      const limit = lower ? issue.minimum : issue.maximum;
      const count = issue.exact ? 'exactly' : lower ? 'at least' : 'at most';
      if (issue.origin === 'array') return `Array must contain ${count} ${limit} element(s)`;
      if (issue.origin === 'string') return `String must contain ${count} ${limit} character(s)`;
      if (issue.origin === 'number') return `Number must be ${lower ? 'greater' : 'less'} than or equal to ${limit}`;
      return undefined;
    }
    default:
      return undefined;
  }
};

z.config({ customError: apiError });

// O contrato aceita a representação 8-4-4-4-12 independentemente dos bits de versão.
export const uuidSchema = z.guid({ error: 'Invalid uuid' });
export { z };
