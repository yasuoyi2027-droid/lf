'use client';
import { motion } from 'motion/react';
import { WaFill } from './icons';

export function WhatsAppButton({ phone }: { phone: string }) {
  const n = phone.replace(/\D/g, '');
  if (!n) return null;
  return (
    <motion.a className="wpp" href={`https://wa.me/${n}`} target="_blank" rel="noopener noreferrer" aria-label="Fale com a gente no WhatsApp"
      initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.8, type: 'spring', stiffness: 260, damping: 16 }}
      whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.94 }}>
      <motion.span className="ring" aria-hidden initial={{ opacity: 0.6, scale: 1 }} animate={{ opacity: 0, scale: 1.6 }}
        transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 2.2, ease: 'easeOut' }} />
      <WaFill />
    </motion.a>
  );
}
