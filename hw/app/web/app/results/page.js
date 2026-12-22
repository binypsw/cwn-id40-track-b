import { requirePage } from '../../lib/session';
import ResultsTable from '../components/ResultsTable';

export const dynamic = 'force-dynamic';

export default function ResultsPage() {
  const u = requirePage('results');
  return (<><h2>ผลวิเคราะห์ {u.role === 'staff' ? `· ทีม ${u.unit}` : '· ทุกทีม'}</h2><ResultsTable canOverride={u.role === 'reviewer'} canResubmit={u.role === 'staff'} /></>);
}
