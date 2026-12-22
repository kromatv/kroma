import { createFileRoute } from '@tanstack/react-router';
import { PostRow } from '#site/components/blog/post-row.component';
import { Container } from '#site/components/container.component';
import { PageTop } from '#site/components/page-top.component';
import { Lead } from '#site/components/title.component';
import { getLocale, useLang } from '#site/lib/i18n';
import { getAllPosts } from '#site/lib/posts';
import { seo } from '#site/lib/seo';
import { m } from '#site/paraglide/messages';

export const Route = createFileRoute('/blog/')({
  head: () =>
    seo({
      lang: getLocale(),
      title: m.blog_head_title(),
      description: m.blog_head_description(),
      path: '/blog',
    }),
  component: BlogIndex,
});

function BlogIndex() {
  const posts = getAllPosts(useLang());

  return (
    <>
      <PageTop title={m.blog_heading()} lead={m.blog_intro()} />
      <Container className="pb-20 sm:pb-28">
        {posts.length === 0 ? (
          <Lead>{m.blog_empty()}</Lead>
        ) : (
          <ul>
            {posts.map((post) => (
              <PostRow key={post.slug} post={post} />
            ))}
          </ul>
        )}
      </Container>
    </>
  );
}
