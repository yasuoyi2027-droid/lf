/** "Chrome no iPhone", from the browser's User-Agent. */
export function device(ua: string | null | undefined): { name: string; mobile: boolean } {
  if (!ua) return { name: 'Aparelho desconhecido', mobile: false };
  const mobile = /Mobile|Android|iPhone|iPad/i.test(ua);
  const os = /iPhone|iPad/.test(ua) ? 'iPhone' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Outro';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\/|CriOS/.test(ua) ? 'Chrome' : /Firefox\/|FxiOS/.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  return { name: br === 'Navegador' && os === 'Outro' ? 'Outro aparelho' : `${br} no ${os}`, mobile };
}
export const deviceName = (ua: string | null | undefined) => device(ua).name;
