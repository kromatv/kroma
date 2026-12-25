import { createBlog, type MdxModule } from '#site/lib/blog';

// Out of lib/blog: `import.meta.glob` needs the bundler, and its rules are tested without.
export const { getAllPosts, getPost } = createBlog(
  import.meta.glob<MdxModule>('../../content/blog/*.mdx', { eager: true }),
);
