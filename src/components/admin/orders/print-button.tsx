'use client';
import { Printer } from 'lucide-react';
import { btn } from '../ui/basic';

export function PrintButton() {
  return <button onClick={() => window.print()} className={btn('primary')}><Printer className="h-4 w-4" /> Imprimir</button>;
}
