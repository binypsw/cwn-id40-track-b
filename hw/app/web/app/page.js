import { redirect } from 'next/navigation';
import { currentUser, homeFor } from '../lib/session';

export const dynamic = 'force-dynamic';

export default function Home() {
  redirect(homeFor(currentUser()));
}
