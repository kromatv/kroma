// @vitest-environment jsdom
import { useState } from 'react';
import { BoxGeometry, Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { Framed } from './framed.component';
import { useRefit } from './refit.context';
import { Row } from './row.component';
import { perform } from './theatre.fixture';

function Block({ wide = 0.4 }: Readonly<{ wide?: number }>) {
  const [block] = useState(() => new Mesh(new BoxGeometry(wide, 0.4, 0.2)));
  useRefit();
  return <primitive object={block} />;
}

describe('Framed', () => {
  it('leaves the camera alone while the stage is empty', async () => {
    const theatre = await perform(<Framed>{null}</Framed>);
    const before = theatre.state.camera.position.toArray();

    await theatre.wait(0.1);

    expect(theatre.state.camera.position.toArray()).toEqual(before);
  });

  it('steps back when something wider comes onto the stage', async () => {
    const theatre = await perform(
      <Framed>
        <Block />
      </Framed>,
    );
    await theatre.wait(0.1);
    const before = theatre.state.camera.position.z;

    await theatre.show(
      <Framed>
        <Block />
        <Block wide={2} />
      </Framed>,
    );
    await theatre.wait(0.2);

    expect(theatre.state.camera.position.z).toBeGreaterThan(before);
  });
});

describe('Row', () => {
  it('leaves no place for what draws nothing', async () => {
    const { state } = await perform(
      <Row>
        <Block />
        {false}
        {'a word'}
        <Block />
      </Row>,
    );

    expect(state.scene.children).toHaveLength(2);
  });
});
