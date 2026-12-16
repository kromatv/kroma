import { useT } from '@kromatv/ui';
import { InputGroup } from '@kromatv/ui/kit';
import { useHandOver } from '#admin/shared/platform/use-hand-over.hook';

/** A link the owner hands over by hand, in a field with the button that copies
 *  or shares it. */
export function CopyableLink({ label, link }: Readonly<{ label: string; link: string }>) {
  const t = useT();
  const { face, give } = useHandOver();
  return (
    <InputGroup.Root label={label}>
      <InputGroup.Input value={link} autoFocus={false} />
      <InputGroup.Addon align="inline-end">
        <InputGroup.Button icon={face.icon} label={t(face.label)} onPress={() => give(link)} />
      </InputGroup.Addon>
    </InputGroup.Root>
  );
}
