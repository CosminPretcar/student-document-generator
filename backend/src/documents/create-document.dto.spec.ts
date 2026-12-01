import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateDocumentDto } from './dto/create-document.dto.js';

describe('CreateDocumentDto', () => {
  it('accepts valid student details and trims surrounding whitespace', async () => {
    const dto = plainToInstance(CreateDocumentDto, {
      fullName: '  John Smith  ',
      email: ' john@example.com ',
      course: ' Computer Science ',
    });

    expect(await validate(dto)).toHaveLength(0);
    expect(dto.fullName).toBe('John Smith');
    expect(dto.email).toBe('john@example.com');
  });

  it('rejects missing required fields, invalid email, and oversized observations', async () => {
    const dto = plainToInstance(CreateDocumentDto, {
      fullName: '',
      email: 'not-an-email',
      course: '',
      observations: 'x'.repeat(2001),
    });

    expect((await validate(dto)).length).toBeGreaterThanOrEqual(4);
  });
});
