/** The sentence under a heading of KROMA+. */
export function PlusLead({ text }: Readonly<{ text: string }>) {
  return (
    <p className="mx-auto mt-5 max-w-2xl text-pretty text-lg leading-relaxed text-muted">{text}</p>
  );
}
