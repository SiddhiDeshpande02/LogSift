import { z } from 'zod';

const email = z.string({ error: 'Email is required' }).trim().toLowerCase().pipe(z.email());

export const registerBody = z.object({
  email,
  // 72 is bcrypt's input limit in bytes; longer passwords would be silently truncated.
  password: z
    .string({ error: 'Password is required' })
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password must be at most 72 characters'),
  name: z
    .string({ error: 'Name is required' })
    .trim()
    .min(1, 'Name is required')
    .max(100, 'Name must be at most 100 characters'),
});

// Login deliberately does not apply password length rules: they could reveal policy details,
// and a wrong password should always produce the same generic 401.
export const loginBody = z.object({
  email,
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required'),
});
