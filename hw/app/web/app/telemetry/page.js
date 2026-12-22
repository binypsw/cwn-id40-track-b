import { requirePage } from '../../lib/session';
import TelemetryView from '../components/TelemetryView';

export const dynamic = 'force-dynamic';

export default function TelemetryPage() {
  requirePage('telemetry');
  return (<><h2>สถานะระบบ</h2><TelemetryView /></>);
}
