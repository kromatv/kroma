import { Rich } from '#site/components/rich.component';
import { m } from '#site/paraglide/messages';

const ITEMS = [
  m.support_bug_item1,
  m.support_bug_item2,
  m.support_bug_item3,
  m.support_bug_item4,
] as const;

/** What to write down before opening an issue. */
export function BugReport() {
  return (
    <ul className="grid gap-x-20 sm:grid-cols-2">
      {ITEMS.map((item) => {
        const text = item();
        return (
          <li key={text} className="border-t border-border py-5 text-lg leading-relaxed">
            <Rich>{text}</Rich>
          </li>
        );
      })}
    </ul>
  );
}
