import type { ReactNode } from 'react';

export interface ShownProps {
  caption: string;
  children: ReactNode;
}

/** Something in an article that is wider than its text, in a dark room of its own. */
export function Shown({ caption, children }: Readonly<ShownProps>) {
  return (
    <figure className="exhibit">
      <div data-theme="dark" className="exhibit-room">
        {children}
      </div>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
