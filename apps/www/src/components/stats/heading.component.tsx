import { Lead, Title } from '#site/components/title.component';

export interface StatsHeadingProps {
  title: string;
  intro?: string;
}

export function StatsHeading({ title, intro }: Readonly<StatsHeadingProps>) {
  return (
    <div className="grid gap-6 lg:grid-cols-2 lg:gap-20">
      <Title>{title}</Title>
      {intro && <Lead>{intro}</Lead>}
    </div>
  );
}
