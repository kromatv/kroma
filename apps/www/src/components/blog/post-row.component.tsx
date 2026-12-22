import { L } from '#site/components/localized-link';
import type { Post } from '#site/lib/blog';
import { m } from '#site/paraglide/messages';

export function PostRow({ post }: Readonly<{ post: Post }>) {
  return (
    <li className="border-t border-border last:border-b">
      <L
        to={`/blog/${post.slug}`}
        className="group grid gap-x-20 gap-y-4 py-9 sm:py-12 lg:grid-cols-2"
      >
        <h2
          dir="auto"
          className="text-[clamp(1.75rem,3vw,2.6rem)] font-extrabold leading-[1.05] tracking-[-0.03em] decoration-2 underline-offset-[6px] group-hover:underline"
        >
          {post.title}
        </h2>
        <div>
          {post.excerpt && (
            <p dir="auto" className="text-pretty text-lg leading-relaxed text-muted">
              {post.excerpt}
            </p>
          )}
          <p className="mt-4 text-sm text-muted">
            <time dateTime={post.date}>{post.dateLabel}</time>, {post.readingMinutes}{' '}
            {m.blog_reading_suffix()}
          </p>
        </div>
      </L>
    </li>
  );
}
