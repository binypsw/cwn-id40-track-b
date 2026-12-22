import { requirePage } from '../../lib/session';
import SubmitForm from '../components/SubmitForm';

export const dynamic = 'force-dynamic';

export default function SubmitPage() {
  const u = requirePage('submit');
  return (<><h2>ส่งงาน · ทีม {u.unit}</h2><SubmitForm /></>);
}
