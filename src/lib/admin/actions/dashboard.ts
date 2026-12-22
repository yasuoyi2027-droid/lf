'use server';
import { liveVisitors } from '../queries/dashboard';
import { writeAdminSetting } from '../integrations';
import { LAUNCH_KEY } from '../queries/launch';
import { adminAction } from '../action';

/** "Pessoas na loja agora" (polled by the dashboard). */
export async function liveVisitorsAction() {
  return adminAction(async () => liveVisitors(), { revalidate: false });
}

/** Hides "O que falta para começar a vender" for good (offered when everything required is done). */
export async function hideLaunchAction() {
  return adminAction(async () => { await writeAdminSetting(LAUNCH_KEY, true); }, { owner: true });
}
