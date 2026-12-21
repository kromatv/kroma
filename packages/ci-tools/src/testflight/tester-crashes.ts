import { z } from 'zod';
import { type Asc, AscError } from './asc-client';
import { crashDigest } from './crash-digest';

const NEWEST = 50;

const Submission = z.object({
  id: z.string(),
  attributes: z.object({
    createdDate: z.string(),
    appPlatform: z.string().nullish(),
    deviceModel: z.string().nullish(),
    osVersion: z.string().nullish(),
  }),
  relationships: z
    .object({ build: z.object({ data: z.object({ id: z.string() }).nullish() }) })
    .optional(),
});

const Submissions = z.object({
  data: z.array(Submission),
  included: z
    .array(z.object({ id: z.string(), attributes: z.object({ version: z.string() }).partial() }))
    .optional(),
});

const CrashLogLink = z.object({ data: z.object({ id: z.string() }).nullish() });

const CrashLog = z.object({
  data: z.object({ attributes: z.object({ logText: z.string().nullish() }) }),
});

/** A crash a tester shared from TestFlight, without who they are or what they wrote. */
export interface TesterCrash {
  at: string;
  platform: string;
  build: string;
  device: string;
  os: string;
  digest: string[];
}

type Listed = z.infer<typeof Submissions>;

const query = new URLSearchParams({
  'fields[betaFeedbackCrashSubmissions]': 'createdDate,appPlatform,deviceModel,osVersion,build',
  'fields[builds]': 'version',
  include: 'build',
  sort: '-createdDate',
  limit: String(NEWEST),
}).toString();

function buildOf(listed: Listed, submission: Listed['data'][number]): string {
  const id = submission.relationships?.build.data?.id;
  return listed.included?.find((build) => build.id === id)?.attributes.version ?? '?';
}

async function logOf(asc: Asc, id: string): Promise<string> {
  const link = await asc.get(
    `betaFeedbackCrashSubmissions/${id}/relationships/crashLog`,
    CrashLogLink,
  );
  if (!link.data) {
    return '';
  }
  const { data } = await asc.get(`betaCrashLogs/${link.data.id}`, CrashLog);
  return data.attributes.logText ?? '';
}

const unread = (error: unknown): string[] => {
  if (error instanceof AscError) {
    return [`No crash log: App Store Connect answered ${error.status}.`];
  }
  throw error;
};

function digestOf(asc: Asc, id: string): Promise<string[]> {
  return logOf(asc, id).then(crashDigest, unread);
}

/** The crashes testers of `app` shared since `sinceMs`, newest first, at most 50. */
export async function testerCrashes(asc: Asc, app: string, sinceMs: number) {
  const listed = await asc.get(`apps/${app}/betaFeedbackCrashSubmissions?${query}`, Submissions);
  const recent = listed.data.filter((s) => Date.parse(s.attributes.createdDate) >= sinceMs);
  return Promise.all(
    recent.map(async (submission): Promise<TesterCrash> => ({
      at: submission.attributes.createdDate,
      platform: submission.attributes.appPlatform ?? '?',
      build: buildOf(listed, submission),
      device: submission.attributes.deviceModel ?? '?',
      os: submission.attributes.osVersion ?? '?',
      digest: await digestOf(asc, submission.id),
    })),
  );
}

/** `crashes` as Markdown, one block per crash. */
export function crashesReport(crashes: readonly TesterCrash[], days: number): string {
  const head = `### TestFlight crashes shared in the last ${days} days: ${crashes.length}`;
  const blocks = crashes.map((crash) =>
    [
      `#### ${crash.at}, ${crash.platform} build ${crash.build}, ${crash.device}, ${crash.os}`,
      '```text',
      ...crash.digest,
      '```',
    ].join('\n'),
  );
  return [head, ...blocks, ''].join('\n\n');
}
