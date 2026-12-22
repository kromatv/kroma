import { ReportSubjectKind } from '@kromatv/client/reports';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { routeParam } from '#mobile/lib/nav';
import { ReportScreen } from '#mobile/screens/report-screen.component';

export default function ReportRoute() {
  const params = useLocalSearchParams<{ id?: string; kind?: string; title?: string }>();
  const subjectId = routeParam(params.id);
  if (!subjectId) {
    return <Redirect href="/" />;
  }
  const subjectKind = ReportSubjectKind.catch('movie').parse(params.kind);
  return <ReportScreen subject={{ subjectKind, subjectId }} title={params.title} />;
}
