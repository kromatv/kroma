import { type EngineChoice, type ModuleTranslate, useT } from '@kromatv/module-sdk';
import { Button, Menu } from '@kromatv/ui/kit';

interface AddIndexerButtonProps {
  engines: readonly EngineChoice[];
  onAdd: (engine: EngineChoice) => void;
}

function kindItems({ engines, onAdd }: Readonly<AddIndexerButtonProps>, t: ModuleTranslate) {
  return engines.map((engine) => {
    const kind: string = engine.label ?? engine.id;
    return (
      <Menu.Item key={engine.id} onSelect={() => onAdd(engine)}>
        {t(kind)}
      </Menu.Item>
    );
  });
}

function KindMenu(props: Readonly<AddIndexerButtonProps>) {
  const t = useT();
  return (
    <Menu.Root label={t('indexers.add')} align="end">
      <Menu.Trigger
        render={(bind) => (
          <Button
            ref={bind.ref}
            variant="primary"
            icon="plus"
            label={t('indexers.add')}
            onPress={bind.onPress}
          />
        )}
      />
      {kindItems(props, t)}
    </Menu.Root>
  );
}

/** The one way to add an indexer: a button when a single engine can add one,
 *  else a menu that asks which kind. */
export function AddIndexerButton({ engines, onAdd }: Readonly<AddIndexerButtonProps>) {
  const t = useT();
  const [only, ...others] = engines;
  if (!only) {
    return null;
  }
  if (others.length > 0) {
    return <KindMenu engines={engines} onAdd={onAdd} />;
  }
  return (
    <Button variant="primary" icon="plus" label={t('indexers.add')} onPress={() => onAdd(only)} />
  );
}
