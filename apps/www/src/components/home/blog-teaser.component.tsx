import { Container } from '#site/components/container.component';
import { L } from '#site/components/localized-link';
import { textLink } from '#site/components/text-link';
import { Title } from '#site/components/title.component';
import { useLang } from '#site/lib/i18n';
import { getAllPosts } from '#site/lib/posts';
import { m } from '#site/paraglide/messages';

export function BlogTeaser() {
  const posts = getAllPosts(useLang()).slice(0, 3);
  if (posts.length === 0) {
    return null;
  }

  return (
    <section className="py-24 sm:py-32">
      <Container>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-20">
          <div>
            <Title>{m.home_blog_teaser_heading()}</Title>
            <L
              to="/blog"
              className={`mt-6 inline-block ${textLink}`}
            >
              {m.home_blog_teaser_all()}
            </L>
          </div>
          <ul>
            {posts.map(({ slug, title, date, dateLabel }) => (
              <li key={slug} className="border-t border-border last:border-b">
                <L to={`/blog/${slug}`} className="group block py-6">
                  <h3
                    dir="auto"
                    className="text-xl font-bold leading-snug underline-offset-4 group-hover:underline sm:text-2xl"
                  >
                    {title}
                  </h3>
                  <time dateTime={date} className="mt-2 block text-sm text-muted">
                    {dateLabel}
                  </time>
                </L>
              </li>
            ))}
          </ul>
        </div>
      </Container>
    </section>
  );
}
