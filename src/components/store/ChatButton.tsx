'use client';
import { openChat } from './ChatWidget';

export const ChatButton = () => <button type="button" className="btn-pill" style={{ marginBottom: 12 }} onClick={openChat}>Conversar agora</button>;
