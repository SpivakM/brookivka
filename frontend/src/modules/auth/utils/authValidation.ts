const EMAIL_REGEX = /^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

interface ValidationError {
  title: string;
  message: string;
}

export function validateEmail(email: string, emptyTitle = 'Не вказано пошту'): ValidationError | null {
  const clean = email.trim();
  if (!clean) {
    return { title: emptyTitle, message: 'Введіть електронну пошту.' };
  }
  if (!EMAIL_REGEX.test(clean)) {
    return {
      title: 'Некоректна пошта',
      message: 'Некоректний формат електронної пошти (приклад: name@example.com).',
    };
  }
  return null;
}

export function validateName(name: string, emptyTitle = 'Не вказано імʼя'): ValidationError | null {
  const clean = name.trim();
  if (!clean) {
    return { title: emptyTitle, message: 'Введіть імʼя — це поле обовʼязкове.' };
  }
  if (clean.length > 50) {
    return { title: 'Задовге імʼя', message: 'Імʼя занадто довге (максимум 50 символів).' };
  }
  return null;
}

export function validatePassword(password: string, required = true): ValidationError | null {
  if (!password.length) {
    return required
      ? { title: 'Не введено пароль', message: 'Введіть пароль від вашого акаунта.' }
      : null;
  }
  if (!password.trim()) {
    return {
      title: 'Некоректний пароль',
      message: 'Пароль не може складатися лише з пробілів.',
    };
  }
  if (password.length < 6) {
    return {
      title: 'Занадто короткий пароль',
      message: 'Пароль занадто короткий (мінімум 6 символів).',
    };
  }
  if (password.length > 100) {
    return { title: 'Задовгий пароль', message: 'Пароль занадто довгий (максимум 100 символів).' };
  }
  return null;
}