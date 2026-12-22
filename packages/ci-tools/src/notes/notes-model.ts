import { execFileSync } from 'node:child_process';
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { oidcFederationProvider } from '@anthropic-ai/sdk/lib/credentials/oidc-federation';
import { z } from 'zod';
import type { Commit } from '../release/commits';
import { CANARY_SYSTEM, releaseSystem, releaseTask } from './notes-prompt';
import { brief, subject } from './pull-request-brief';
import { catalogs, previousNotes, readSource } from './release-sources';
import { root } from '../root';

const Drafted = z.object({
  en: z.string(),
  fr: z.string(),
  leftOut: z.array(z.string()),
  blockers: z.array(z.string()),
});
const Canary = z.object({ notes: z.string() });

/** The two notes, and what the writer says a reviewer should know. */
export type DraftedRelease = z.infer<typeof Drafted>;

interface Call {
  model: 'claude-opus-5-5' | 'claude-haiku-5-5';
  effort: 'low' | 'medium' | 'high';
  maxTokens: number;
  timeoutMs: number;
}

const RELEASE: Call = {
  model: 'claude-opus-5-5',
  effort: 'high',
  maxTokens: 64_000,
  timeoutMs: 20 * 60_000,
};
const CANARY: Call = {
  model: 'claude-haiku-5-5',
  effort: 'low',
  maxTokens: 4_000,
  timeoutMs: 5 * 60_000,
};

const run = (cmd: string, args: string[]) =>
  execFileSync(cmd, args, { cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });

const viewPullRequest = (pr: number) =>
  run('gh', ['pr', 'view', String(pr), '--json', 'title,body,files']);

const API = 'https://api.anthropic.com';
const GithubToken = z.object({ value: z.string().nonempty() });

async function githubIdentityToken(): Promise<string> {
  const env = process.env;
  const res = await fetch(`${env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${API}`, {
    headers: { authorization: `Bearer ${env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` },
  });
  if (!res.ok) {
    throw new Error(`GitHub refused an identity token: ${res.status}`);
  }
  return GithubToken.parse(await res.json()).value;
}

function client(): Anthropic | null {
  const env = process.env;
  if (env.ANTHROPIC_API_KEY) {
    return new Anthropic({ maxRetries: 1 });
  }
  const rule = env.ANTHROPIC_FEDERATION_RULE_ID;
  const organization = env.ANTHROPIC_ORGANIZATION_ID;
  if (!rule || !organization || !env.ACTIONS_ID_TOKEN_REQUEST_URL) {
    return null;
  }
  return new Anthropic({
    maxRetries: 1,
    credentials: oidcFederationProvider({
      identityTokenProvider: githubIdentityToken,
      federationRuleId: rule,
      organizationId: organization,
      serviceAccountId: env.ANTHROPIC_SERVICE_ACCOUNT_ID,
      workspaceId: env.ANTHROPIC_WORKSPACE_ID,
      baseURL: API,
      fetch,
    }),
  });
}

async function ask<T extends z.ZodType>(
  anthropic: Anthropic,
  call: Call,
  system: string,
  task: string,
  schema: T,
): Promise<z.infer<T> | null> {
  try {
    const stream = anthropic.beta.messages.stream(
      {
        model: call.model,
        max_tokens: call.maxTokens,
        ...(call.model === 'claude-opus-5-5'
          ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const }
          : {}),
        output_config: { effort: call.effort, format: betaZodOutputFormat(schema) },
        system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
        messages: [{ role: 'user', content: task }],
      },
      { timeout: call.timeoutMs },
    );
    const response = await stream.finalMessage().catch((error: unknown) => {
      const stop = stream.currentMessage?.stop_reason;
      if (stop && stop !== 'end_turn') {
        console.warn(`::warning::the model stopped on ${stop} before its answer was complete`);
      }
      throw error;
    });
    if (response.stop_reason !== 'end_turn') {
      console.warn(`::warning::the model stopped on ${response.stop_reason}; using the plain list`);
      return null;
    }
    return response.parsed_output ?? null;
  } catch (error) {
    if (!(error instanceof Anthropic.AnthropicError)) {
      throw error;
    }
    console.warn(`::warning::the model did not answer (${error.message}); using the plain list`);
    return null;
  }
}

/** The English and French notes for `version`, or null when no model answered. */
export function draftRelease(version: string, commits: readonly Commit[]) {
  const anthropic = client();
  if (!anthropic) {
    return Promise.resolve(null);
  }
  const system = releaseSystem({
    skill: readSource('.claude/skills/release-notes/SKILL.md'),
    guide: readSource('docs/release-notes.md'),
    unslop: readSource('.claude/skills/unslop/SKILL.md'),
    previous: previousNotes(),
    catalogs: [...catalogs('en'), ...catalogs('fr')],
  });
  const briefs = commits.map((commit) => brief(commit, viewPullRequest));
  return ask(anthropic, RELEASE, system, releaseTask(version, briefs), Drafted);
}

/**
 * Three to five lines on what a tester of this canary build should look at,
 * from the reviewed squash titles alone: the body is published unread, so no
 * PR body reaches it.
 */
export async function draftCanary(commits: readonly Commit[]): Promise<string | null> {
  const anthropic = client();
  if (!anthropic) {
    return null;
  }
  const answer = await ask(
    anthropic,
    CANARY,
    CANARY_SYSTEM,
    commits.map(subject).join('\n'),
    Canary,
  );
  return answer?.notes ?? null;
}
