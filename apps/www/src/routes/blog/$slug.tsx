import { createFileRoute, notFound, useParams } from '@tanstack/react-router';
import { BackLink } from '#site/components/back-link.component';
import { Container } from '#site/components/container.component';
import { PageTitle } from '#site/components/title.component';
import { getLocale, useLang } from '#site/lib/i18n';
import { getPost } from '#site/lib/posts';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/blog/$slug')({
  // Returns only serializable metadata: the compiled MDX component is a
  // function and cannot cross the SSR→client boundary.
  loader: ({ params }) => {
    const post = getPost(params.slug, getLocale());
    if (!post) {
      throw notFound();
    }
    const { Component: _Component, ...meta } = post;
    return { meta };
  },
  head: ({ loaderData }) => {
    const meta = loaderData?.meta;
    if (!meta) {
      return {};
    }
    return seo({
      lang: getLocale(),
      title: meta.title,
      description: meta.excerpt,
      path: `/blog/${meta.slug}`,
      image: meta.cover,
      card: 'blog',
      type: 'article',
    });
  },
  component: BlogPost,
});

function BlogPost() {
  const slug = useParams({ strict: false }).slug;
  const lang = useLang();
  const post = slug ? getPost(slug, lang) : undefined;
  if (!post) {
    return null;
  }
  const { Component } = post;

  return (
    <Container size="prose">
      <article className="pb-20 pt-14 sm:pb-28 sm:pt-20">
        <BackLink to="/blog">{m.blog_post_back()}</BackLink>

        <header className="mt-8">
          <PageTitle className="text-[clamp(2.4rem,5.4vw,4rem)]">
            <span dir="auto">{post.title}</span>
          </PageTitle>
          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted">
            <span>
              {m.blog_by()} {post.author}
            </span>
            <span aria-hidden>·</span>
            <time dateTime={post.date}>{post.dateLabel}</time>
            <span aria-hidden>·</span>
            <span>
              {post.readingMinutes} {m.blog_reading_suffix()}
            </span>
          </div>
        </header>

        <div dir="auto" className="prose-kroma mt-12">
          <Component />
        </div>
      </article>
    </Container>
  );
}
