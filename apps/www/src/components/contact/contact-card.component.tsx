import { textLink } from '#site/components/text-link';

interface ContactCardProps {
  title: string;
  description: string;
  action: string;
  href: string;
}

export function ContactCard({ title, description, action, href }: Readonly<ContactCardProps>) {
  return (
    <div className="rounded-2xl bg-surface-1 p-7 sm:p-9">
      <h2 className="text-2xl font-bold tracking-[-0.025em]">{title}</h2>
      <p className="mt-2 text-pretty leading-relaxed text-muted">{description}</p>
      <a href={href} className={`mt-5 inline-block text-lg ${textLink}`}>
        {action}
      </a>
    </div>
  );
}
