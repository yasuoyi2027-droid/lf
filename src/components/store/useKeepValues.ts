'use client';
import { startTransition } from 'react';

/**
 * React resets a <form action={fn}> after every submit, so a failed submit (a field error, the rate limit) wiped
 * everything the customer had typed. This onSubmit sends the same FormData to the action without that reset
 * (the `action` attribute stays for visitors without JavaScript). Respects an earlier preventDefault (validation).
 */
export function keepValuesSubmit(dispatch: (fd: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => dispatch(fd));
  };
}
