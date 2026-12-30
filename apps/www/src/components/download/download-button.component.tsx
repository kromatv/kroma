import { IconDownload, IconHash } from '@tabler/icons-react';
import { CopyButton } from '#site/components/download/copy-button.component';
import { Disclosure } from '#site/components/download/disclosure.component';
import type { BuildFile } from '#site/lib/build-file';
import { m } from '#site/paraglide/messages';

function Checksum({ sha256 }: Readonly<{ sha256: string }>) {
  return (
    <div className="border-t border-border/60 px-3 py-2">
      <Disclosure label={m.download_ui_file_details()}>
        <div className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <IconHash size={12} stroke={2} className="shrink-0 text-dim" aria-hidden />
            <code className="truncate font-mono text-[0.68rem] text-dim">
              {`${sha256.slice(0, 12)}…`}
            </code>
          </span>
          <CopyButton value={sha256} />
        </div>
      </Disclosure>
    </div>
  );
}

function FileIcon({ icon: Glyph }: Readonly<Pick<BuildFile, 'icon'>>) {
  return (
    Glyph && (
      <Glyph
        size={19}
        stroke={1.75}
        className="shrink-0 text-muted transition-colors group-hover:text-accent-text"
        aria-hidden
      />
    )
  );
}

function Facts({ file }: Readonly<{ file: BuildFile }>) {
  return (
    <span className="flex min-w-0 flex-1 flex-col leading-tight">
      <span className="flex min-w-0 items-baseline gap-1.5">
        <span className="truncate font-sans text-sm font-semibold">{file.platform}</span>
        <span className="shrink-0 font-mono text-xs font-medium text-muted">{file.kind}</span>
      </span>
      <span className="mt-1 truncate font-sans text-xs tabular-nums text-muted">
        <bdi dir="ltr">{file.meta}</bdi>
      </span>
    </span>
  );
}

/**
 * One file of a build, by the platform it is for.
 *
 * No `download` attribute: the asset redirects to another origin, where every
 * browser ignores it, so the page would be promising something it cannot do.
 */
export function DownloadButton({ file }: Readonly<{ file: BuildFile }>) {
  return (
    <div
      title={file.name}
      className="group flex flex-col rounded-xl border border-border-strong bg-surface-2/40 transition-colors focus-within:border-accent hover:border-accent hover:bg-wash"
    >
      <a
        href={file.url}
        aria-label={`${m.download_ui_download()} ${file.name}`}
        className="flex items-center gap-3 px-5 py-4 text-text focus-visible:outline-none"
      >
        <FileIcon icon={file.icon} />
        <Facts file={file} />
        <IconDownload
          size={16}
          stroke={2}
          className="shrink-0 text-dim transition-transform group-hover:translate-y-0.5 group-hover:text-accent-text"
          aria-hidden
        />
      </a>
      {file.sha256 && <Checksum sha256={file.sha256} />}
    </div>
  );
}
