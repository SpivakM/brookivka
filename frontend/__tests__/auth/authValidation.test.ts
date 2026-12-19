import {
  validateEmail,
  validateName,
  validatePassword,
} from '../../src/modules/auth/utils/authValidation';

describe('validateEmail', () => {
  it.each(['user@example.com', 'first.last+tag@sub.domain.ua', '  padded@mail.com  '])(
    'accepts %p',
    (email) => {
      expect(validateEmail(email)).toBeNull();
    },
  );

  it.each(['', '   '])('reports an empty value for %p', (email) => {
    expect(validateEmail(email)).toEqual({
      title: 'Не вказано пошту',
      message: 'Введіть електронну пошту.',
    });
  });

  it('uses a custom title for empty values', () => {
    expect(validateEmail('', 'Custom')?.title).toBe('Custom');
  });

  it.each(['plainaddress', 'no-at.com', 'a@b', 'a@b.c', 'with space@mail.com', 'user@@mail.com'])(
    'rejects malformed %p',
    (email) => {
      expect(validateEmail(email)?.title).toBe('Некоректна пошта');
    },
  );
});

describe('validateName', () => {
  it('accepts a normal name', () => {
    expect(validateName('Матвій')).toBeNull();
  });

  it('rejects blank names', () => {
    expect(validateName('   ')?.title).toBe('Не вказано імʼя');
    expect(validateName('', 'Імʼя?')?.title).toBe('Імʼя?');
  });

  it('allows exactly 50 characters after trimming and rejects 51', () => {
    expect(validateName(` ${'a'.repeat(50)} `)).toBeNull();
    expect(validateName('a'.repeat(51))?.title).toBe('Задовге імʼя');
  });
});

describe('validatePassword', () => {
  it('requires a password by default', () => {
    expect(validatePassword('')?.title).toBe('Не введено пароль');
  });

  it('allows an empty password when optional (profile edit)', () => {
    expect(validatePassword('', false)).toBeNull();
  });

  it('rejects whitespace-only passwords even when optional', () => {
    expect(validatePassword('       ', false)?.title).toBe('Некоректний пароль');
  });

  it('enforces the 6..100 length range (same as backend)', () => {
    expect(validatePassword('12345')?.title).toBe('Занадто короткий пароль');
    expect(validatePassword('123456')).toBeNull();
    expect(validatePassword('x'.repeat(100))).toBeNull();
    expect(validatePassword('x'.repeat(101))?.title).toBe('Задовгий пароль');
  });
});
