import { requirePage } from '../../lib/session';
import { todayBangkok } from '../../lib/queries';
import ReportView from '../components/ReportView';

export const dynamic = 'force-dynamic';

export default function ReportPage() {
  requirePage('report');
  return (<><h2>รายงานรายวัน</h2><ReportView initialDate={todayBangkok()} /></>);
}
