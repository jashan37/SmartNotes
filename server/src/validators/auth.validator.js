import { z } from 'zod';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));

export const registerBody = z.strictObject({
  name: z.string().trim().min(1, 'Enter your name').max(60),
  email,
  password: z
    .string()
    .min(8, 'Use at least 8 characters for your password')
    .max(128, 'Passwords can be at most 128 characters'),
});

export const loginBody = z.strictObject({
  email,
  password: z.string().min(1, 'Enter your password').max(128),
});
