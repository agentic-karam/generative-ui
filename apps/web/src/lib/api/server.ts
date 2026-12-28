import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { toApiError } from './errors';

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:4210';

/**
 * Server Component api call: straight to the api over the internal network,
 * forwarding the visitor's session cookie. A 401 sends them to sign in.
 */
export async function serverApi<T>(path: string): Promise<T> {
  const cookie = (await cookies()).toString();
  const response = await fetch(`${API_INTERNAL_URL}/api${path}`, { headers: { cookie }, cache: 'no-store' });
  if (response.status === 401) redirect('/login');
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}
