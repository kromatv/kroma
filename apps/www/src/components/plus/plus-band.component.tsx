import { Lead, Title } from '#site/components/title.component';

export interface BandProps {
  heading: string;
  lead?: string;
}

/** The opening of a band of the KROMA+ page. */
export function Band({ heading, lead }: Readonly<BandProps>) {
  return (
    <div className="plus-reveal grid gap-6 lg:grid-cols-2 lg:gap-20">
      <Title>{heading}</Title>
      {lead ? <Lead>{lead}</Lead> : null}
    </div>
  );
}
